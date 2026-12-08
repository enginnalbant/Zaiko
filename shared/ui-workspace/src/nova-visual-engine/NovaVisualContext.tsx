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
  parseNovaPresetJson,
  probeNovaHardware,
  type CompiledNovaOutput,
  type NovaHardwareCapabilities,
  type NovaPluginManifest,
  type NovaQualityProfileId,
  type NovaVersionedPreset,
  type NovaVisualConfig
} from './core-engines';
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
    id: 'preset_nova_liquid',
    name: 'NovaOS Liquid Flagship',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
    author: 'Nova Visual Core',
    config: createConfigFromStyle('liquid-glass', { qualityProfile: 'high' })
  },
  {
    id: 'preset_prism_diamond',
    name: 'Elmas Prizma Ultra (IOR 2.42)',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
    author: 'Nova Optical Lab',
    config: createConfigFromStyle('diamond', { qualityProfile: 'ultra' })
  },
  {
    id: 'preset_titanium_pro',
    name: 'Titanyum Endüstriyel İstasyon',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
    author: 'Zaiko Industrial',
    config: createConfigFromStyle('titanium', { qualityProfile: 'balanced' })
  },
  {
    id: 'preset_holo_aurora',
    name: 'Holografik Aurora Stüdyo',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
    author: 'Nova Atmosphere',
    config: createConfigFromStyle('holographic-glass', { qualityProfile: 'high', activeAmbientAnimation: 'spectral-shift' })
  },
  {
    id: 'preset_eco_matte',
    name: 'Eco Batarya Dostu Mat Cam',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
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
      if (!res.ok) return { ok: false, errorTr: res.errorTr };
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
