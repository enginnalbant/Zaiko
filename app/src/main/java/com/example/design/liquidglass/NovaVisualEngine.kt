package com.example.design.liquidglass

import androidx.compose.runtime.Immutable

/**
 * NOVA VISUAL ENGINE — ANDROID NATIVE JETPACK COMPOSE PARITY LAYER
 * Synchronizes Android with Zaiko/NovaOS's Modular Visual Rendering & Interaction System:
 *  - 4 Visual Style Categories (Glass, Physical, Geometric, Atmosphere)
 *  - 4 Hardware Quality Profiles (Eco, Balanced, High, Ultra) with GPU Effect Budgets
 *  - Composable Visual Effects independent of base material preset
 */
enum class NovaStyleCategory(val titleTr: String) {
    GLASS("Cam Tabanlı Stiller"),
    PHYSICAL("Fiziksel Materyaller"),
    GEOMETRIC("Geometrik & Yüzey Stilleri"),
    ATMOSPHERE("Işık & Atmosfer Stilleri")
}

enum class NovaQualityProfile(
    val titleTr: String,
    val targetFps: Int,
    val maxEffectBudget: Int,
    val maxGpuMemoryMb: Int,
    val maxBlurDp: Float
) {
    ECO("Eco (Minimum GPU)", 60, 24, 32, 14f),
    BALANCED("Balanced (Günlük)", 90, 56, 96, 28f),
    HIGH("High (Yüksek Kalite)", 120, 110, 192, 44f),
    ULTRA("Ultra (Maksimum Optik)", 144, 220, 384, 64f)
}

@Immutable
data class NovaOpticalEffectLayer(
    val id: String,
    val nameTr: String,
    val gpuCost: Int,
    val enabled: Boolean = true,
    val intensity: Float = 0.65f
)

@Immutable
data class NovaVisualMaterialProfile(
    val styleId: String,
    val nameTr: String,
    val category: NovaStyleCategory,
    val ior: Float = 1.52f,
    val dispersion: Float = 0.28f,
    val roughness: Float = 0.16f,
    val metalness: Float = 0.0f,
    val blurDp: Float = 24f,
    val qualityProfile: NovaQualityProfile = NovaQualityProfile.HIGH,
    val effects: List<NovaOpticalEffectLayer> = emptyList()
) {
    /** L4/L9 Effect Budget Enforcement matching Web/Windows/Rust exact caps */
    fun activeEffectsWithinBudget(powerSaver: Boolean = false): List<NovaOpticalEffectLayer> {
        val cap = if (powerSaver) (qualityProfile.maxEffectBudget * 0.65f).toInt() else qualityProfile.maxEffectBudget
        var used = 0
        val admitted = mutableListOf<NovaOpticalEffectLayer>()
        for (fx in effects) {
            if (!fx.enabled) continue
            if (used + fx.gpuCost <= cap) {
                used += fx.gpuCost
                admitted += fx
            }
        }
        return admitted
    }
}

object NovaVisualEnginePresets {
    val LiquidGlass = NovaVisualMaterialProfile(
        styleId = "liquid-glass",
        nameTr = "Sıvı Cam (Liquid Glass)",
        category = NovaStyleCategory.GLASS,
        ior = 1.52f,
        dispersion = 0.32f,
        roughness = 0.08f,
        effects = listOf(
            NovaOpticalEffectLayer("refraction", "Işık Kırılması", 8),
            NovaOpticalEffectLayer("fresnel", "Fresnel Kenar Yansıması", 5),
            NovaOpticalEffectLayer("rim-lighting", "Kenar Aydınlatması", 4),
            NovaOpticalEffectLayer("touch-ripple", "Dokunuş Dalgası", 5)
        )
    )

    val Diamond = NovaVisualMaterialProfile(
        styleId = "diamond",
        nameTr = "Elmas Kırılımı",
        category = NovaStyleCategory.PHYSICAL,
        ior = 2.42f,
        dispersion = 0.92f,
        roughness = 0.02f,
        metalness = 0.14f,
        qualityProfile = NovaQualityProfile.ULTRA,
        effects = listOf(
            NovaOpticalEffectLayer("refraction", "Işık Kırılması", 8),
            NovaOpticalEffectLayer("dispersion", "Dalga Boyu Ayrışması", 9),
            NovaOpticalEffectLayer("caustics", "Kostik Desenler", 12)
        )
    )

    val Titanium = NovaVisualMaterialProfile(
        styleId = "titanium",
        nameTr = "Titanyum Yüzey",
        category = NovaStyleCategory.PHYSICAL,
        ior = 1.95f,
        dispersion = 0.0f,
        roughness = 0.32f,
        metalness = 0.84f,
        qualityProfile = NovaQualityProfile.BALANCED
    )

    val NeonGlass = NovaVisualMaterialProfile(
        styleId = "neon-glass",
        nameTr = "Neon Işıklı Cam",
        category = NovaStyleCategory.ATMOSPHERE,
        ior = 1.54f,
        dispersion = 0.26f,
        roughness = 0.12f,
        qualityProfile = NovaQualityProfile.HIGH
    )
}
