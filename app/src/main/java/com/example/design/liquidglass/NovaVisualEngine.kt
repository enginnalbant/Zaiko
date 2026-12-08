package com.example.design.liquidglass

import androidx.compose.runtime.Immutable

/**
 * NOVA VISUAL ENGINE 2.0 — ANDROID NATIVE JETPACK COMPOSE PARITY LAYER
 * Synchronizes Android with Zaiko/NovaOS's 5-Product Visual Rendering Platform:
 *  - Nova Obsidian Default Profile (Smoked Optical Glass · Balanced · Dark · Subtle Motion)
 *  - 5 Flagship Glass Families + Physical Material separation
 *  - 12 Blur Algorithms, 8 Scope Levels, Display P3 / Rec.2020 / HDR10 / ACES Color Management
 *  - Dynamic Dependency-Solved Render Graph pass planner & GPU Effect Budget Gate
 */
enum class NovaStyleCategory(val titleTr: String) {
    GLASS("Cam Tabanlı Stiller"),
    PHYSICAL("Fiziksel Materyaller"),
    GEOMETRIC("Geometrik & Yüzey Stilleri"),
    ATMOSPHERE("Işık & Atmosfer Stilleri")
}

enum class NovaFlagshipFamily(val titleTr: String, val mappedStyleId: String) {
    OBSIDIAN_GLASS("Nova Obsidian • Füme Optik Cam", "smoked-glass"),
    OPTICAL_CRYSTAL("Optik Kristal (K9)", "crystal-glass"),
    SATIN_DIFFUSION("Saten Difüzyon", "satin-glass"),
    PRISMATIC_GLASS("Prizmatik Spektral Cam", "prism-glass"),
    FLUID_GLASS("Akışkan Sıvı Cam", "liquid-glass")
}

enum class NovaBlurAlgorithm(val label: String) {
    DUAL_KAWASE("Dual Kawase Blur"),
    GAUSSIAN("Gaussian Blur"),
    KAWASE("Kawase Blur"),
    MIPMAP("Mipmap Blur"),
    DIRECTIONAL("Directional Blur"),
    RADIAL("Radial Blur"),
    BOKEH("Bokeh Blur"),
    DEPTH_AWARE("Depth-aware Blur"),
    ANISOTROPIC("Anisotropic Blur"),
    SELECTIVE("Selective Blur"),
    ADAPTIVE("Adaptive Blur"),
    MULTI_SCALE("Multi-scale Blur")
}

enum class NovaColorSpaceStandard(val label: String, val isHdr: Boolean) {
    SRGB("sRGB", false),
    DISPLAY_P3("Display P3 (D65 ≠ DCI-P3)", false),
    REC_2020("Rec. 2020", true),
    LINEAR_RGB("Linear RGB", false),
    SCRGB("scRGB", true),
    HDR10_PQ("HDR10 / PQ", true),
    HLG("HLG", true),
    ACES_TONEMAP("ACES Tone Mapping", true)
}

enum class NovaVisualScopeLevel(val precedence: Int) {
    GLOBAL(1),
    WORKSPACE(2),
    APPLICATION(3),
    WINDOW(4),
    COMPONENT(5),
    STATE(6),
    DEVICE(7),
    DISPLAY(8)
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
    val flagshipFamily: NovaFlagshipFamily? = null,
    val blurAlgorithm: NovaBlurAlgorithm = NovaBlurAlgorithm.DUAL_KAWASE,
    val colorSpace: NovaColorSpaceStandard = NovaColorSpaceStandard.DISPLAY_P3,
    val ior: Float = 1.48f,
    val dispersion: Float = 0.18f,
    val roughness: Float = 0.18f,
    val metalness: Float = 0.04f,
    val blurDp: Float = 20f,
    val qualityProfile: NovaQualityProfile = NovaQualityProfile.BALANCED,
    val effects: List<NovaOpticalEffectLayer> = emptyList()
) {
    /** Effect Budget Enforcement matching Web/Windows/Rust exact caps */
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

    /** Dynamic Render Graph pass pruning: disabled passes are skipped on GPU */
    fun activeRenderGraphPasses(): List<String> {
        val activeIds = activeEffectsWithinBudget().map { it.id }.toSet()
        val passes = mutableListOf("scene-inputs", "scene-capture", "bg-sampling")
        if (blurDp > 0f) passes += "blur-pass:${blurAlgorithm.name}"
        val needsDepth = "refraction" in activeIds || "reflection" in activeIds || "fresnel" in activeIds
        if (needsDepth) passes += "depth-normal"
        if ("refraction" in activeIds) passes += "refraction-pass"
        if ("reflection" in activeIds) passes += "reflection-pass"
        if ("fresnel" in activeIds) passes += "fresnel-specular"
        passes += "material-comp"
        if ("bloom" in activeIds) passes += "bloom-grading"
        passes += "final-compositor"
        passes += "display-output:${colorSpace.name}"
        return passes
    }
}

