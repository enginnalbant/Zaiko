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
}
