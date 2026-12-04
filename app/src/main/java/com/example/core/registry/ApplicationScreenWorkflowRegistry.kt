package com.example.core.registry

import androidx.room.withTransaction
import com.example.core.ai.database.TurkishTextNormalizer
import com.example.core.database.AppScreenRegistryEntity
import com.example.core.database.AppWorkflowDefinitionEntity
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.database.ZaikoFoundationDatabase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class ScreenWorkflowSearchResult(
    val query: String,
    val screens: List<AppScreenRegistryEntity>,
    val workflows: List<AppWorkflowDefinitionEntity>
)

/**
 * Searchable Screen & Workflow Metadata Registry stored in `zaiko_foundation.db` (v4).
 *
 * Allows `Zaiko Intelligence` to explain screens and multi-step Turkish procedures
 * accurately from verified definitions without hallucinating UI paths or steps.
 */
class ApplicationScreenWorkflowRegistry(
    private val database: ZaikoFoundationDatabase
) {
    private val dao = database.appGraphAndAssetDao()

    suspend fun seedDefaultsIfEmpty() = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        database.withTransaction {
            if (dao.countScreens() == 0) {
                defaultScreens(now).forEach { dao.upsertScreen(it) }
            }
            if (dao.countWorkflows() == 0) {
                defaultWorkflows(now).forEach { dao.upsertWorkflow(it) }
            }
        }
    }

    suspend fun listAllScreens(): List<AppScreenRegistryEntity> {
        seedDefaultsIfEmpty()
        return dao.listAllScreens()
    }

    suspend fun listAllWorkflows(): List<AppWorkflowDefinitionEntity> {
        seedDefaultsIfEmpty()
        return dao.listAllWorkflows()
    }

    suspend fun searchScreensAndWorkflows(query: String, limit: Int = 4): ScreenWorkflowSearchResult =
        withContext(Dispatchers.IO) {
            seedDefaultsIfEmpty()
            val foldedTokens = TurkishTextNormalizer.foldTurkish(query)
                .split(Regex("\\s+"))
                .filter { it.length >= 2 && it !in STOP_WORDS_TR }
                .distinct()

            val allScreens = dao.listAllScreens()
            val allWorkflows = dao.listAllWorkflows()

            if (foldedTokens.isEmpty()) {
                return@withContext ScreenWorkflowSearchResult(
                    query = query,
                    screens = allScreens.take(limit),
                    workflows = allWorkflows.take(limit)
                )
            }

            val scoredWorkflows = allWorkflows.mapNotNull { wf ->
                val haystack = TurkishTextNormalizer.foldTurkish(
                    "${wf.titleTr} ${wf.purposeTr} ${wf.searchKeywords} ${wf.stepSequenceTr}"
                )
                val titleFold = TurkishTextNormalizer.foldTurkish(wf.titleTr)
                var score = 0
                for (t in foldedTokens) {
                    if (titleFold.contains(t)) score += 3
                    else if (haystack.contains(t)) score += 1
                }
                if (score > 0) wf to score else null
            }.sortedByDescending { it.second }.take(limit).map { it.first }

            val scoredScreens = allScreens.mapNotNull { scr ->
                val haystack = TurkishTextNormalizer.foldTurkish(
                    "${scr.screenNameTr} ${scr.descriptionTr} ${scr.searchKeywords} ${scr.helpContentTr}"
                )
                val titleFold = TurkishTextNormalizer.foldTurkish(scr.screenNameTr)
                var score = 0
                for (t in foldedTokens) {
                    if (titleFold.contains(t)) score += 3
                    else if (haystack.contains(t)) score += 1
                }
                if (score > 0) scr to score else null
            }.sortedByDescending { it.second }.take(limit).map { it.first }

            ScreenWorkflowSearchResult(
                query = query,
                screens = scoredScreens,
                workflows = scoredWorkflows
            )
        }

    companion object {
        private val STOP_WORDS_TR = setOf(
            "nasil", "yapilir", "eklerim", "kaydederim", "yapabilirim", "hangi", "ekrandan",
            "adimlari", "neler", "icin", "ile", "bir", "bu", "su", "nedir"
        )

        private fun defaultScreens(now: Long): List<AppScreenRegistryEntity> = listOf(
            AppScreenRegistryEntity(
                screenId = "inventory_overview",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "inventory_overview"),
                moduleId = "inventory",
                screenNameTr = "Stok Yönetimi",
                descriptionTr = "Aktif ürünleri arayın, kritik stok KPI kartlarını inceleyin, yeni ürün oluşturun veya hızlı stok hareketi başlatın.",
                route = "destination/STOKLAR",
                availableActionsJson = "[\"yeni_urun_ekle\",\"stok_girisi\",\"stok_cikisi\",\"arama_ve_filtre\"]",
                relatedEntitiesJson = "[\"PRODUCT\",\"STOCK_BALANCE\",\"PART_CATEGORY\",\"STOCK_LOCATION\"]",
                searchKeywords = "stoklar urun listesi arama filtre kritik stok ozeti",
                helpContentTr = "Alt gezinme çubuğundan Stoklar sekmesine dokunarak tüm ürünlerin kullanılabilir bakiyelerini görebilir, hızlı stok girişi/çıkışı yapabilirsiniz.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "inventory_product_detail",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "inventory_product_detail"),
                moduleId = "inventory",
                screenNameTr = "Ürün Detayı",
                descriptionTr = "Seçili ürünün lokasyon bazlı bakiyelerini, tedarikçilerini, değiştirilemez hareket defterini ve teknik özelliklerini görüntüler.",
                route = "inventory/product/{partId}",
                availableActionsJson = "[\"stok_girisi\",\"stok_cikisi\",\"sayim_duzeltme\",\"depo_transferi\",\"ai_analiz\"]",
                relatedEntitiesJson = "[\"PRODUCT\",\"STOCK_ITEM\",\"STOCK_MOVEMENT\",\"SUPPLIER\",\"APP_ASSET\"]",
                searchKeywords = "urun detayi bakiye hareket gecmisi tedarikci barkod sku sayim transfer",
                helpContentTr = "Stok Yönetimi ekranında bir ürün kartına dokunarak Ürün Detayı ekranını açabilir ve stok giriş/çıkış/transfer işlemlerini doğrudan başlatabilirsiniz.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "ai_assistant",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "ai_assistant"),
                moduleId = "ai_core",
                screenNameTr = "Zaiko AI Asistan",
                descriptionTr = "Türkçe sorularla stok analizi yapın, grafik ilişkilerini inceleyin, işlem taslaklarını onaylayın veya uygulama kullanım adımlarını öğrenin.",
                route = "overlay/AI_ASSISTANT",
                availableActionsJson = "[\"soru_sor\",\"taslak_onayla\",\"taslak_reddet\",\"geri_bildirim\"]",
                relatedEntitiesJson = "[\"AI_CONVERSATION\",\"AI_ACTION_DRAFT\",\"APP_WORKFLOW_DEFINITION\"]",
                searchKeywords = "yapay zeka asistan sohbet soru taslak onay",
                helpContentTr = "Üst çubuktaki AI simgesinden veya Ana Sayfa / Diğer menüsünden açılır. Yazma işlemleri mutlaka kullanıcı onayıyla çalışır.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "ai_control_center",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "ai_control_center"),
                moduleId = "ai_core",
                screenNameTr = "AI Kontrol Merkezi",
                descriptionTr = "Acil Durdurma (Kill Switch), salt okunur/onay modu, yetki seviyesi ve SHA-256 denetim defterini yönetin.",
                route = "overlay/AI_CONTROL_CENTER",
                availableActionsJson = "[\"kill_switch\",\"salt_okunur\",\"denetim_dogrula\",\"bellek_temizle\"]",
                relatedEntitiesJson = "[\"AI_AUDIT_EVENT\",\"AI_GOVERNANCE\"]",
                searchKeywords = "kontrol merkezi yetki guvenlik kill switch denetim sha256",
                helpContentTr = "Diğer sekmesinden AI Kontrol Merkezi'ni açarak tüm AI izinlerini ve acil durdurma anahtarını yönetebilirsiniz.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "ai_knowledge_coverage",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "ai_knowledge_coverage"),
                moduleId = "ai_core",
                screenNameTr = "AI Bilgi Kapsamı ve Sağlığı",
                descriptionTr = "FTS4 belge sayısını, bilgi grafı durumunu ve modül AI kapsamasını denetler ve yeniden indeksler.",
                route = "overlay/AI_KNOWLEDGE_COVERAGE",
                availableActionsJson = "[\"indeks_yenile\",\"degerlendirme_calistir\"]",
                relatedEntitiesJson = "[\"KNOWLEDGE_DOCUMENT\",\"GRAPH_NODE\",\"GRAPH_EDGE\"]",
                searchKeywords = "bilgi kapsami fts4 indeks saglik graf degerlendirme",
                helpContentTr = "Bilgi indeksinin tazeliğini kontrol etmek ve yeniden indeksleme başlatmak için Diğer > AI Bilgi Kapsamı ekranını kullanın.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "ai_model_performance",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "ai_model_performance"),
                moduleId = "ai_core",
                screenNameTr = "AI Model, Performans ve Yedekleme",
                descriptionTr = "İsteğe bağlı cihaz içi LiteRT-LM model paketlerini, geri alma (rollback) durumunu ve doğrulanmış AI yedeklerini yönetir.",
                route = "overlay/AI_MODEL_AND_PERFORMANCE",
                availableActionsJson = "[\"model_bosalt\",\"model_geri_al\",\"yedek_al\"]",
                relatedEntitiesJson = "[\"AI_MODEL_PACKAGE\",\"AI_WORKFLOW_TASK\"]",
                searchKeywords = "model performans litert rollback yedekleme",
                helpContentTr = "Yerel model paketlerini stok verilerini etkilemeden kaldırabilir, bilinen iyi sürüme dönebilir veya AI ayar yedeklemesi alabilirsiniz.",
                updatedAtMs = now
            ),
            AppScreenRegistryEntity(
                screenId = "database_graph_control",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.SCREEN, "database_graph_control"),
                moduleId = "infrastructure",
                screenNameTr = "Veritabanı ve Çift Graf Merkezi",
                descriptionTr = "İki fiziksel veritabanının (zaiko_foundation.db v4 ve zaiko_ai.db v3) sağlığını, Uygulama Grafını, Varlık Kayıtlarını ve 4 AI ajan rolünü izler.",
                route = "overlay/DATABASE_AND_GRAPH_CONTROL",
                availableActionsJson = "[\"uygulama_grafi_uzlastir\",\"veri_kuratoru_senkronize\",\"varlik_dogrula\",\"kendi_kendini_duzelt\"]",
                relatedEntitiesJson = "[\"APP_GRAPH_NODE\",\"AI_GRAPH_CANDIDATE\",\"APP_ASSET\"]",
                searchKeywords = "veritabani cift graf varlik asset veri kuratoru koruyucu kontrol",
                helpContentTr = "Diğer sekmesinden Veritabanı, Çift Graf ve Varlık Merkezi'ni açarak her iki veritabanını, varlık SHA-256 bütünlüğünü ve bekleyen graf adaylarını yönetebilirsiniz.",
                updatedAtMs = now
            )
        )

        private fun defaultWorkflows(now: Long): List<AppWorkflowDefinitionEntity> = listOf(
            AppWorkflowDefinitionEntity(
                workflowId = "wf_stock_in",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_stock_in"),
                moduleId = "inventory",
                titleTr = "Stok Girişi Kaydetme",
                purposeTr = "Depoya teslim alınan ürünleri mevcut veya yeni stoğa ekler ve değiştirilemez hareket defterine STOCK_RECEIVED kaydı düşer.",
                stepSequenceTr = "1) Stok Yönetimi ekranından ilgili ürüne dokunarak Ürün Detayı ekranını açın (veya kart üzerindeki hızlı Giriş düğmesini seçin). 2) Hedef depo/lokasyonu ve pozitif giriş miktarını girin. 3) İsteğe bağlı birim maliyet ve açıklama ekleyip onaylayın. Alternatif olarak Zaiko AI Asistan'da '<ürün> için <miktar> adet giriş taslağı hazırla' komutunu verip taslağı onaylayabilirsiniz.",
                validationRulesTr = "Miktar sıfırdan büyük olmalıdır; birim maliyet girilirse negatif olamaz; yinelenen istekler idempotencyKey ile engellenir.",
                requiredPermissions = "STOCK_WRITE",
                relatedScreenId = "inventory_product_detail",
                searchKeywords = "stok girisi nasil yapilir malzeme ekle teslim al arttir",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_stock_out",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_stock_out"),
                moduleId = "inventory",
                titleTr = "Stok Çıkışı Kaydetme",
                purposeTr = "Üretim, satış veya sarfiyat amacıyla stok düşüşü yapar ve STOCK_ISSUED hareket kaydı oluşturur.",
                stepSequenceTr = "1) Ürün Detayı ekranından 'Stok Çıkışı' işlemini seçin. 2) Kaynak lokasyonu ve düşülecek miktarı belirtin. 3) Zorunlu çıkış nedenini yazıp işlemi onaylayın.",
                validationRulesTr = "Çıkış miktarı mevcut kullanılabilir bakiyeyi aşamaz ve açıklama alanı boş bırakılamaz.",
                requiredPermissions = "STOCK_WRITE",
                relatedScreenId = "inventory_product_detail",
                searchKeywords = "stok cikisi nasil yapilir sevk sarf dusme cikis",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_stock_adjustment",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_stock_adjustment"),
                moduleId = "inventory",
                titleTr = "Sayım Düzeltmesi Yapma",
                purposeTr = "Fiziksel sayım sonucunu baz alarak sistem bakiyesini fark hareketiyle (ADJUSTMENT_IN/OUT) eşitler.",
                stepSequenceTr = "1) Ürün Detayı ekranından 'Sayım Düzelt' seçeneğini açın. 2) Lokasyonu ve fiziksel sayımda bulunan toplam miktarı girin. 3) Sayım farkı nedenini girerek onaylayın.",
                validationRulesTr = "Sayılan miktar negatif olamaz ve rezerve edilen miktarın altına düşemez; mevcut bakiye ile fark yoksa kayıt oluşturulmaz.",
                requiredPermissions = "STOCK_ADJUST",
                relatedScreenId = "inventory_product_detail",
                searchKeywords = "sayim duzeltme nasil yapilir envanter sayimi stok esitleme",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_stock_transfer",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_stock_transfer"),
                moduleId = "inventory",
                titleTr = "Depo ve Lokasyon Transferi",
                purposeTr = "Bir ürünün belirli miktarını kaynak lokasyondan hedef lokasyona çift taraflı (TRANSFER_OUT + TRANSFER_IN) taşır.",
                stepSequenceTr = "1) Ürün Detayı ekranından 'Transfer Et' düğmesine dokunun. 2) Kaynak ve hedef lokasyonları seçip transfer miktarını girin. 3) Onayladığınızda her iki lokasyon bakiyesi tek ACID işlemde güncellenir.",
                validationRulesTr = "Kaynak ve hedef lokasyon farklı olmalı; kaynak lokasyonda yeterli kullanılabilir stok bulunmalıdır.",
                requiredPermissions = "STOCK_WRITE",
                relatedScreenId = "inventory_product_detail",
                searchKeywords = "transfer nasil yapilir depo degistir raf tasima lokasyon aktarim",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_create_product",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_create_product"),
                moduleId = "inventory",
                titleTr = "Yeni Ürün Oluşturma",
                purposeTr = "Kataloğa benzersiz SKU kodlu yeni bir stok kalemi ve isteğe bağlı açılış bakiyesi ekler.",
                stepSequenceTr = "1) Stok Yönetimi ekranında '+ Ürün Ekle' düğmesine basın. 2) Ürün adı, benzersiz SKU, ölçü birimi, kategori, minimum stok eşiği ve varsa açılış miktarını girin. 3) Kaydet'e bastığınızda ürün ve açılış hareketi aynı anda kaydedilir.",
                validationRulesTr = "SKU kodu sistemde benzersiz olmalıdır; barkod girilirse başka bir üründe kullanılmamış olmalıdır.",
                requiredPermissions = "CATALOG_WRITE",
                relatedScreenId = "inventory_overview",
                searchKeywords = "yeni urun nasil eklenir urun olusturma katalog ekle sku",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_min_stock_update",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_min_stock_update"),
                moduleId = "inventory",
                titleTr = "Minimum Stok Eşiği Güncelleme",
                purposeTr = "Ürünün kritik stok uyarı eşiğini günceller ve onaylı AI düzeltme taslaklarıyla da çalıştırılabilir.",
                stepSequenceTr = "1) Zaiko AI Asistan'da '<ürün> minimum stok değerini <sayı> yap' komutuyla taslak oluşturun veya ürün kartından minimum eşiği düzenleyin. 2) Önce/sonra farkını inceleyip onaylayın.",
                validationRulesTr = "Yeni minimum stok eşiği sıfır veya pozitif tam sayı/milli-birim değerinde olmalıdır.",
                requiredPermissions = "CATALOG_WRITE",
                relatedScreenId = "ai_assistant",
                searchKeywords = "minimum stok esik guncelleme duzeltme",
                updatedAtMs = now
            ),
            AppWorkflowDefinitionEntity(
                workflowId = "wf_dual_db_maintenance",
                globalId = UniversalRecordIdentity.buildUri(ZaikoEntityType.WORKFLOW, "wf_dual_db_maintenance"),
                moduleId = "infrastructure",
                titleTr = "Çift Veritabanı, Graf ve Varlık Bakımı",
                purposeTr = "İş veritabanı ile AI veritabanı arasındaki graf tutarlılığını, dosya SHA-256 doğrulamasını ve AI kendi kendini düzeltme taramasını yürütür.",
                stepSequenceTr = "1) Diğer > 'Veritabanı, Çift Graf ve Varlık Merkezi' ekranını açın. 2) 'Uygulama Grafını Uzlaştır' ile iş grafını yenileyin. 3) 'Veri Küratörü Senkronizasyonu' veya 'Kendi Kendini Düzeltme Taraması' ile AI indekslerini güncelleyin. 4) Bekleyen aday graf ilişkilerini tek tek onaylayın veya reddedin.",
                validationRulesTr = "AI kendi kendini düzeltme işlemleri yalnızca türetilmiş AI indekslerini yeniler; zaiko_foundation.db üzerindeki stok veya hareket verilerine dokunmaz.",
                requiredPermissions = "INFRASTRUCTURE_MAINTAIN",
                relatedScreenId = "database_graph_control",
                searchKeywords = "veritabani bakimi graf uzlastirma varlik dogrulama ai duzeltme",
                updatedAtMs = now
            )
        )
    }
}
