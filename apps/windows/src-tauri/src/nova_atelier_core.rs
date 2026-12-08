//! NOVA VISUAL ATELIER X — NATIVE RUST CORE
//!
//! Enforces:
//!  - Collaborative Model: USER + AI + ENGINES = COLLABORATIVE VISUAL DESIGN
//!  - 4-Severity Constraint & Compatibility Engine (Invalid, Unsupported, Expensive, Undesirable)
//!  - Structured, Engine-Validated AI Changeset Proposals with Explicit Human Approval
//!  - Clean Optical Glass Mandate (Zero Grain / Zero Artificial Glow on Glass)
//!  - Strict Draft vs. Applied Desktop Isolation with Transactional Branch Promotion

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ConstraintSeverity {
    Invalid,
    Unsupported,
    Expensive,
    Undesirable,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AtelierConstraintIssue {
    pub code: String,
    pub severity: ConstraintSeverity,
    pub parameter_id: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterSpec {
    pub id: String,
    pub subsystem: String,
    pub min: f64,
    pub max: f64,
    pub default_value: f64,
    pub fine_step: f64,
    pub ultra_step: f64,
    pub safe_max: f64,
    pub requires_clean_glass_guard: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProposalChange {
    pub parameter_id: String,
    pub target_value: f64,
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiChangesetProposal {
    pub proposal_id: String,
    pub mode: String,
    pub summary: String,
    pub requires_user_approval: bool,
    pub changes: Vec<AiProposalChange>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AtelierBranchState {
    pub branch_id: String,
    pub label: String,
    pub values: BTreeMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AtelierDesktopSession {
    pub applied: BTreeMap<String, f64>,
    pub draft: BTreeMap<String, f64>,
    pub revision: u64,
}

pub fn builtin_atelier_specs() -> Vec<ParameterSpec> {
    vec![
        ParameterSpec {
            id: "glass.material.ior".into(),
            subsystem: "optical".into(),
            min: 1.0,
            max: 2.4,
            default_value: 1.52,
            fine_step: 0.005,
            ultra_step: 0.0001,
            safe_max: 1.85,
            requires_clean_glass_guard: false,
        },
        ParameterSpec {
            id: "glass.optical.blur_radius".into(),
            subsystem: "optical".into(),
            min: 0.0,
            max: 64.0,
            default_value: 18.0,
            fine_step: 0.5,
            ultra_step: 0.1,
            safe_max: 36.0,
            requires_clean_glass_guard: false,
        },
        ParameterSpec {
            id: "glass.optical.dispersion".into(),
            subsystem: "optical".into(),
            min: 0.0,
            max: 0.1,
            default_value: 0.015,
            fine_step: 0.002,
            ultra_step: 0.0005,
            safe_max: 0.045,
            requires_clean_glass_guard: false,
        },
        ParameterSpec {
            id: "glass.optical.roughness".into(),
            subsystem: "material".into(),
            min: 0.0,
            max: 1.0,
            default_value: 0.14,
            fine_step: 0.01,
            ultra_step: 0.001,
            safe_max: 0.75,
            requires_clean_glass_guard: false,
        },
        ParameterSpec {
            id: "glass.optical.glow_forbidden".into(),
            subsystem: "optical".into(),
            min: 0.0,
            max: 0.0,
            default_value: 0.0,
            fine_step: 0.0,
            ultra_step: 0.0,
            safe_max: 0.0,
            requires_clean_glass_guard: true,
        },
        ParameterSpec {
            id: "render.target_fps".into(),
            subsystem: "rendering".into(),
            min: 30.0,
            max: 240.0,
            default_value: 60.0,
            fine_step: 15.0,
            ultra_step: 1.0,
            safe_max: 144.0,
            requires_clean_glass_guard: false,
        },
    ]
}

/// Validates an AI changeset proposal against the 4-severity constraint engine.
/// Never auto-applies: proposals must explicitly require human approval.
pub fn validate_ai_proposal(
    proposal: &AiChangesetProposal,
    specs: &[ParameterSpec],
    gpu_supports_raytraced_dispersion: bool,
) -> Result<Vec<AtelierConstraintIssue>, String> {
    if !proposal.requires_user_approval {
        return Err(
            "AI proposals must keep requires_user_approval = true (Human-Controlled Design rule)."
                .into(),
        );
    }

    let mut issues = Vec::new();
    for ch in &proposal.changes {
        let Some(spec) = specs.iter().find(|s| s.id == ch.parameter_id) else {
            issues.push(AtelierConstraintIssue {
                code: "UNKNOWN_PARAM".into(),
                severity: ConstraintSeverity::Invalid,
                parameter_id: ch.parameter_id.clone(),
                message: format!("Unknown parameter '{}'.", ch.parameter_id),
            });
            continue;
        };

        if ch.target_value.is_nan() || ch.target_value < spec.min || ch.target_value > spec.max {
            issues.push(AtelierConstraintIssue {
                code: "OUT_OF_RANGE".into(),
                severity: ConstraintSeverity::Invalid,
                parameter_id: ch.parameter_id.clone(),
                message: format!(
                    "{} = {} is outside [{}, {}].",
                    ch.parameter_id, ch.target_value, spec.min, spec.max
                ),
            });
            continue;
        }

        if spec.requires_clean_glass_guard && ch.target_value > 0.0 {
            issues.push(AtelierConstraintIssue {
                code: "CLEAN_GLASS_VIOLATION".into(),
                severity: ConstraintSeverity::Invalid,
                parameter_id: ch.parameter_id.clone(),
                message: "Grain/Glow is strictly forbidden on Clean Optical Glass.".into(),
            });
        }

        if ch.parameter_id == "glass.optical.dispersion"
            && ch.target_value > 0.05
            && !gpu_supports_raytraced_dispersion
        {
            issues.push(AtelierConstraintIssue {
                code: "GPU_CAPABILITY_UNSUPPORTED".into(),
                severity: ConstraintSeverity::Unsupported,
                parameter_id: ch.parameter_id.clone(),
                message: "Extreme dispersion > 0.05 requires hardware spectral pass.".into(),
            });
        }

        if ch.target_value > spec.safe_max {
            issues.push(AtelierConstraintIssue {
                code: "HIGH_GPU_BUDGET".into(),
                severity: ConstraintSeverity::Expensive,
                parameter_id: ch.parameter_id.clone(),
                message: format!(
                    "{} exceeds recommended GPU budget ({}).",
                    ch.parameter_id, spec.safe_max
                ),
            });
        }

        if ch.parameter_id == "glass.optical.roughness" && ch.target_value > 0.65 {
            issues.push(AtelierConstraintIssue {
                code: "LEGIBILITY_RISK".into(),
                severity: ConstraintSeverity::Undesirable,
                parameter_id: ch.parameter_id.clone(),
                message: "Very high roughness reduces glass clarity and edge contrast.".into(),
            });
        }
    }

    Ok(issues)
}

/// Transactionally promotes a validated experiment branch to the active desktop.
/// If any `Invalid` or `Unsupported` issue is present, the applied desktop remains untouched.
pub fn promote_branch_transactional(
    session: &mut AtelierDesktopSession,
    branch: &AtelierBranchState,
    specs: &[ParameterSpec],
    user_approved: bool,
    gpu_supports_raytraced_dispersion: bool,
) -> Result<Vec<AtelierConstraintIssue>, String> {
    if !user_approved {
        return Err("Promotion blocked: explicit human approval is required.".into());
    }

    let synthetic_proposal = AiChangesetProposal {
        proposal_id: format!("promote-{}", branch.branch_id),
        mode: "promote".into(),
        summary: format!("Promote branch {}", branch.label),
        requires_user_approval: true,
        changes: branch
            .values
            .iter()
            .map(|(k, v)| AiProposalChange {
                parameter_id: k.clone(),
                target_value: *v,
                rationale: "Branch promotion".into(),
            })
            .collect(),
    };

    let issues = validate_ai_proposal(&synthetic_proposal, specs, gpu_supports_raytraced_dispersion)?;
    let has_blocking = issues.iter().any(|i| {
        matches!(
            i.severity,
            ConstraintSeverity::Invalid | ConstraintSeverity::Unsupported
        )
    });
    if has_blocking {
        return Err(
            "Transactional promotion aborted: blocking INVALID or UNSUPPORTED constraint detected."
                .into(),
        );
    }

    for (k, v) in &branch.values {
        session.applied.insert(k.clone(), *v);
        session.draft.insert(k.clone(), *v);
    }
    session.revision += 1;
    Ok(issues)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atelier_enforces_4_severities_human_approval_and_transactional_promotion() {
        let specs = builtin_atelier_specs();

        // 1. Reject AI proposal that attempts to bypass human approval
        let unauthorized = AiChangesetProposal {
            proposal_id: "ai-001".into(),
            mode: "build".into(),
            summary: "Auto apply".into(),
            requires_user_approval: false,
            changes: vec![],
        };
        assert!(validate_ai_proposal(&unauthorized, &specs, false).is_err());

        // 2. Verify all 4 constraint severities are detected accurately
        let diagnostic_proposal = AiChangesetProposal {
            proposal_id: "ai-002".into(),
            mode: "diagnose".into(),
            summary: "Test 4 severities".into(),
            requires_user_approval: true,
            changes: vec![
                AiProposalChange {
                    parameter_id: "glass.material.ior".into(),
                    target_value: 3.9, // INVALID (> 2.4)
                    rationale: "Out of range".into(),
                },
                AiProposalChange {
                    parameter_id: "glass.optical.dispersion".into(),
                    target_value: 0.08, // UNSUPPORTED (without spectral pass) & EXPENSIVE
                    rationale: "Extreme prism".into(),
                },
                AiProposalChange {
                    parameter_id: "glass.optical.roughness".into(),
                    target_value: 0.72, // UNDESIRABLE
                    rationale: "Heavy frost".into(),
                },
            ],
        };
        let issues = validate_ai_proposal(&diagnostic_proposal, &specs, false).unwrap();
        assert!(issues.iter().any(|i| i.severity == ConstraintSeverity::Invalid));
        assert!(issues.iter().any(|i| i.severity == ConstraintSeverity::Unsupported));
        assert!(issues.iter().any(|i| i.severity == ConstraintSeverity::Expensive));
        assert!(issues.iter().any(|i| i.severity == ConstraintSeverity::Undesirable));

        // 3. Draft vs Applied isolation + Transactional branch promotion
        let mut applied = BTreeMap::new();
        applied.insert("glass.material.ior".into(), 1.52);
        let mut session = AtelierDesktopSession {
            applied: applied.clone(),
            draft: applied,
            revision: 1,
        };

        let mut bad_values = BTreeMap::new();
        bad_values.insert("glass.material.ior".into(), 9.0);
        let bad_branch = AtelierBranchState {
            branch_id: "bad".into(),
            label: "Invalid Branch".into(),
            values: bad_values,
        };
        assert!(promote_branch_transactional(&mut session, &bad_branch, &specs, true, false).is_err());
        assert_eq!(session.applied.get("glass.material.ior"), Some(&1.52));
        assert_eq!(session.revision, 1);

        let mut good_values = BTreeMap::new();
        good_values.insert("glass.material.ior".into(), 1.5450);
        good_values.insert("glass.optical.blur_radius".into(), 22.0);
        let good_branch = AtelierBranchState {
            branch_id: "branch_crystal".into(),
            label: "Optical Crystal".into(),
            values: good_values,
        };
        // Blocked without human approval
        assert!(promote_branch_transactional(&mut session, &good_branch, &specs, false, false).is_err());
        assert_eq!(session.revision, 1);

        // Succeeds with human approval
        let warn_issues =
            promote_branch_transactional(&mut session, &good_branch, &specs, true, false).unwrap();
        assert!(warn_issues.is_empty());
        assert_eq!(session.applied.get("glass.material.ior"), Some(&1.5450));
        assert_eq!(session.revision, 2);
    }
}
