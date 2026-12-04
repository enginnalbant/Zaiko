package com.example.core.backup

import android.util.Base64
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.database.BackupRecordEntity
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.security.SecurityEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Portable password-based AES-256-GCM cryptography (PBKDF2WithHmacSHA256)
 * enabling encrypted backups to be restored safely on a different Android device.
 */
object PortableBackupCrypto {
    private const val PBKDF2_ALGORITHM = "PBKDF2WithHmacSHA256"
    private const val PBKDF2_ITERATIONS = 120_000
    private const val KEY_LENGTH_BITS = 256
    private const val SALT_BYTES = 16
    private const val IV_BYTES = 12
    private const val GCM_TAG_BITS = 128
    private const val CIPHER_TRANSFORMATION = "AES/GCM/NoPadding"

    private val secureRandom = SecureRandom()

    data class EncryptedPayload(
        val saltBase64: String,
        val ivBase64: String,
        val ciphertextBase64: String,
        val iterations: Int
    )

    fun encrypt(plaintext: ByteArray, recoveryPassword: CharArray): EncryptedPayload {
        require(recoveryPassword.size >= MIN_PASSWORD_LENGTH) {
            "Recovery password must be at least $MIN_PASSWORD_LENGTH characters"
        }
        val salt = ByteArray(SALT_BYTES).also { secureRandom.nextBytes(it) }
        val iv = ByteArray(IV_BYTES).also { secureRandom.nextBytes(it) }
        val key = deriveKey(recoveryPassword, salt, PBKDF2_ITERATIONS)
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        val ciphertext = cipher.doFinal(plaintext)
        return EncryptedPayload(
            saltBase64 = Base64.encodeToString(salt, Base64.NO_WRAP),
            ivBase64 = Base64.encodeToString(iv, Base64.NO_WRAP),
            ciphertextBase64 = Base64.encodeToString(ciphertext, Base64.NO_WRAP),
            iterations = PBKDF2_ITERATIONS
        )
    }

    fun decrypt(payload: EncryptedPayload, recoveryPassword: CharArray): ByteArray {
        val salt = Base64.decode(payload.saltBase64, Base64.NO_WRAP)
        val iv = Base64.decode(payload.ivBase64, Base64.NO_WRAP)
        val ciphertext = Base64.decode(payload.ciphertextBase64, Base64.NO_WRAP)
        val key = deriveKey(recoveryPassword, salt, payload.iterations)
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
        return cipher.doFinal(ciphertext)
    }

    private fun deriveKey(password: CharArray, salt: ByteArray, iterations: Int): SecretKeySpec {
        val spec = PBEKeySpec(password, salt, iterations, KEY_LENGTH_BITS)
        return try {
            val secret = SecretKeyFactory.getInstance(PBKDF2_ALGORITHM).generateSecret(spec).encoded
            SecretKeySpec(secret, "AES")
        } finally {
            spec.clearPassword()
        }
    }

    const val MIN_PASSWORD_LENGTH = 6
}

data class BackupExecutionReport(
    val archiveId: String,
    val archiveFilePath: String,
    val formatVersion: Int,
    val schemaVersion: Int,
    val sizeBytes: Long,
    val sha256Hex: String,
    val restoreDryRunVerified: Boolean,
    val stepsCompleted: Int,
    val durationMs: Long,
    val createdAtMs: Long
)

data class RestoreVerificationReport(
    val archiveId: String,
    val formatVersion: Int,
    val schemaVersion: Int,
    val compatibleWithCurrentSchema: Boolean,
    val integrityValid: Boolean,
    val decryptedPayloadBytes: Int
)

/**
 * Independent Backup & Recovery Coordinator implementing the 9-step deterministic workflow
 * defined in Blueprint Section 11.2.
 */