enum class NovaVisualCharacter(val label: String) {
    OPTICAL_LUXURY("01. Optical Luxury"),
    OBSIDIAN("02. Obsidian"),
    SPECTRAL("03. Spectral"),
    FLUID_ARCHITECTURE("04. Fluid Architecture")
}

enum class NovaBrdfModel(val label: String) {
    COOK_TORRANCE_GGX("Cook-Torrance (GGX)"),
    GGX("GGX"),
    DISNEY_PRINCIPLED("Disney Principled BRDF"),
    BECKMANN("Beckmann"),
    BLINN_PHONG("Blinn-Phong"),
    PHONG("Phong"),
    LAMBERT("Lambert")
}

enum class NovaRenderQualityTier(val label: String, val renderScale: Float) {
    STUDIO("Studio", 1.5f),
    CINEMATIC("Cinematic", 1.25f),
    REALTIME_ULTRA("Realtime Ultra", 1.0f),
    REALTIME_BALANCED("Realtime Balanced", 0.85f),
    EFFICIENCY("Efficiency", 0.65f),
    COMPATIBILITY("Compatibility", 0.5f)
}

object NovaVisualEnginePresets {
    /** Section 11 Default Premium Profile: Nova Obsidian (Clean Optical Glass — Zero Grain / Zero Glow) */
    val NovaObsidianDefault = NovaVisualMaterialProfile(
        styleId = "smoked-glass",
        nameTr = "Nova Obsidian (Default · Grensiz/Glowsuz)",
        category = NovaStyleCategory.GLASS,
        flagshipFamily = NovaFlagshipFamily.OBSIDIAN_GLASS,
        blurAlgorithm = NovaBlurAlgorithm.DUAL_KAWASE,
        colorSpace = NovaColorSpaceStandard.DISPLAY_P3,
        ior = 1.5200f,
        dispersion = 0.15f,
        roughness = 0.12f,
        metalness = 0.0f,
        blurDp = 20f,
        qualityProfile = NovaQualityProfile.BALANCED,
        effects = listOf(
            NovaOpticalEffectLayer("refraction", "Subtle Refraction", 8),
            NovaOpticalEffectLayer("fresnel", "Fresnel Edge Reflection", 5),
            NovaOpticalEffectLayer("reflection", "Environment Reflection", 6),
            NovaOpticalEffectLayer("ggx-specular", "Cook-Torrance GGX Specular (Glowsuz)", 5)
        )
    )

    val OpticalCrystal = NovaVisualMaterialProfile(
        styleId = "crystal-glass",
        nameTr = "Optik Kristal (K9)",
        category = NovaStyleCategory.GLASS,
        flagshipFamily = NovaFlagshipFamily.OPTICAL_CRYSTAL,
        ior = 1.56f,
        dispersion = 0.34f,
        roughness = 0.04f,
        blurDp = 14f,
        qualityProfile = NovaQualityProfile.HIGH
    )

    val LiquidGlass = NovaVisualMaterialProfile(
        styleId = "liquid-glass",
        nameTr = "Akışkan Sıvı Cam (Fluid Glass)",
        category = NovaStyleCategory.GLASS,
        flagshipFamily = NovaFlagshipFamily.FLUID_GLASS,
        ior = 1.52f,
        dispersion = 0.44f,
        roughness = 0.06f,
        qualityProfile = NovaQualityProfile.HIGH
    )

    val Diamond = NovaVisualMaterialProfile(
        styleId = "diamond",
        nameTr = "Elmas Kırılımı",
        category = NovaStyleCategory.PHYSICAL,
        ior = 2.4175f,
        dispersion = 0.92f,
        roughness = 0.02f,
        metalness = 0.14f,
        qualityProfile = NovaQualityProfile.ULTRA
    )
}
