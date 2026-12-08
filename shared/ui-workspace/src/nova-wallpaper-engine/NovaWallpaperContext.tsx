/**
 * NOVA WALLPAPER ENGINE — LIGHTWEIGHT WALLPAPER RUNTIME PROVIDER
 *
 * Manages wallpaper lifecycle, active wallpaper per display, Direct Liquid Glass Backdrop API
 * (WallpaperBackdrop), persistence across restarts, security-validated file imports,
 * 2D scene editing, transitions, power management, and typed runtime events.
 *
 * Never loads editor-only Studio UI components (Section 2.1 & 7).
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILTIN_WALLPAPER_LIBRARY,
  DEFAULT_DISPLAY_MONITORS,
  DEFAULT_POWER_RULES,
  DEFAULT_WALLPAPER_EFFECTS,
  WALLPAPER_PERFORMANCE_PROFILES,
  countActiveWallpaperEffects,
  validateWallpaperFileImport,
  type DisplayAssignmentMode,
  type DisplayMonitorInfo,
  type PowerManagementRules,
  type ProceduralSceneParams,
  type SceneObject2D,
  type WallpaperBackdrop,
  type WallpaperDiagnosticsSnapshot,
  type WallpaperEffectsConfig,
  type WallpaperItem,
  type WallpaperPerformanceProfileId,
  type WallpaperPlaybackState,
  type WallpaperScalingMode,
  type WallpaperTransitionKind
} from './wallpaper-core';

export type WallpaperRuntimeEventTopic =
  | 'WallpaperImported'
  | 'WallpaperLoaded'
  | 'WallpaperActivated'
  | 'WallpaperChanged'
  | 'WallpaperFrameUpdated'
  | 'WallpaperPlaybackPaused'
  | 'WallpaperPlaybackResumed'
  | 'DisplayConnected'
  | 'DisplayDisconnected'
  | 'DisplayConfigurationChanged'
  | 'WallpaperResourceReleased';

export interface WallpaperRuntimeEvent {
  topic: WallpaperRuntimeEventTopic;
  timestampMs: number;
  detail: string;
}

const STORAGE_KEY = 'zaiko.nova.wallpaper.runtime.v1';

interface PersistedWallpaperState {
  activeWallpaperId: string;
  scalingMode: WallpaperScalingMode;
  assignmentMode: DisplayAssignmentMode;
  transitionKind: WallpaperTransitionKind;
  performanceProfile: WallpaperPerformanceProfileId;
  effects: WallpaperEffectsConfig;
  powerRules: PowerManagementRules;
}

interface NovaWallpaperContextValue {
  library: WallpaperItem[];
  activeWallpaper: WallpaperItem;
  previewWallpaper: WallpaperItem | null;
  setPreviewWallpaperId: (id: string | null) => void;
  backdrop: WallpaperBackdrop;
  displays: DisplayMonitorInfo[];
  assignmentMode: DisplayAssignmentMode;
  setAssignmentMode: (mode: DisplayAssignmentMode) => void;
  scalingMode: WallpaperScalingMode;
  setScalingMode: (mode: WallpaperScalingMode) => void;
  transitionKind: WallpaperTransitionKind;
  setTransitionKind: (kind: WallpaperTransitionKind) => void;
  performanceProfile: WallpaperPerformanceProfileId;
  setPerformanceProfile: (profile: WallpaperPerformanceProfileId) => void;
  effects: WallpaperEffectsConfig;
  patchEffects: (partial: Partial<WallpaperEffectsConfig>) => void;
  resetEffects: () => void;
  playback: WallpaperPlaybackState;
  togglePlayback: () => void;
  setPlaybackSpeed: (speed: number) => void;
  toggleMute: () => void;
  seekTimelinePct: (pct: number) => void;
  timelineProgressPct: number;
  powerRules: PowerManagementRules;
  patchPowerRules: (partial: Partial<PowerManagementRules>) => void;
  isPowerPaused: boolean;
  setSimulatedSystemLocked: (locked: boolean) => void;
  simulatedSystemLocked: boolean;
  // Core Lifecycle API (Section 4.1)
  activateWallpaper: (wallpaperId: string, displayId?: string) => void;
  assignToDisplay: (displayId: string, wallpaperId: string, scalingMode?: WallpaperScalingMode) => void;
  toggleDisplayConnected: (displayId: string) => void;
  importWallpaperFile: (file: File) => Promise<{ ok: boolean; wallpaper?: WallpaperItem; errorTr?: string }>;
  removeWallpaperFromLibrary: (wallpaperId: string) => void;
  toggleFavorite: (wallpaperId: string) => void;
  duplicateWallpaper: (wallpaperId: string) => void;
  // 2D Scene & Procedural Editing
  updateScene2DObject: (objectId: string, patch: Partial<SceneObject2D>) => void;
  addScene2DObject: (kind: SceneObject2D['kind']) => void;
  updateProceduralParams: (patch: Partial<ProceduralSceneParams>) => void;
  // Telemetry & Events
  diagnostics: WallpaperDiagnosticsSnapshot;
  recentEvents: WallpaperRuntimeEvent[];
  reportFrameMetrics: (fps: number, frameTimeMs: number, frameId: number) => void;
  subscribeToBackdropUpdates: (fn: (b: WallpaperBackdrop) => void) => () => void;
}

const NovaWallpaperContext = createContext<NovaWallpaperContextValue | null>(null);

function loadPersistedState(): Partial<PersistedWallpaperState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedWallpaperState>;
  } catch {
    return {};
  }
}

export const NovaWallpaperProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = useMemo(() => loadPersistedState(), []);

  const [library, setLibrary] = useState<WallpaperItem[]>(() => BUILTIN_WALLPAPER_LIBRARY);
  const [activeWallpaperId, setActiveWallpaperId] = useState<string>(
    () => saved.activeWallpaperId || 'wp_obsidian_topo'
  );
  const [previewWallpaperId, setPreviewWallpaperId] = useState<string | null>(null);
  const [displays, setDisplays] = useState<DisplayMonitorInfo[]>(() => DEFAULT_DISPLAY_MONITORS);
  const [assignmentMode, setAssignmentMode] = useState<DisplayAssignmentMode>(
    () => saved.assignmentMode || 'per-monitor'
  );
  const [scalingMode, setScalingMode] = useState<WallpaperScalingMode>(() => saved.scalingMode || 'cover');
  const [transitionKind, setTransitionKind] = useState<WallpaperTransitionKind>(
    () => saved.transitionKind || 'crossfade'
  );
  const [performanceProfile, setPerformanceProfile] = useState<WallpaperPerformanceProfileId>(
    () => saved.performanceProfile || 'balanced'
  );
  const [effects, setEffects] = useState<WallpaperEffectsConfig>(() => ({
    ...DEFAULT_WALLPAPER_EFFECTS,
    ...(saved.effects || {})
  }));
  const [powerRules, setPowerRules] = useState<PowerManagementRules>(() => ({
    ...DEFAULT_POWER_RULES,
    ...(saved.powerRules || {})
  }));
  const [playback, setPlayback] = useState<WallpaperPlaybackState>({
    playing: true,
    speed: 1.0,
    muted: true, // Audio disabled by default (Section 4.3)
    volume: 0,
    loop: true,
    currentTimeSec: 0
  });
  const [timelineProgressPct, setTimelineProgressPct] = useState<number>(35);
  const [simulatedSystemLocked, setSimulatedSystemLocked] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [generation, setGeneration] = useState(1);
  const [liveFrame, setLiveFrame] = useState({ fps: 60, frameTimeMs: 1.2, frameId: 1 });
  const [recentEvents, setRecentEvents] = useState<WallpaperRuntimeEvent[]>([
    {
      topic: 'WallpaperActivated',
      timestampMs: Date.now(),
      detail: 'Obsidian Topographic Flow Z=0 arka plan olarak başlatıldı'
    }
  ]);

  const backdropListenersRef = useRef(new Set<(b: WallpaperBackdrop) => void>());

  const emitEvent = useCallback((topic: WallpaperRuntimeEventTopic, detail: string) => {
    setRecentEvents((prev) => [{ topic, timestampMs: Date.now(), detail }, ...prev].slice(0, 24));
  }, []);

  // Visibility-aware power management (Section 11.5)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => {
      const hidden = document.hidden;
      setTabHidden(hidden);
      if (hidden && powerRules.pauseWhenHiddenTab) {
        emitEvent('WallpaperPlaybackPaused', 'Sekme arka plana alındı — güç tasarrufu duraklatması');
      } else if (!hidden) {
        emitEvent('WallpaperPlaybackResumed', 'Görünürlük geri geldi — oynatma devam ediyor');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [emitEvent, powerRules.pauseWhenHiddenTab]);

  // Persist user wallpaper configuration across restarts (Section 17.8)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: PersistedWallpaperState = {
        activeWallpaperId,
        scalingMode,
        assignmentMode,
        transitionKind,
        performanceProfile,
        effects,
        powerRules
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [activeWallpaperId, scalingMode, assignmentMode, transitionKind, performanceProfile, effects, powerRules]);

  const activeWallpaper = useMemo(
    () => library.find((w) => w.id === activeWallpaperId) || library[0] || BUILTIN_WALLPAPER_LIBRARY[0],
    [library, activeWallpaperId]
  );

  const previewWallpaper = useMemo(
    () => (previewWallpaperId ? library.find((w) => w.id === previewWallpaperId) || null : null),
    [library, previewWallpaperId]
  );

  const isPowerPaused =
    !playback.playing ||
    (simulatedSystemLocked && powerRules.pauseWhenSystemLocked) ||
    (tabHidden && powerRules.pauseWhenHiddenTab);

  // Direct Liquid Glass Backdrop Handle (Section 5.2)
  const backdrop = useMemo<WallpaperBackdrop>(
    () => ({
      wallpaperId: activeWallpaper.id,
      contentType: activeWallpaper.contentType,
      textureLabel: `nova_wallpaper_z0_gen${generation}`,
      dimensions: { width: activeWallpaper.width, height: activeWallpaper.height },
      format: 'rgba8unorm',
      colorSpace: activeWallpaper.colorSpace,
      frameId: liveFrame.frameId,
      timestampMs: Date.now(),
      generation,
      isAnimated: activeWallpaper.contentType !== 'static-image',
      isPaused: isPowerPaused
    }),
    [activeWallpaper, generation, isPowerPaused, liveFrame.frameId]
  );

  // Publish backdrop metadata attributes on :root for Direct Liquid Glass synchronization (no restart!)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-nova-wallpaper-id', backdrop.wallpaperId);
    root.setAttribute('data-nova-wallpaper-type', backdrop.contentType);
    root.setAttribute('data-nova-wallpaper-gen', String(backdrop.generation));
    root.setAttribute('data-nova-wallpaper-colorspace', backdrop.colorSpace);
    root.setAttribute('data-nova-wallpaper-paused', String(backdrop.isPaused));
    backdropListenersRef.current.forEach((fn) => fn(backdrop));
  }, [backdrop]);

  const subscribeToBackdropUpdates = useCallback((fn: (b: WallpaperBackdrop) => void) => {
    backdropListenersRef.current.add(fn);
    return () => {
      backdropListenersRef.current.delete(fn);
    };
  }, []);

  const activateWallpaper = useCallback(
    (wallpaperId: string, displayId?: string) => {
      const target = library.find((w) => w.id === wallpaperId);
      if (!target) return;
      setActiveWallpaperId(wallpaperId);
      setPreviewWallpaperId(null);
      setGeneration((g) => g + 1);
      setLibrary((prev) =>
        prev.map((w) => (w.id === wallpaperId ? { ...w, lastUsedAtIso: new Date().toISOString() } : w))
      );
      setDisplays((prev) =>
        prev.map((d) =>
          assignmentMode === 'all-monitors' || (displayId ? d.id === displayId : d.isPrimary)
            ? { ...d, assignedWallpaperId: wallpaperId }
            : d
        )
      );
      emitEvent(
        'WallpaperChanged',
        `${target.name} (${target.contentType}) Z=0 üzerine uygulandı · Geçiş: ${transitionKind} · Liquid Glass yeniden başlatılmadı`
      );
    },
    [assignmentMode, emitEvent, library, transitionKind]
  );

  const assignToDisplay = useCallback(
    (displayId: string, wallpaperId: string, nextScaling?: WallpaperScalingMode) => {
      setDisplays((prev) =>
        prev.map((d) =>
          d.id === displayId
            ? { ...d, assignedWallpaperId: wallpaperId, scalingMode: nextScaling || d.scalingMode }
            : d
        )
      );
      const disp = displays.find((d) => d.id === displayId);
      if (disp?.isPrimary) {
        setActiveWallpaperId(wallpaperId);
        if (nextScaling) setScalingMode(nextScaling);
        setGeneration((g) => g + 1);
      }
      emitEvent('DisplayConfigurationChanged', `${displayId} -> ${wallpaperId}`);
    },
    [displays, emitEvent]
  );

  const toggleDisplayConnected = useCallback(
    (displayId: string) => {
      setDisplays((prev) =>
        prev.map((d) => {
          if (d.id !== displayId || d.isPrimary) return d;
          const next = !d.connected;
          emitEvent(next ? 'DisplayConnected' : 'DisplayDisconnected', `${d.name} (${d.width}×${d.height})`);
          return { ...d, connected: next };
        })
      );
    },
    [emitEvent]
  );

  const importWallpaperFile = useCallback(
    async (file: File): Promise<{ ok: boolean; wallpaper?: WallpaperItem; errorTr?: string }> => {
      const check = validateWallpaperFileImport({
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size
      });
      if (!check.valid || !check.detectedType) {
        return { ok: false, errorTr: check.errorTr || 'Geçersiz duvar kağıdı dosyası.' };
      }

      const objectUrl = URL.createObjectURL(file);
      const newItem: WallpaperItem = {
        id: `wp_user_${Date.now().toString(36)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        description: `Kullanıcı tarafından içe aktarıldı (${check.extension?.toUpperCase()} · ${(file.size / 1024).toFixed(1)} KB)`,
        contentType: check.detectedType,
        sourceUri: objectUrl,
        sourceFormat: (check.extension || 'bin').toUpperCase(),
        width: 1920,
        height: 1080,
        fileSizeBytes: file.size,
        frameRate: check.detectedType === 'static-image' ? 0 : 60,
        colorSpace: 'srgb',
        alphaSupport: check.extension === 'png' || check.extension === 'webp' || check.extension === 'gif',
        tags: ['imported', check.detectedType],
        collection: 'İçe Aktarılanlar',
        favorite: false,
        isBuiltIn: false,
        thumbnailGradient: 'linear-gradient(135deg, #1e293b, #0f172a)',
        createdAtIso: new Date().toISOString()
      };

      setLibrary((prev) => [newItem, ...prev]);
      emitEvent('WallpaperImported', `${file.name} (${check.detectedType}) kütüphaneye eklendi`);
      return { ok: true, wallpaper: newItem };
    },
    [emitEvent]
  );

  const removeWallpaperFromLibrary = useCallback(
    (wallpaperId: string) => {
      const item = library.find((w) => w.id === wallpaperId);
      if (!item || item.isBuiltIn) return;
      if (item.sourceUri.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.sourceUri);
        } catch {
          // ignore
        }
      }
      setLibrary((prev) => prev.filter((w) => w.id !== wallpaperId));
      if (activeWallpaperId === wallpaperId) {
        setActiveWallpaperId(BUILTIN_WALLPAPER_LIBRARY[0].id);
        setGeneration((g) => g + 1);
      }
      emitEvent('WallpaperResourceReleased', `${item.name} kütüphaneden kaldırıldı (orijinal dosya korunur)`);
    },
    [activeWallpaperId, emitEvent, library]
  );

  const toggleFavorite = useCallback((wallpaperId: string) => {
    setLibrary((prev) => prev.map((w) => (w.id === wallpaperId ? { ...w, favorite: !w.favorite } : w)));
  }, []);

  const duplicateWallpaper = useCallback(
    (wallpaperId: string) => {
      const src = library.find((w) => w.id === wallpaperId);
      if (!src) return;
      const copy: WallpaperItem = {
        ...src,
        id: `wp_copy_${Date.now().toString(36)}`,
        name: `${src.name} (Kopya)`,
        isBuiltIn: false,
        createdAtIso: new Date().toISOString()
      };
      setLibrary((prev) => [copy, ...prev]);
      emitEvent('WallpaperLoaded', `${copy.name} çoğaltıldı`);
    },
    [emitEvent, library]
  );

  const updateScene2DObject = useCallback((objectId: string, patch: Partial<SceneObject2D>) => {
    setLibrary((prev) =>
      prev.map((w) => {
        if (w.id !== activeWallpaperId || !w.scene2D) return w;
        return {
          ...w,
          scene2D: {
            ...w.scene2D,
            objects: w.scene2D.objects.map((o) => (o.id === objectId ? { ...o, ...patch } : o))
          }
        };
      })
    );
  }, [activeWallpaperId]);

  const addScene2DObject = useCallback(
    (kind: SceneObject2D['kind']) => {
      setLibrary((prev) =>
        prev.map((w) => {
          if (w.id !== activeWallpaperId || !w.scene2D) return w;
          const idx = w.scene2D.objects.length + 1;
          const nextObj: SceneObject2D = {
            id: `obj_${Date.now().toString(36)}`,
            name: `${kind.toUpperCase()} #${idx}`,
            kind,
            layerId: 'layer_mid',
            visible: true,
            x: 20 + ((idx * 17) % 60),
            y: 22 + ((idx * 19) % 55),
            width: 24,
            height: 24,
            rotationDeg: 0,
            scale: 1,
            opacity: 0.62,
            blendMode: 'screen',
            colorA: idx % 2 === 0 ? '#38bdf8' : '#a855f7',
            colorB: '#0ea5e9',
            zOrder: idx,
            text: kind === 'text' ? 'NOVA' : undefined,
            animateMotion: 'drift'
          };
          return {
            ...w,
            scene2D: { ...w.scene2D, objects: [...w.scene2D.objects, nextObj] }
          };
        })
      );
    },
    [activeWallpaperId]
  );

  const updateProceduralParams = useCallback(
    (patch: Partial<ProceduralSceneParams>) => {
      setLibrary((prev) =>
        prev.map((w) => {
          if (w.id !== activeWallpaperId || !w.procedural) return w;
          return { ...w, procedural: { ...w.procedural, ...patch } };
        })
      );
    },
    [activeWallpaperId]
  );

  const patchEffects = useCallback((partial: Partial<WallpaperEffectsConfig>) => {
    setEffects((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetEffects = useCallback(() => {
    setEffects(DEFAULT_WALLPAPER_EFFECTS);
  }, []);

  const patchPowerRules = useCallback((partial: Partial<PowerManagementRules>) => {
    setPowerRules((prev) => ({ ...prev, ...partial }));
  }, []);

  const togglePlayback = useCallback(() => {
    setPlayback((prev) => {
      const next = !prev.playing;
      emitEvent(next ? 'WallpaperPlaybackResumed' : 'WallpaperPlaybackPaused', next ? 'Oynatma başlatıldı' : 'Duraklatıldı');
      return { ...prev, playing: next };
    });
  }, [emitEvent]);

  const setPlaybackSpeed = useCallback((speed: number) => {
    setPlayback((prev) => ({ ...prev, speed }));
  }, []);

  const toggleMute = useCallback(() => {
    setPlayback((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const seekTimelinePct = useCallback((pct: number) => {
    setTimelineProgressPct(Math.max(0, Math.min(100, pct)));
  }, []);

  const reportFrameMetrics = useCallback((fps: number, frameTimeMs: number, frameId: number) => {
    setLiveFrame({ fps, frameTimeMs, frameId });
  }, []);

  const diagnostics = useMemo<WallpaperDiagnosticsSnapshot>(() => {
    const perfSpec = WALLPAPER_PERFORMANCE_PROFILES[performanceProfile];
    const isStatic = activeWallpaper.contentType === 'static-image';
    const decoderStatus: WallpaperDiagnosticsSnapshot['decoderStatus'] = isPowerPaused
      ? 'PAUSED_POWER_SAVE'
      : isStatic
        ? 'IDLE_STATIC'
        : activeWallpaper.contentType === 'video'
          ? 'VIDEO_DECODING'
          : 'ACTIVE_GPU_CANVAS';

    return {
      activeWallpaperName: activeWallpaper.name,
      contentType: activeWallpaper.contentType,
      sourceResolution: `${activeWallpaper.width}×${activeWallpaper.height}`,
      outputResolution: `${Math.round(1440 * perfSpec.resolutionScale)}×${Math.round(900 * perfSpec.resolutionScale)}`,
      currentFps: isStatic || isPowerPaused ? 0 : Math.min(perfSpec.targetFpsCap, liveFrame.fps),
      frameTimeMs: isStatic || isPowerPaused ? 0 : liveFrame.frameTimeMs,
      decoderStatus,
      gpuMemoryMb: isStatic ? 14 : Math.round(28 * perfSpec.resolutionScale),
      cpuMemoryMb: isStatic ? 6 : 18,
      droppedFrames: 0,
      activeEffectsCount: countActiveWallpaperEffects(effects),
      backdropGeneration: generation,
      backdropFrameId: liveFrame.frameId,
      connectedDisplays: displays.filter((d) => d.connected).length
    };
  }, [activeWallpaper, displays, effects, generation, isPowerPaused, liveFrame, performanceProfile]);

  const value = useMemo<NovaWallpaperContextValue>(
    () => ({
      library,
      activeWallpaper,
      previewWallpaper,
      setPreviewWallpaperId,
      backdrop,
      displays,
      assignmentMode,
      setAssignmentMode,
      scalingMode,
      setScalingMode,
      transitionKind,
      setTransitionKind,
      performanceProfile,
      setPerformanceProfile,
      effects,
      patchEffects,
      resetEffects,
      playback,
      togglePlayback,
      setPlaybackSpeed,
      toggleMute,
      seekTimelinePct,
      timelineProgressPct,
      powerRules,
      patchPowerRules,
      isPowerPaused,
      setSimulatedSystemLocked,
      simulatedSystemLocked,
      activateWallpaper,
      assignToDisplay,
      toggleDisplayConnected,
      importWallpaperFile,
      removeWallpaperFromLibrary,
      toggleFavorite,
      duplicateWallpaper,
      updateScene2DObject,
      addScene2DObject,
      updateProceduralParams,
      diagnostics,
      recentEvents,
      reportFrameMetrics,
      subscribeToBackdropUpdates
    }),
    [
      library,
      activeWallpaper,
      previewWallpaper,
      backdrop,
      displays,
      assignmentMode,
      scalingMode,
      transitionKind,
      performanceProfile,
      effects,
      patchEffects,
      resetEffects,
      playback,
      togglePlayback,
      setPlaybackSpeed,
      toggleMute,
      seekTimelinePct,
      timelineProgressPct,
      powerRules,
      patchPowerRules,
      isPowerPaused,
      simulatedSystemLocked,
      activateWallpaper,
      assignToDisplay,
      toggleDisplayConnected,
      importWallpaperFile,
      removeWallpaperFromLibrary,
      toggleFavorite,
      duplicateWallpaper,
      updateScene2DObject,
      addScene2DObject,
      updateProceduralParams,
      diagnostics,
      recentEvents,
      reportFrameMetrics,
      subscribeToBackdropUpdates
    ]
  );

  return <NovaWallpaperContext.Provider value={value}>{children}</NovaWallpaperContext.Provider>;
};

export function useNovaWallpaperEngine(): NovaWallpaperContextValue {
  const ctx = useContext(NovaWallpaperContext);
  if (!ctx) {
    throw new Error('useNovaWallpaperEngine must be used inside <NovaWallpaperProvider>');
  }
  return ctx;
}