class BackupCoordinator(
    private val dbRepository: DatabaseInfrastructureRepository,
    private val securityEngine: SecurityEngine,
    private val eventDispatcher: EventDispatcher,
    private val errorManager: ErrorManager
) {
    /**
     * Executes all 9 deterministic backup steps:
     * 1. Check DB integrity
     * 2. Create consistent DB snapshot via WAL checkpoint
     * 3. Collect metadata & config manifest
     * 4. Generate versioned backup payload
     * 5. Encrypt with portable PBKDF2 + AES-256-GCM
     * 6. Compute SHA-256 integrity hashes
     * 7. Write atomically to private sandbox archive file
     * 8. Verify archive via RestoreEngine dry-run decrypt & compatibility check
     * 9. Record backup ledger entry in Room & emit event
     */
    suspend fun createAndVerifyBackup(
        recoveryPassword: String,
        configSnapshot: Map<String, String>
    ): AppResult<BackupExecutionReport> = withContext(Dispatchers.IO) {
        val startNs = System.nanoTime()
        if (recoveryPassword.length < PortableBackupCrypto.MIN_PASSWORD_LENGTH) {
            return@withContext AppResult.Failure(
                AppError(
                    code = "BACKUP_WEAK_PASSWORD",
                    component = "BackupCoordinator",
                    technicalMessage = "Recovery password must be at least ${PortableBackupCrypto.MIN_PASSWORD_LENGTH} characters",
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        // Step 1: Check database integrity
        val integrity = dbRepository.runIntegrityCheck()
        if (integrity is AppResult.Failure) return@withContext integrity
        if (!(integrity as AppResult.Success).value.isHealthy) {
            return@withContext AppResult.Failure(
                errorManager.report(
                    code = "BACKUP_ABORTED_CORRUPT_DB",
                    component = "BackupCoordinator",
                    technicalMessage = "Database integrity check failed prior to backup"
                )
            )
        }

        // Step 2: Consistent database snapshot
        val checkpointResult = dbRepository.prepareForBackupSnapshot()
        if (checkpointResult is AppResult.Failure) return@withContext checkpointResult
        val dbFile = (checkpointResult as AppResult.Success).value
        val snapshotBytes = if (dbFile.exists()) dbFile.readBytes() else ByteArray(0)
        val snapshotSha256 = securityEngine.computeSha256Hex(snapshotBytes)

        // Step 3 & 4: Collect metadata & generate structured payload
        val archiveId = "zkb_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(6)}"
        val createdAtMs = System.currentTimeMillis()
        val innerPayloadJson = JSONObject().apply {
            put("archive_id", archiveId)
            put("format_version", BACKUP_FORMAT_VERSION)
            put("schema_version", ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION)
            put("created_at_ms", createdAtMs)
            put("db_snapshot_sha256", snapshotSha256)
            put("db_snapshot_size_bytes", snapshotBytes.size)
            put("db_snapshot_base64", Base64.encodeToString(snapshotBytes, Base64.NO_WRAP))
            put("config_snapshot", JSONObject(configSnapshot))
        }.toString().toByteArray(Charsets.UTF_8)

        val plaintextSha256 = securityEngine.computeSha256Hex(innerPayloadJson)

        // Step 5 & 6: Encrypt & calculate integrity hashes
        val encrypted = runCatching {
            PortableBackupCrypto.encrypt(innerPayloadJson, recoveryPassword.toCharArray())
        }.getOrElse { ex ->
            return@withContext AppResult.Failure(
                errorManager.report(
                    code = "BACKUP_ENCRYPTION_FAILED",
                    component = "BackupCoordinator",
                    technicalMessage = ex.message ?: "Portable backup encryption failed"
                )
            )
        }

        val envelopeJson = JSONObject().apply {
            put("magic", BACKUP_MAGIC)
            put("archive_id", archiveId)
            put("format_version", BACKUP_FORMAT_VERSION)
            put("schema_version", ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION)
            put("created_at_ms", createdAtMs)
            put("plaintext_sha256", plaintextSha256)
            put("kdf", "PBKDF2WithHmacSHA256")
            put("iterations", encrypted.iterations)
            put("salt_b64", encrypted.saltBase64)
            put("iv_b64", encrypted.ivBase64)
            put("ciphertext_b64", encrypted.ciphertextBase64)
        }.toString().toByteArray(Charsets.UTF_8)

        val archiveSha256 = securityEngine.computeSha256Hex(envelopeJson)

        // Step 7: Atomic write to private sandbox destination
        val tempFile = File(securityEngine.sandboxBackupsDir, "$archiveId.tmp")
        val finalFile = File(securityEngine.sandboxBackupsDir, "$archiveId.zkbak")
        runCatching {
            tempFile.writeBytes(envelopeJson)
            if (!tempFile.renameTo(finalFile)) {
                tempFile.copyTo(finalFile, overwrite = true)
                tempFile.delete()
            }
        }.onFailure { ex ->
            tempFile.delete()
            return@withContext AppResult.Failure(
                errorManager.report(
                    code = "BACKUP_WRITE_FAILED",
                    component = "BackupCoordinator",
                    technicalMessage = ex.message ?: "Failed writing backup archive"
                )
            )
        }

        // Step 8: Verify completed backup via RestoreEngine
        val verification = verifyBackupArchive(finalFile, recoveryPassword, expectedOuterSha256 = archiveSha256)
        val verified = verification is AppResult.Success &&
            verification.value.integrityValid &&
            verification.value.compatibleWithCurrentSchema

        // Step 9: Record backup status in Room & emit event
        dbRepository.recordBackup(
            BackupRecordEntity(
                archiveId = archiveId,
                formatVersion = BACKUP_FORMAT_VERSION,
                schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                filePath = finalFile.name,
                sizeBytes = finalFile.length(),
                sha256Hex = archiveSha256,
                encrypted = true,
                verificationStatus = if (verified) "VERIFIED" else "FAILED",
                createdAtMs = createdAtMs
            )
        )
        eventDispatcher.publish(
            CoreEvent.BackupCompleted(
                archiveId = archiveId,
                verified = verified,
                sizeBytes = finalFile.length()
            )
        )

        val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        AppResult.Success(
            BackupExecutionReport(
                archiveId = archiveId,
                archiveFilePath = finalFile.absolutePath,
                formatVersion = BACKUP_FORMAT_VERSION,
                schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                sizeBytes = finalFile.length(),
                sha256Hex = archiveSha256,
                restoreDryRunVerified = verified,
                stepsCompleted = 9,
                durationMs = elapsedMs,
                createdAtMs = createdAtMs
            )
        )
    }

    /**
     * Independent RestoreEngine verification validating format version, SHA-256 tamper protection,
     * password decryption, and schema version compatibility without mutating live DB.
     */
    suspend fun verifyBackupArchive(
        archiveFile: File,
        recoveryPassword: String,
        expectedOuterSha256: String? = null
    ): AppResult<RestoreVerificationReport> = withContext(Dispatchers.IO) {
        if (!archiveFile.exists()) {
            return@withContext AppResult.Failure(
                AppError("RESTORE_FILE_MISSING", "RestoreEngine", "Backup file does not exist")
            )
        }
        runCatching {
            val rawBytes = archiveFile.readBytes()
            if (expectedOuterSha256 != null && !securityEngine.verifySha256(rawBytes, expectedOuterSha256)) {
                return@withContext AppResult.Failure(
                    AppError("RESTORE_OUTER_HASH_MISMATCH", "RestoreEngine", "Archive file hash mismatch (tampered)")
                )
            }
            val envelope = JSONObject(String(rawBytes, Charsets.UTF_8))
            if (envelope.optString("magic") != BACKUP_MAGIC) {
                return@withContext AppResult.Failure(
                    AppError("RESTORE_INVALID_MAGIC", "RestoreEngine", "Unrecognized backup format header")
                )
            }
            val formatVersion = envelope.getInt("format_version")
            val schemaVersion = envelope.getInt("schema_version")
            val archiveId = envelope.getString("archive_id")
            val expectedPlainSha = envelope.getString("plaintext_sha256")

            val encrypted = PortableBackupCrypto.EncryptedPayload(
                saltBase64 = envelope.getString("salt_b64"),
                ivBase64 = envelope.getString("iv_b64"),
                ciphertextBase64 = envelope.getString("ciphertext_b64"),
                iterations = envelope.getInt("iterations")
            )

            val decryptedBytes = PortableBackupCrypto.decrypt(encrypted, recoveryPassword.toCharArray())
            val plainValid = securityEngine.verifySha256(decryptedBytes, expectedPlainSha)
            val innerJson = JSONObject(String(decryptedBytes, Charsets.UTF_8))
            val decodedSnapshot = Base64.decode(innerJson.getString("db_snapshot_base64"), Base64.NO_WRAP)
            val snapshotValid = securityEngine.verifySha256(
                decodedSnapshot,
                innerJson.getString("db_snapshot_sha256")
            )
            val compatible = formatVersion <= BACKUP_FORMAT_VERSION &&
                schemaVersion <= ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION

            AppResult.Success(
                RestoreVerificationReport(
                    archiveId = archiveId,
                    formatVersion = formatVersion,
                    schemaVersion = schemaVersion,
                    compatibleWithCurrentSchema = compatible,
                    integrityValid = plainValid && snapshotValid,
                    decryptedPayloadBytes = decryptedBytes.size
                )
            )
        }.getOrElse { ex ->
            AppResult.Failure(
                AppError(
                    code = "RESTORE_DECRYPT_OR_PARSE_FAILED",
                    component = "RestoreEngine",
                    technicalMessage = ex.message ?: "Wrong recovery password or corrupted archive"
                )
            )
        }
    }

    companion object {
        const val BACKUP_MAGIC = "ZAIKO_BACKUP_V1"
        const val BACKUP_FORMAT_VERSION = 1
    }
}
