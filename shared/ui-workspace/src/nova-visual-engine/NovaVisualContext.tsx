/**
 * NOVA VISUAL ENGINE — SHARED STATE STORE, INTERACTION RUNTIME & UNDO/REDO PROVIDER
 * Connects L0–L9 core engines into React, synchronizes live CSS/attributes to DOM,
 * dispatches interactive touch ripples & event bus messages, and manages versioned presets.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  NOVA_VISUAL_EFFECTS,
  type AnimationParameters,
  type DepthParameters,
  type EdgeParameters,
  type LightingParameters,
  type MaterialParameters,
  type SmartAdaptiveParameters
} from './catalogs';
import {
  NovaEventBus,
  NovaPluginRegistry,
  compileNovaVisualState,
  createConfigFromStyle,
  createDefaultNovaConfig,
  createNovaObsidianDefaultConfig,
  parseNovaPresetJson,
  probeNovaHardware,
  type CompiledNovaOutput,
  type NovaHardwareCapabilities,
  type NovaPluginManifest,
  type NovaQualityProfileId,
  type NovaV2ExtensionState,
  type NovaVersionedPreset,
  type NovaVisualConfig,
  type NovaXExtensionState
} from './core-engines';
import {
  NOVA_FLAGSHIP_GLASS_FAMILIES,
  compileProceduralMaterialNodes,
  type FlagshipMaterialFamily,
  type NovaEffectStackLayer,
  type ProceduralMaterialNode
} from './v2-architecture';
import {
  NOVA_X_EFFECT_COMBO_PRESETS,
  NOVA_X_MATERIAL_FAMILIES,
  NOVA_X_SIGNATURE_STYLES_10,
  type BlurOverrideLayer,
  type OverrideScopeKey
} from './x-architecture';
import './nova-visual-engine.css';

interface NovaVisualContextValue {
  config: NovaVisualConfig;
  compiled: CompiledNovaOutput;
  hardware: NovaHardwareCapabilities;
  eventBus: NovaEventBus;
  plugins: NovaPluginManifest[];
  togglePlugin: (id: string) => void;
  presetsLibrary: NovaVersionedPreset[];
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  selectStyle: (styleId: string) => void;
  applyFlagshipFamily: (familyId: FlagshipMaterialFamily['id']) => void;
  applyNovaObsidianDefault: () => void;
  patchV2: (updater: Partial<NovaV2ExtensionState> | ((prev: NovaV2ExtensionState) => NovaV2ExtensionState)) => void;
  patchX: (updater: Partial<NovaXExtensionState> | ((prev: NovaXExtensionState) => NovaXExtensionState)) => void;
  applyMaterialFamily48: (familyId: string) => void;
  applySignatureStyle10: (signatureId: string) => void;
  applyEffectComboPreset: (comboId: string) => void;
  updateBlurOverrideLayer: (scope: OverrideScopeKey, patch: Partial<BlurOverrideLayer>) => void;
  toggleSignatureTech: (sigId: string) => void;
  exportTypedSchemaV1Json: () => string;
  updateEffectStackLayer: (layerId: string, patch: Partial<NovaEffectStackLayer>) => void;
  reorderEffectStackLayer: (layerId: string, dir: -1 | 1) => void;
  addEffectStackLayer: (effectId: string) => void;
  removeEffectStackLayer: (layerId: string) => void;
  updateProceduralNode: (nodeId: string, patch: Partial<ProceduralMaterialNode>) => void;
  setQualityProfile: (profile: NovaQualityProfileId) => void;
  toggleEffect: (effectId: string) => void;
  setEffectIntensity: (effectId: string, intensity: number) => void;
  patchMaterial: (partial: Partial<MaterialParameters>) => void;
  patchEdge: (partial: Partial<EdgeParameters>) => void;
  patchLighting: (partial: Partial<LightingParameters>) => void;
  patchDepth: (partial: Partial<DepthParameters>) => void;
  patchAnimation: (partial: Partial<AnimationParameters>) => void;
  patchAdaptive: (partial: Partial<SmartAdaptiveParameters>) => void;
  setAmbientAnimation: (animId: string) => void;
  setRouteTransition: (animId: string) => void;
  setPerRouteStyle: (routeId: string, styleId: string | null) => void;
  saveCustomPreset: (name: string) => NovaVersionedPreset;
  applyPreset: (preset: NovaVersionedPreset) => void;
  exportPresetJson: () => string;
  importPresetJson: (rawJson: string) => { ok: boolean; errorTr?: string };
  resetToDefault: () => void;
}

const NovaVisualContext = createContext<NovaVisualContextValue | null>(null);

const BUILTIN_CURATED_PRESETS: NovaVersionedPreset[] = [
  {
    id: 'preset_nova_obsidian_default',
    name: 'Nova Obsidian (Premium Default)',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Nova Visual Engine 2.0',
    config: createNovaObsidianDefaultConfig()
  },
  {
    id: 'preset_nova_liquid',
    name: 'NovaOS Fluid Glass Flagship',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Nova Visual Core',
    config: createConfigFromStyle('liquid-glass', { qualityProfile: 'high' })
  },
  {
    id: 'preset_prism_diamond',
    name: 'Elmas Prizma Ultra (IOR 2.42)',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Nova Optical Lab',
    config: createConfigFromStyle('diamond', { qualityProfile: 'ultra' })
  },
  {
    id: 'preset_titanium_pro',
    name: 'Titanyum Endüstriyel İstasyon',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Zaiko Industrial',
    config: createConfigFromStyle('titanium', { qualityProfile: 'balanced' })
  },
  {
    id: 'preset_holo_aurora',
    name: 'Holografik Aurora Stüdyo',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Nova Atmosphere',
    config: createConfigFromStyle('holographic-glass', { qualityProfile: 'high', activeAmbientAnimation: 'spectral-shift' })
  },
  {
    id: 'preset_eco_matte',
    name: 'Eco Batarya Dostu Mat Cam',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Nova Adaptive Engine',
    config: createConfigFromStyle('matte-glass', { qualityProfile: 'eco' })
  }
];

export const NovaVisualProvider: React.FC<{
  activeRouteId?: string;
  accentHex?: string;
  children: React.ReactNode;
}> = ({ activeRouteId, accentHex = '#E14658', children }) => {
  const [config, setConfig] = useState<NovaVisualConfig>(() => createDefaultNovaConfig());
  const [past, setPast] = useState<NovaVisualConfig[]>([]);
  const [future, setFuture] = useState<NovaVisualConfig[]>([]);
  const [presetsLibrary, setPresetsLibrary] = useState<NovaVersionedPreset[]>(BUILTIN_CURATED_PRESETS);

  const eventBusRef = useRef<NovaEventBus | null>(null);
  if (!eventBusRef.current) eventBusRef.current = new NovaEventBus();
  const pluginRegRef = useRef<NovaPluginRegistry | null>(null);
  if (!pluginRegRef.current) pluginRegRef.current = new NovaPluginRegistry();
  const [plugins, setPlugins] = useState<NovaPluginManifest[]>(() => pluginRegRef.current!.list());

  const hardware = useMemo(() => probeNovaHardware(), []);
  const compiled = useMemo(
    () => compileNovaVisualState(config, activeRouteId, accentHex),
    [config, activeRouteId, accentHex]
  );

  // Commit state change with bounded Undo/Redo history stack (max 30 snapshots)
  const commitConfig = useCallback(
    (next: NovaVisualConfig, topic: Parameters<NovaEventBus['emit']>[0], sourceEngine: string, detail?: Record<string, unknown>) => {
      setConfig((prev) => {
        setPast((h) => [...h.slice(-29), prev]);
        setFuture([]);
        return next;
      });
      eventBusRef.current?.emit(topic, sourceEngine, detail);
    },
    []
  );

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setConfig((cur) => {
        setFuture((f) => [cur, ...f.slice(0, 29)]);
        return previous;
      });
      eventBusRef.current?.emit('history:undo', 'CustomizationEngine');
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setConfig((cur) => {
        setPast((p) => [...p.slice(-29), cur]);
        return next;
      });
      eventBusRef.current?.emit('history:redo', 'CustomizationEngine');
      return prevFuture.slice(1);
    });
  }, []);

  const selectStyle = useCallback(
    (styleId: string) => {
      const next = createConfigFromStyle(styleId, config);
      commitConfig(next, 'style:changed', 'MaterialEngine', { styleId });
    },
    [config, commitConfig]
  );

  const setQualityProfile = useCallback(
    (qualityProfile: NovaQualityProfileId) => {
      commitConfig({ ...config, qualityProfile }, 'quality:changed', 'PerformanceEngine', { qualityProfile });
    },
    [config, commitConfig]
  );

  const toggleEffect = useCallback(
    (effectId: string) => {
      const exists = config.effects.find((e) => e.effectId === effectId);
      const def = NOVA_VISUAL_EFFECTS.find((e) => e.id === effectId);
      const nextEffects = exists
        ? config.effects.map((e) => (e.effectId === effectId ? { ...e, enabled: !e.enabled } : e))
        : [
            ...config.effects,
            {
              effectId,
              enabled: true,
              intensity: def?.defaultIntensity ?? 65,
              layerTarget: (def?.category === 'optical' ? 'backdrop' : def?.category === 'light' ? 'overlay' : 'surface') as
                | 'surface'
                | 'edge'
                | 'backdrop'
                | 'overlay'
            }
          ];
      commitConfig({ ...config, effects: nextEffects }, 'effect:toggled', 'EffectsCore', { effectId });
    },
    [config, commitConfig]
  );

  const setEffectIntensity = useCallback(
    (effectId: string, intensity: number) => {
      const exists = config.effects.some((e) => e.effectId === effectId);
      const nextEffects = exists
        ? config.effects.map((e) => (e.effectId === effectId ? { ...e, intensity, enabled: true } : e))
        : [...config.effects, { effectId, enabled: true, intensity, layerTarget: 'surface' as const }];
      setConfig((prev) => ({ ...prev, effects: nextEffects }));
      eventBusRef.current?.emit('effect:intensity', 'EffectsCore', { effectId, intensity });
    },
    [config.effects]
  );

  const patchMaterial = useCallback((partial: Partial<MaterialParameters>) => {
    setConfig((prev) => ({ ...prev, material: { ...prev.material, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'MaterialEngine', partial as Record<string, unknown>);
  }, []);

  const patchEdge = useCallback((partial: Partial<EdgeParameters>) => {
    setConfig((prev) => ({ ...prev, edge: { ...prev.edge, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'MaterialEngine', partial as Record<string, unknown>);
  }, []);

  const patchLighting = useCallback((partial: Partial<LightingParameters>) => {
    setConfig((prev) => ({ ...prev, lighting: { ...prev.lighting, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'LightingEngine', partial as Record<string, unknown>);
  }, []);

  const patchDepth = useCallback((partial: Partial<DepthParameters>) => {
    setConfig((prev) => ({ ...prev, depth: { ...prev.depth, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'DepthEngine', partial as Record<string, unknown>);
  }, []);

  const patchAnimation = useCallback((partial: Partial<AnimationParameters>) => {
    setConfig((prev) => ({ ...prev, animation: { ...prev.animation, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'AnimationEngine', partial as Record<string, unknown>);
  }, []);

  const patchAdaptive = useCallback((partial: Partial<SmartAdaptiveParameters>) => {
    setConfig((prev) => ({ ...prev, adaptive: { ...prev.adaptive, ...partial } }));
    eventBusRef.current?.emit('params:updated', 'AdaptiveEngine', partial as Record<string, unknown>);
  }, []);

  const setAmbientAnimation = useCallback(
    (activeAmbientAnimation: string) => {
      commitConfig({ ...config, activeAmbientAnimation }, 'params:updated', 'AnimationEngine', { activeAmbientAnimation });
    },
    [config, commitConfig]
  );

  const setRouteTransition = useCallback(
    (activeRouteTransition: string) => {
      commitConfig({ ...config, activeRouteTransition }, 'params:updated', 'AnimationEngine', { activeRouteTransition });
    },
    [config, commitConfig]
  );

  const setPerRouteStyle = useCallback(
    (routeId: string, styleId: string | null) => {
      const nextMap = { ...config.perRouteStyles };
      if (!styleId) delete nextMap[routeId];
      else nextMap[routeId] = styleId;
      commitConfig({ ...config, perRouteStyles: nextMap }, 'style:changed', 'CompositionEngine', { routeId, styleId });
    },
    [config, commitConfig]
  );

  const saveCustomPreset = useCallback(
    (name: string): NovaVersionedPreset => {
      const preset: NovaVersionedPreset = {
        id: `preset_user_${Date.now()}`,
        name: name.trim() || `Özel Profil (${compiled.style.nameTr})`,
        version: '2.0.0',
        createdAtIso: new Date().toISOString(),
        author: 'Kullanıcı',
        config: { ...config, presetName: name.trim() || config.presetName }
      };
      setPresetsLibrary((prev) => [preset, ...prev]);
      eventBusRef.current?.emit('preset:imported', 'CustomizationEngine', { presetId: preset.id });
      return preset;
    },
    [config, compiled.style.nameTr]
  );

  const applyPreset = useCallback(
    (preset: NovaVersionedPreset) => {
      commitConfig(preset.config, 'style:changed', 'PresetEngine', { presetId: preset.id });
    },
    [commitConfig]
  );

  const exportPresetJson = useCallback(() => {
    return JSON.stringify(
      {
        schema: 'nova.visual.preset/v2',
        exportedAt: new Date().toISOString(),
        config
      },
      null,
      2
    );
  }, [config]);

  const importPresetJson = useCallback(
    (rawJson: string) => {
      const res = parseNovaPresetJson(rawJson);
      if (res.ok === false) return { ok: false, errorTr: res.errorTr };
      commitConfig(res.config, 'preset:imported', 'CustomizationEngine', { styleId: res.config.styleId });
      return { ok: true };
    },
    [commitConfig]
  );

  const resetToDefault = useCallback(() => {
    commitConfig(createDefaultNovaConfig(), 'style:changed', 'VisualCoreEngine', { reset: true });
  }, [commitConfig]);

  const togglePlugin = useCallback((id: string) => {
    pluginRegRef.current?.toggle(id);
    setPlugins(pluginRegRef.current!.list());
  }, []);

  // Apply compiled Nova CSS variables & root attributes live onto documentElement
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    Object.entries(compiled.cssVariables).forEach(([k, v]) => root.style.setProperty(k, v));
    Object.entries(compiled.rootAttributes).forEach(([k, v]) => root.setAttribute(k, v));
  }, [compiled]);

  // L6 Interaction Engine: Live Touch Ripple overlay when `touch-ripple` effect is active
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rippleActive = compiled.rootAttributes['data-nova-fx-ripple'] === 'true' && !config.animation.reducedMotion;
    if (!rippleActive) return;

    const onPointerDown = (ev: PointerEvent) => {
      const wave = document.createElement('span');
      wave.className = 'nova-ripple-wave';
      wave.style.left = `${ev.clientX}px`;
      wave.style.top = `${ev.clientY}px`;
      document.body.appendChild(wave);
      window.setTimeout(() => wave.remove(), 580);
    };
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [compiled.rootAttributes, config.animation.reducedMotion]);

  const patchV2 = useCallback(
    (updater: Partial<NovaV2ExtensionState> | ((prev: NovaV2ExtensionState) => NovaV2ExtensionState)) => {
      const nextV2 = typeof updater === 'function' ? updater(config.v2) : { ...config.v2, ...updater };
      commitConfig({ ...config, v2: nextV2 }, 'params:updated', 'NovaV2Runtime');
    },
    [commitConfig, config]
  );

  const applyFlagshipFamily = useCallback(
    (familyId: FlagshipMaterialFamily['id']) => {
      const fam = NOVA_FLAGSHIP_GLASS_FAMILIES.find((f) => f.id === familyId);
      if (!fam) return;
      const base = createConfigFromStyle(fam.mappedStyleId, config);
      const next: NovaVisualConfig = {
        ...base,
        presetName: fam.nameTr,
        material: { ...base.material, ...fam.materialPatch },
        v2: {
          ...config.v2,
          flagshipFamilyId: fam.id,
          blurAlgorithm: fam.recommendedBlur,
          reflection: { ...config.v2.reflection, technology: fam.recommendedReflection },
          effectStack: config.v2.effectStack.map((l, idx) =>
            idx === 0 ? { ...l, detail: fam.name } : idx === 1 ? { ...l, detail: `${fam.recommendedBlur} · ${fam.materialPatch.blurRadius ?? base.material.blurRadius} px` } : l
          )
        }
      };
      commitConfig(next, 'style:changed', 'MaterialStudio', { familyId });
    },
    [commitConfig, config]
  );

  const applyNovaObsidianDefault = useCallback(() => {
    commitConfig(createNovaObsidianDefaultConfig(), 'style:changed', 'AppearanceCenter', { profile: 'nova-obsidian' });
  }, [commitConfig]);

  const updateEffectStackLayer = useCallback(
    (layerId: string, patch: Partial<NovaEffectStackLayer>) => {
      const nextStack = config.v2.effectStack.map((l) => (l.id === layerId ? { ...l, ...patch } : l));
      commitConfig({ ...config, v2: { ...config.v2, effectStack: nextStack } }, 'effect:toggled', 'EffectStudio', { layerId });
    },
    [commitConfig, config]
  );

  const reorderEffectStackLayer = useCallback(
    (layerId: string, dir: -1 | 1) => {
      const list = [...config.v2.effectStack];
      const idx = list.findIndex((l) => l.id === layerId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= list.length) return;
      const [moved] = list.splice(idx, 1);
      list.splice(target, 0, moved);
      commitConfig({ ...config, v2: { ...config.v2, effectStack: list } }, 'params:updated', 'EffectStudio');
    },
    [commitConfig, config]
  );

  const addEffectStackLayer = useCallback(
    (effectId: string) => {
      const def = NOVA_VISUAL_EFFECTS.find((e) => e.id === effectId);
      if (!def) return;
      const catMap: Record<string, NovaEffectStackLayer['category']> = {
        optical: 'Optical',
        light: 'Light',
        surface: 'Surface',
        depth: 'Material',
        color: 'Lighting',
        interactive: 'Light'
      };
      const newLayer: NovaEffectStackLayer = {
        id: `layer_${Date.now().toString(36)}`,
        effectId: def.id,
        label: def.nameTr,
        detail: `${def.name} · ${def.defaultIntensity}%`,
        category: catMap[def.category] || 'Optical',
        enabled: true,
        intensity: def.defaultIntensity,
        blendMode: def.category === 'light' ? 'screen' : 'normal',
        opacity: 85,
        mask: 'full',
        animationBinding: 'none',
        qualityLevel: def.minQuality,
        gpuCost: def.gpuCost
      };
      commitConfig(
        { ...config, v2: { ...config.v2, effectStack: [...config.v2.effectStack, newLayer] } },
        'effect:toggled',
        'EffectStudio',
        { effectId }
      );
    },
    [commitConfig, config]
  );

  const removeEffectStackLayer = useCallback(
    (layerId: string) => {
      const nextStack = config.v2.effectStack.filter((l) => l.id !== layerId);
      commitConfig({ ...config, v2: { ...config.v2, effectStack: nextStack } }, 'effect:toggled', 'EffectStudio', { layerId });
    },
    [commitConfig, config]
  );

  const updateProceduralNode = useCallback(
    (nodeId: string, patch: Partial<ProceduralMaterialNode>) => {
      const nextNodes = config.v2.proceduralNodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n));
      const matPatch = compileProceduralMaterialNodes(nextNodes);
      commitConfig(
        {
          ...config,
          material: { ...config.material, ...matPatch },
          v2: { ...config.v2, proceduralNodes: nextNodes, flagshipFamilyId: 'custom' }
        },
        'params:updated',
        'ProceduralMaterialDesigner',
        { nodeId }
      );
    },
    [commitConfig, config]
  );

  const patchX = useCallback(
    (updater: Partial<NovaXExtensionState> | ((prev: NovaXExtensionState) => NovaXExtensionState)) => {
      const nextX = typeof updater === 'function' ? updater(config.x) : { ...config.x, ...updater };
      commitConfig({ ...config, x: nextX }, 'params:updated', 'NovaXRuntime');
    },
    [commitConfig, config]
  );

  const applyMaterialFamily48 = useCallback(
    (familyId: string) => {
      const fam = NOVA_X_MATERIAL_FAMILIES.find((m) => m.id === familyId);
      if (!fam) return;
      const base = createConfigFromStyle(fam.mappedStyleId, config);
      const next: NovaVisualConfig = {
        ...base,
        presetName: fam.nameTr,
        material: {
          ...base.material,
          tintHex: fam.baseColor,
          opacity: Math.round(fam.opacity * 100),
          transparency: Math.round((1 - fam.opacity) * 100),
          transmission: Math.round(fam.transmission * 100),
          thickness: Math.round(fam.thickness * 15),
          ior: fam.ior,
          dispersion: Math.min(100, Math.round((fam.dispersion / 0.068) * 100)),
          roughness: Math.round(fam.roughness * 100),
          metalness: Math.round(fam.metalness * 100)
        },
        x: { ...config.x, materialFamilyId: fam.id }
      };
      commitConfig(next, 'style:changed', 'MaterialCore', { familyId });
    },
    [commitConfig, config]
  );

  const applySignatureStyle10 = useCallback(
    (signatureId: string) => {
      const sig = NOVA_X_SIGNATURE_STYLES_10.find((s) => s.id === signatureId);
      if (!sig) return;
      const fam = NOVA_X_MATERIAL_FAMILIES.find((m) => m.id === sig.materialFamilyId) || NOVA_X_MATERIAL_FAMILIES[0];
      const base = createConfigFromStyle(fam.mappedStyleId, config);
      const next: NovaVisualConfig = {
        ...base,
        presetName: sig.name,
        material: {
          ...base.material,
          tintHex: fam.baseColor,
          opacity: Math.round(fam.opacity * 100),
          transparency: Math.round((1 - fam.opacity) * 100),
          transmission: Math.round(fam.transmission * 100),
          thickness: Math.round(fam.thickness * 15),
          ior: fam.ior,
          dispersion: Math.min(100, Math.round((fam.dispersion / 0.068) * 100)),
          roughness: Math.round(fam.roughness * 100),
          metalness: Math.round(fam.metalness * 100)
        },
        x: {
          ...config.x,
          materialFamilyId: fam.id,
          characterBinding: { ...sig.characterBinding },
          brdfModel: sig.brdf,
          activeSignatureStyleId: sig.id
        }
      };
      commitConfig(next, 'style:changed', 'NovaXSignature', { signatureId });
    },
    [commitConfig, config]
  );

  const applyEffectComboPreset = useCallback(
    (comboId: string) => {
      const combo = NOVA_X_EFFECT_COMBO_PRESETS.find((c) => c.id === comboId);
      if (!combo) return;
      const fam = NOVA_X_MATERIAL_FAMILIES.find((m) => m.id === combo.materialFamilyId) || NOVA_X_MATERIAL_FAMILIES[0];
      const base = createConfigFromStyle(fam.mappedStyleId, config);
      commitConfig(
        {
          ...base,
          presetName: combo.name,
          material: {
            ...base.material,
            tintHex: fam.baseColor,
            ior: fam.ior,
            dispersion: Math.min(100, Math.round((fam.dispersion / 0.068) * 100)),
            roughness: Math.round(fam.roughness * 100)
          },
          x: {
            ...config.x,
            materialFamilyId: fam.id,
            brdfModel: combo.brdf,
            activeComboId: combo.id
          }
        },
        'effect:toggled',
        'OpticalEffectsLab',
        { comboId }
      );
    },
    [commitConfig, config]
  );

  const updateBlurOverrideLayer = useCallback(
    (scope: OverrideScopeKey, patch: Partial<BlurOverrideLayer>) => {
      const nextCascade = config.x.blurOverrideCascade.map((l) => (l.scope === scope ? { ...l, ...patch } : l));
      commitConfig({ ...config, x: { ...config.x, blurOverrideCascade: nextCascade } }, 'params:updated', 'ControlCenter', { scope });
    },
    [commitConfig, config]
  );

  const toggleSignatureTech = useCallback(
    (sigId: string) => {
      const exists = config.x.enabledSignatures.includes(sigId);
      const nextList = exists
        ? config.x.enabledSignatures.filter((id) => id !== sigId)
        : [...config.x.enabledSignatures, sigId];
      commitConfig({ ...config, x: { ...config.x, enabledSignatures: nextList } }, 'params:updated', 'NovaSignature');
    },
    [commitConfig, config]
  );

  const exportTypedSchemaV1Json = useCallback(() => {
    return JSON.stringify(compiled.typedSchemaV1, null, 2);
  }, [compiled.typedSchemaV1]);

  const value = useMemo<NovaVisualContextValue>(
    () => ({
      config,
      compiled,
      hardware,
      eventBus: eventBusRef.current!,
      plugins,
      togglePlugin,
      presetsLibrary,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      undo,
      redo,
      selectStyle,
      applyFlagshipFamily,
      applyNovaObsidianDefault,
      patchV2,
      patchX,
      applyMaterialFamily48,
      applySignatureStyle10,
      applyEffectComboPreset,
      updateBlurOverrideLayer,
      toggleSignatureTech,
      exportTypedSchemaV1Json,
      updateEffectStackLayer,
      reorderEffectStackLayer,
      addEffectStackLayer,
      removeEffectStackLayer,
      updateProceduralNode,
      setQualityProfile,
      toggleEffect,
      setEffectIntensity,
      patchMaterial,
      patchEdge,
      patchLighting,
      patchDepth,
      patchAnimation,
      patchAdaptive,
      setAmbientAnimation,
      setRouteTransition,
      setPerRouteStyle,
      saveCustomPreset,
      applyPreset,
      exportPresetJson,
      importPresetJson,
      resetToDefault
    }),
    [
      config,
      compiled,
      hardware,
      plugins,
      togglePlugin,
      presetsLibrary,
      past.length,
      future.length,
      undo,
      redo,
      selectStyle,
      applyFlagshipFamily,
      applyNovaObsidianDefault,
      patchV2,
      patchX,
      applyMaterialFamily48,
      applySignatureStyle10,
      applyEffectComboPreset,
      updateBlurOverrideLayer,
      toggleSignatureTech,
      exportTypedSchemaV1Json,
      updateEffectStackLayer,
      reorderEffectStackLayer,
      addEffectStackLayer,
      removeEffectStackLayer,
      updateProceduralNode,
      setQualityProfile,
      toggleEffect,
      setEffectIntensity,
      patchMaterial,
      patchEdge,
      patchLighting,
      patchDepth,
      patchAnimation,
      patchAdaptive,
      setAmbientAnimation,
      setRouteTransition,
      setPerRouteStyle,
      saveCustomPreset,
      applyPreset,
      exportPresetJson,
      importPresetJson,
      resetToDefault
    ]
  );

  return <NovaVisualContext.Provider value={value}>{children}</NovaVisualContext.Provider>;
};

export function useNovaVisualEngine(): NovaVisualContextValue {
  const ctx = useContext(NovaVisualContext);
  if (!ctx) {
    throw new Error('useNovaVisualEngine must be used inside <NovaVisualProvider>');
  }
  return ctx;
}
