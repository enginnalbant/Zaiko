//! NOVA VISUAL ENGINE — NATIVE RUST CORE (L0 Platform HAL · L2 Memory Budget · L9 Performance Engine)
//! Provides deterministic hardware quality profile resolution (Eco/Balanced/High/Ultra),
//! GPU effect budget enforcement, and PBR material/IOR validation for Windows Native Desktop.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum QualityProfileId {
    Eco,
    Balanced,
    High,
    Ultra,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QualityProfileSpec {
    pub id: QualityProfileId,
    pub target_fps: u32,
    pub resolution_scale: f32,
    pub max_effect_budget: u32,
    pub max_gpu_memory_mb: u32,
    pub max_blur_px: u32,
    pub allow_webgpu_shaders: bool,
    pub allow_occlusion_culling: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareProbeInput {
    pub cpu_cores: u32,
    pub ram_gb: u32,
    pub has_webgpu: bool,
    pub has_webgl2: bool,
    pub on_battery_saver: bool,
    pub thermal_throttled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EffectAllocationRequest {
    pub effect_id: String,
    pub gpu_cost: u32,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EffectBudgetResult {
    pub profile: QualityProfileId,
    pub budget_cap: u32,
    pub used_budget: u32,
    pub active_effect_ids: Vec<String>,
    pub throttled_effect_ids: Vec<String>,
}

pub fn get_quality_profile_spec(id: QualityProfileId) -> QualityProfileSpec {
    match id {
        QualityProfileId::Eco => QualityProfileSpec {
            id,
            target_fps: 60,
            resolution_scale: 0.5,
            max_effect_budget: 24,
            max_gpu_memory_mb: 32,
            max_blur_px: 14,
            allow_webgpu_shaders: false,
            allow_occlusion_culling: true,
        },
        QualityProfileId::Balanced => QualityProfileSpec {
            id,
            target_fps: 90,
            resolution_scale: 0.75,
            max_effect_budget: 56,
            max_gpu_memory_mb: 96,
            max_blur_px: 28,
            allow_webgpu_shaders: true,
            allow_occlusion_culling: true,
        },
        QualityProfileId::High => QualityProfileSpec {
            id,
            target_fps: 120,
            resolution_scale: 1.0,
            max_effect_budget: 110,
            max_gpu_memory_mb: 192,
            max_blur_px: 44,
            allow_webgpu_shaders: true,
            allow_occlusion_culling: true,
        },
        QualityProfileId::Ultra => QualityProfileSpec {
            id,
            target_fps: 144,
            resolution_scale: 1.5,
            max_effect_budget: 220,
            max_gpu_memory_mb: 384,
            max_blur_px: 64,
            allow_webgpu_shaders: true,
            allow_occlusion_culling: true,
        },
    }
}

/// L9 Intelligence Core: Select optimal quality profile based on CPU/RAM/GPU/Power/Thermal telemetry.
pub fn recommend_quality_profile(hw: &HardwareProbeInput) -> QualityProfileId {
    if hw.on_battery_saver || hw.thermal_throttled || (!hw.has_webgpu && !hw.has_webgl2) {
        return QualityProfileId::Eco;
    }
    if hw.has_webgpu && hw.ram_gb >= 16 && hw.cpu_cores >= 12 {
        return QualityProfileId::Ultra;
    }
    if (hw.has_webgpu || hw.has_webgl2) && hw.ram_gb >= 8 && hw.cpu_cores >= 8 {
        return QualityProfileId::High;
    }
    if hw.has_webgl2 && hw.ram_gb >= 4 {
        return QualityProfileId::Balanced;
    }
    QualityProfileId::Eco
}

/// L4/L9 Effect Budget Gate: Deterministically admits effects up to the profile's GPU cost cap.
pub fn enforce_effect_budget(
    profile: QualityProfileId,
    power_saver: bool,
    effects: &[EffectAllocationRequest],
) -> EffectBudgetResult {
    let spec = get_quality_profile_spec(profile);
    let cap = if power_saver {
        ((spec.max_effect_budget as f32) * 0.65).round() as u32
    } else {
        spec.max_effect_budget
    };

    let mut used = 0u32;
    let mut active = Vec::new();
    let mut throttled = Vec::new();

    for fx in effects {
        if !fx.enabled {
            continue;
        }
        if used + fx.gpu_cost <= cap {
            used += fx.gpu_cost;
            active.push(fx.effect_id.clone());
        } else {
            throttled.push(fx.effect_id.clone());
        }
    }

    EffectBudgetResult {
        profile,
        budget_cap: cap,
        used_budget: used,
        active_effect_ids: active,
        throttled_effect_ids: throttled,
    }
}

/// Validates physical index of refraction (Air 1.00 .. Diamond 2.42) and optical parameters.
pub fn validate_optical_ior(ior: f32) -> Result<f32, String> {
    if !ior.is_finite() || ior < 1.0 || ior > 2.5 {
        return Err(format!("IOR {ior} fiziksel aralığın (1.00–2.50) dışında."));
    }
    Ok(ior)
}

/* ============================================================================
   NOVA VISUAL ENGINE 2.0 — MODULAR RUST ARCHITECTURE (Section 6, 7.1, 8, 11)
   graphics/render_graph · materials · optics · composition/scopes · appearance/color
   ============================================================================ */

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FlagshipGlassFamily {
    ObsidianGlass,
    OpticalCrystal,
    SatinDiffusion,
    PrismaticGlass,
    FluidGlass,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum BlurAlgorithm {
    DualKawase,
    Gaussian,
    Kawase,
    Mipmap,
    Directional,
    Radial,
    Bokeh,
    DepthAware,
    Anisotropic,
    Selective,
    Adaptive,
    MultiScale,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ColorSpaceStandard {
    Srgb,
    DisplayP3, // Distinct from DCI-P3 (D65 white point, sRGB transfer)
    Rec2020,
    LinearRgb,
    ScRgb,
    Hdr10Pq,
    Hlg,
    AcesToneMapping,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum VisualScopeLevel {
    Global = 1,
    Workspace = 2,
    Application = 3,
    Window = 4,
    Component = 5,
    State = 6,
    Device = 7,
    Display = 8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NovaObsidianProfile {
    pub name: String,
    pub family: FlagshipGlassFamily,
    pub quality: QualityProfileId,
    pub blur: BlurAlgorithm,
    pub color_space: ColorSpaceStandard,
    pub ior: f32,
    pub shared_render_passes: bool,
    pub dirty_region_updates: bool,
}

pub fn nova_obsidian_default_profile() -> NovaObsidianProfile {
    NovaObsidianProfile {
        name: "Nova Obsidian".into(),
        family: FlagshipGlassFamily::ObsidianGlass,
        quality: QualityProfileId::Balanced,
        blur: BlurAlgorithm::DualKawase,
        color_space: ColorSpaceStandard::DisplayP3,
        ior: 1.48,
        shared_render_passes: true,
        dirty_region_updates: true,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderGraphInput {
    pub blur_radius_px: u32,
    pub reflection_enabled: bool,
    pub refraction_enabled: bool,
    pub fresnel_enabled: bool,
    pub bloom_enabled: bool,
    pub dirty_region_updates: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderPassSummary {
    pub id: String,
    pub active: bool,
    pub cost_ms: f32,
}

/// Dynamic Dependency-Solved Render Graph (Section 6.3): automatically skips disabled passes.
pub fn schedule_dynamic_render_graph(input: &RenderGraphInput) -> Vec<RenderPassSummary> {
    let needs_depth_normal = input.refraction_enabled || input.reflection_enabled || input.fresnel_enabled;
    vec![
        RenderPassSummary { id: "scene-inputs".into(), active: true, cost_ms: if input.dirty_region_updates { 0.18 } else { 0.35 } },
        RenderPassSummary { id: "scene-capture".into(), active: true, cost_ms: 0.42 },
        RenderPassSummary { id: "bg-sampling".into(), active: true, cost_ms: 0.24 },
        RenderPassSummary { id: "blur-pass".into(), active: input.blur_radius_px > 0, cost_ms: 0.72 },
        RenderPassSummary { id: "depth-normal".into(), active: needs_depth_normal, cost_ms: 0.36 },
        RenderPassSummary { id: "refraction-pass".into(), active: input.refraction_enabled, cost_ms: 0.68 },
        RenderPassSummary { id: "reflection-pass".into(), active: input.reflection_enabled, cost_ms: 0.60 },
        RenderPassSummary { id: "fresnel-specular".into(), active: input.fresnel_enabled, cost_ms: 0.32 },
        RenderPassSummary { id: "material-comp".into(), active: true, cost_ms: 0.46 },
        RenderPassSummary { id: "bloom-grading".into(), active: input.bloom_enabled, cost_ms: 0.52 },
        RenderPassSummary { id: "final-compositor".into(), active: true, cost_ms: 0.28 },
        RenderPassSummary { id: "display-output".into(), active: true, cost_ms: 0.14 },
    ]
}

/// Resolves highest-priority material style across the 8-Scope Hierarchy (Global < ... < Display).
pub fn resolve_scoped_style(overrides: &[(VisualScopeLevel, &str)], fallback: &str) -> String {
    overrides
        .iter()
        .max_by_key(|(scope, _)| *scope)
        .map(|(_, style)| (*style).to_string())
        .unwrap_or_else(|| fallback.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nova_rust_quality_profile_and_budget_enforcement_work() {
        let ultra_hw = HardwareProbeInput {
            cpu_cores: 16,
            ram_gb: 32,
            has_webgpu: true,
            has_webgl2: true,
            on_battery_saver: false,
            thermal_throttled: false,
        };
        assert_eq!(recommend_quality_profile(&ultra_hw), QualityProfileId::Ultra);

        let battery_hw = HardwareProbeInput {
            on_battery_saver: true,
            ..ultra_hw
        };
        assert_eq!(recommend_quality_profile(&battery_hw), QualityProfileId::Eco);

        let effects = vec![
            EffectAllocationRequest { effect_id: "refraction".into(), gpu_cost: 10, enabled: true },
            EffectAllocationRequest { effect_id: "caustics".into(), gpu_cost: 12, enabled: true },
            EffectAllocationRequest { effect_id: "volumetric-lighting".into(), gpu_cost: 12, enabled: true },
        ];
        let eco_res = enforce_effect_budget(QualityProfileId::Eco, false, &effects);
        assert_eq!(eco_res.budget_cap, 24);
        assert_eq!(eco_res.active_effect_ids, vec!["refraction", "caustics"]);
        assert_eq!(eco_res.throttled_effect_ids, vec!["volumetric-lighting"]);

        assert!(validate_optical_ior(2.42).is_ok());
        assert!(validate_optical_ior(0.5).is_err());
    }

    #[test]
    fn nova_v2_obsidian_dynamic_render_graph_and_8_scopes_work() {
        let obsidian = nova_obsidian_default_profile();
        assert_eq!(obsidian.family, FlagshipGlassFamily::ObsidianGlass);
        assert_eq!(obsidian.quality, QualityProfileId::Balanced);
        assert_eq!(obsidian.blur, BlurAlgorithm::DualKawase);
        assert_eq!(obsidian.color_space, ColorSpaceStandard::DisplayP3);

        // Dynamic Render Graph must skip Reflection & Bloom passes when disabled
        let passes = schedule_dynamic_render_graph(&RenderGraphInput {
            blur_radius_px: 20,
            reflection_enabled: false,
            refraction_enabled: true,
            fresnel_enabled: true,
            bloom_enabled: false,
            dirty_region_updates: true,
        });
        assert_eq!(passes.len(), 12);
        assert!(!passes.iter().find(|p| p.id == "reflection-pass").unwrap().active);
        assert!(!passes.iter().find(|p| p.id == "bloom-grading").unwrap().active);
        assert!(passes.iter().find(|p| p.id == "refraction-pass").unwrap().active);

        // 8-Scope Cascade: Component override (glossy-glass on Dock) beats Global (smoked-glass)
        let resolved_dock = resolve_scoped_style(
            &[
                (VisualScopeLevel::Global, "smoked-glass"),
                (VisualScopeLevel::Component, "glossy-glass"),
            ],
            "smoked-glass",
        );
        assert_eq!(resolved_dock, "glossy-glass");
    }
}

