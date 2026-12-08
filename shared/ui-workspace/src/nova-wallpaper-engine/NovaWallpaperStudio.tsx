/**
 * NOVA WALLPAPER STUDIO — SEPARATE LAZY-LOADED AUTHORING & MANAGEMENT WORKSPACE
 * (Section 2.4 & Section 7: Runtime remains lightweight and never loads Studio eagerly)
 *
 * Tabs:
 *  1. Library & Import        (Grid/List, Search, Filters, Favorites, Real File/Drag-Drop Import, Preview vs Apply)
 *  2. 2D Scene & Canvas Lab   (Layered 2D Scene Graph, Keyframe Timeline, Programmable Canvas & Procedural Controls)
 *  3. Effects & Transitions   (Wallpaper-only Color/Image/Motion/Atmospheric + 9 Transitions — independent of Liquid Glass)
 *  4. Multi-Display Manager   (3 Displays, 5 Assignment Modes, 7 Scaling Modes, Hot-Plug without Restart)
 *  5. Backdrop & Profiler     (Direct Z=0 -> Liquid Glass Backdrop API, 4 Performance Profiles, Power Rules, Diagnostics, Roadmap)
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  WALLPAPER_PERFORMANCE_PROFILES,
  WALLPAPER_ROADMAP_PHASES_12,
  type DisplayAssignmentMode,
  type WallpaperContentType,
  type WallpaperPerformanceProfileId,
  type WallpaperScalingMode,
  type WallpaperTransitionKind
} from './wallpaper-core';
import { useNovaWallpaperEngine } from './NovaWallpaperContext';

type StudioTabId = 'library' | 'scene' | 'effects' | 'displays' | 'profiler';

const TRANSITIONS: Array<{ id: WallpaperTransitionKind; labelTr: string }> = [
  { id: 'crossfade', labelTr: 'Crossfade' },
  { id: 'fade-black', labelTr: 'Fade through Black' },
  { id: 'fade-color', labelTr: 'Fade through Color' },
  { id: 'dissolve', labelTr: 'Dissolve' },
  { id: 'pixel-dissolve', labelTr: 'Pixel Dissolve' },
  { id: 'directional-wipe', labelTr: 'Directional Wipe' },
  { id: 'zoom', labelTr: 'Zoom Transition' },
  { id: 'blur', labelTr: 'Blur Transition' },
  { id: 'shader', labelTr: 'WGSL Shader Transition' }
];

const SCALING_MODES: Array<{ id: WallpaperScalingMode; labelTr: string }> = [
  { id: 'cover', labelTr: 'Cover (Doldur)' },
  { id: 'contain', labelTr: 'Contain (Sığdır)' },
  { id: 'stretch', labelTr: 'Stretch (Esnet)' },
  { id: 'center', labelTr: 'Center (Ortala)' },
  { id: 'tile', labelTr: 'Tile (Döşe)' },
  { id: 'custom', labelTr: 'Custom Position' },
  { id: 'span', labelTr: 'Span Across Displays' }
];

const ASSIGNMENT_MODES: Array<{ id: DisplayAssignmentMode; labelTr: string }> = [
  { id: 'all-monitors', labelTr: 'Tüm Ekranlarda Tek Duvar Kağıdı' },
  { id: 'per-monitor', labelTr: 'Her Ekran İçin Bağımsız' },
  { id: 'selected-monitors', labelTr: 'Seçili Ekranlara Uygula' },
  { id: 'panoramic-span', labelTr: 'Panoramik Çoklu Ekran Yayılımı' },
  { id: 'display-collection', labelTr: 'Ekrana Özel Koleksiyon' }
];

export const NovaWallpaperStudio: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const {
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
    simulatedSystemLocked,
    setSimulatedSystemLocked,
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
    recentEvents
  } = useNovaWallpaperEngine();

  const [activeTab, setActiveTab] = useState<StudioTabId>('library');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<WallpaperContentType | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => onNotify?.(msg);

  const filteredLibrary = useMemo(() => {
    const q = search.trim().toLowerCase();
    return library.filter((w) => {
      if (onlyFavorites && !w.favorite) return false;
      if (typeFilter !== 'all' && w.contentType !== typeFilter) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.collection.toLowerCase().includes(q) ||
        w.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [library, onlyFavorites, search, typeFilter]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportError(null);
    let importedCount = 0;
    for (const f of Array.from(files)) {
      const res = await importWallpaperFile(f);
      if (!res.ok) {
        setImportError(res.errorTr || 'İçe aktarma hatası');
      } else {
        importedCount++;
      }
    }
    if (importedCount > 0) {
      notify(`${importedCount} duvar kağıdı kütüphaneye eklendi`);
    }
  };

  return (
    <section className="zk-card nova-studio" aria-label="Nova Wallpaper Engine Studio">
      {/* ===== HEADER & DIRECT BACKDROP TELEMETRY ===== */}
      <div className="nova-studio-header">
        <div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="zk-badge info" style={{ fontSize: '0.7rem' }}>
              NOVA WALLPAPER ENGINE · Z = 0
            </span>
            <span className="zk-badge healthy" style={{ fontSize: '0.7rem' }}>
              DOĞRUDAN LIQUID GLASS ÖRNEKLEME (ARA KATMAN YOK)
            </span>
            <span className="zk-badge neutral" style={{ fontSize: '0.7rem' }}>
              Gen #{backdrop.generation} • {backdrop.colorSpace.toUpperCase()} • {diagnostics.decoderStatus}
            </span>
          </div>
          <h2 style={{ fontSize: '1.2rem', margin: '6px 0 2px' }}>
            Nova Wallpaper Studio — Doğrudan Wallpaper-to-Liquid-Glass Mimarisi
          </h2>
          <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--zk-text-secondary)' }}>
            Aktif Z=0 Arka Plan: <strong>{activeWallpaper.name}</strong> ({activeWallpaper.contentType}) •{' '}
            {diagnostics.currentFps} FPS • {diagnostics.gpuMemoryMb} MB VRAM • {diagnostics.connectedDisplays} Ekran
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            id="btn-wp-play-pause"
            type="button"
            className="zk-btn primary sm"
            onClick={togglePlayback}
          >
            {isPowerPaused ? '▶ Devam Et' : '⏸ Duraklat'}
          </button>
          <button
            id="btn-wp-import-trigger"
            type="button"
            className="zk-btn sm ghost"
            onClick={() => fileInputRef.current?.click()}
          >
            + Dosya İçe Aktar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.tiff,.tif,.webp,.avif,.bmp,.gif,.apng,.mp4,.webm,.mov"
            style={{ display: 'none' }}
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </div>
      </div>

      {/* ===== 5 STUDIO WORKSPACE TABS ===== */}
      <div className="nova-tab-bar" role="tablist" aria-label="Nova Wallpaper Studio Sekmeleri">
        {[
          { id: 'library', label: `1. Kütüphane & İçe Aktar (${library.length})` },
          { id: 'scene', label: `2. 2D Sahne • Canvas • Timeline` },
          { id: 'effects', label: `3. Efektler & Geçişler (${diagnostics.activeEffectsCount})` },
          { id: 'displays', label: `4. Çoklu Ekran (${diagnostics.connectedDisplays})` },
          { id: 'profiler', label: `5. Liquid Glass Backdrop & Profiler` }
        ].map((t) => (
          <button
            key={t.id}
            id={`wp-tab-${t.id}`}
            role="tab"
            aria-selected={activeTab === t.id}
            type="button"
            className={`nova-tab-btn ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id as StudioTabId)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ========================================================================
          TAB 1: WALLPAPER LIBRARY, IMPORT MANAGER & LIVE PREVIEW
          ======================================================================== */}
      {activeTab === 'library' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Drag-and-Drop Import Bar */}
          <div
            className="nova-panel-box"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e.dataTransfer.files);
            }}
            style={{ borderStyle: 'dashed', borderColor: 'rgba(56, 189, 248, 0.45)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <strong style={{ fontSize: '0.84rem' }}>Import Manager — Görsel, Video &amp; Animasyonlu Görsel Sürükle-Bırak</strong>
                <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                  Desteklenenler: JPG, PNG, TIFF, WebP, AVIF, BMP · GIF, APNG · MP4, WebM, MOV (Ses varsayılan kapalı · 250 MB güvenlik sınırı)
                </div>
              </div>
              <button type="button" className="zk-btn primary sm" onClick={() => fileInputRef.current?.click()}>
                Dosya Seç
              </button>
            </div>
            {importError && (
              <div style={{ marginTop: 8, color: '#f87171', fontSize: '0.76rem' }}>⚠ {importError}</div>
            )}
          </div>

          {/* Search & Filters */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="search"
                className="zk-input"
                style={{ width: 220 }}
                placeholder="Duvar kağıdı, etiket, koleksiyon ara..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="zk-select"
                style={{ width: 175 }}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as WallpaperContentType | 'all')}
                aria-label="İçerik türü filtresi"
              >
                <option value="all">Tüm İçerik Türleri</option>
                <option value="static-image">Statik Görsel</option>
                <option value="video">Video</option>
                <option value="animated-image">Animasyonlu Görsel</option>
                <option value="animated-2d">2D Sahne</option>
                <option value="canvas-scene">Canvas Sahnesi</option>
                <option value="procedural-scene">Prosedürel Sahne</option>
              </select>
              <button
                type="button"
                className={`zk-chip ${onlyFavorites ? 'active' : ''}`}
                onClick={() => setOnlyFavorites((f) => !f)}
              >
                ★ Favoriler
              </button>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <button type="button" className={`zk-chip ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')}>
                Izgara
              </button>
              <button type="button" className={`zk-chip ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
                Liste
              </button>
            </div>
          </div>

          {/* Preview Banner (Non-destructive preview before applying — Section 7.4) */}
          {previewWallpaper && (
            <div className="nova-panel-box" style={{ borderColor: 'rgba(56, 189, 248, 0.55)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <span className="zk-badge info" style={{ fontSize: '0.64rem' }}>CANLI ÖNİZLEME (MASAÜSTÜ HENÜZ DEĞİŞTİRİLMEDİ)</span>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: 4 }}>{previewWallpaper.name}</div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
                    {previewWallpaper.width}×{previewWallpaper.height} • {previewWallpaper.sourceFormat} • {previewWallpaper.colorSpace.toUpperCase()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="zk-btn primary sm"
                    onClick={() => {
                      activateWallpaper(previewWallpaper.id);
                      notify(`Z=0 duvar kağıdı uygulandı: ${previewWallpaper.name}`);
                    }}
                  >
                    Masaüstüne Uygula (Z=0)
                  </button>
                  <button type="button" className="zk-btn ghost sm" onClick={() => setPreviewWallpaperId(null)}>
                    Önizlemeyi Kapat
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Wallpaper Grid / List */}
          <div className={viewMode === 'grid' ? 'nova-flagship-grid' : ''} style={viewMode === 'list' ? { display: 'flex', flexDirection: 'column', gap: 6 } : undefined}>
            {filteredLibrary.map((wp) => {
              const isActive = activeWallpaper.id === wp.id;
              return (
                <div
                  key={wp.id}
                  className={`nova-flagship-card ${isActive ? 'active' : ''}`}
                  style={{ cursor: 'default', display: 'flex', flexDirection: 'column', gap: 6 }}
                >
                  <div
                    style={{
                      height: viewMode === 'grid' ? 76 : 36,
                      borderRadius: 10,
                      background: wp.thumbnailGradient,
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: 6
                    }}
                  >
                    <span className="nova-mini-pill" style={{ background: 'rgba(0,0,0,0.58)', color: '#f8fafc' }}>
                      {wp.contentType} • {wp.width}×{wp.height}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: '0.82rem' }}>{wp.name}</strong>
                    <button
                      type="button"
                      className="zk-btn ghost sm"
                      style={{ padding: '1px 6px' }}
                      aria-label="Favori"
                      onClick={() => toggleFavorite(wp.id)}
                    >
                      {wp.favorite ? '★' : '☆'}
                    </button>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)' }}>{wp.description}</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 'auto' }}>
                    <button
                      id={`btn-apply-wp-${wp.id}`}
                      type="button"
                      className={`zk-btn sm ${isActive ? 'primary' : 'ghost'}`}
                      onClick={() => {
                        activateWallpaper(wp.id);
                        notify(`Duvar kağıdı aktif (Gen #${backdrop.generation + 1}): ${wp.name}`);
                      }}
                    >
                      {isActive ? '✓ Aktif (Z=0)' : 'Uygula'}
                    </button>
                    <button
                      type="button"
                      className="zk-btn ghost sm"
                      onClick={() => setPreviewWallpaperId(wp.id)}
                    >
                      Önizle
                    </button>
                    <button
                      type="button"
                      className="zk-btn ghost sm"
                      onClick={() => {
                        duplicateWallpaper(wp.id);
                        notify('Duvar kağıdı çoğaltıldı');
                      }}
                    >
                      Çoğalt
                    </button>
                    {!wp.isBuiltIn && (
                      <button
                        type="button"
                        className="zk-btn ghost sm"
                        onClick={() => removeWallpaperFromLibrary(wp.id)}
                      >
                        Kaldır
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 2: 2D SCENE EDITOR, KEYFRAME TIMELINE & PROGRAMMABLE CANVAS / PROCEDURAL
          ======================================================================== */}
      {activeTab === 'scene' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Playback & Timeline Controls */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>Oynatma, Zaman Çizelgesi &amp; Hız Kontrolü (Yenileme Hızından Bağımsız)</h3>
                <span style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                  Video sesi varsayılan olarak kapalıdır · Statik duvar kağıtları idle %0 GPU tüketir
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="zk-btn primary sm" onClick={togglePlayback}>
                  {isPowerPaused ? '▶ Oynat' : '⏸ Duraklat'}
                </button>
                <button type="button" className="zk-btn ghost sm" onClick={toggleMute}>
                  {playback.muted ? '🔇 Sessiz (Varsayılan)' : '🔊 Ses Açık'}
                </button>
                <select
                  className="zk-select"
                  style={{ width: 96 }}
                  value={playback.speed}
                  onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                  aria-label="Oynatma hızı"
                >
                  <option value={0.25}>0.25×</option>
                  <option value={0.5}>0.50×</option>
                  <option value={1.0}>1.00×</option>
                  <option value={1.5}>1.50×</option>
                  <option value={2.0}>2.00×</option>
                </select>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(timelineProgressPct)}
              onChange={(e) => seekTimelinePct(Number(e.target.value))}
              aria-label="Sahne zaman çizelgesi"
              style={{ width: '100%' }}
            />
          </div>

          {/* 2D Scene Graph Editor */}
          {activeWallpaper.scene2D ? (
            <div className="nova-panel-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>
                  4.5 2D Scene Graph — {activeWallpaper.scene2D.name} ({activeWallpaper.scene2D.objects.length} Nesne)
                </h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="zk-btn sm ghost" onClick={() => addScene2DObject('circle')}>+ Daire</button>
                  <button type="button" className="zk-btn sm ghost" onClick={() => addScene2DObject('rect')}>+ Dikdörtgen</button>
                  <button type="button" className="zk-btn sm ghost" onClick={() => addScene2DObject('text')}>+ Metin</button>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {activeWallpaper.scene2D.objects.map((obj) => (
                  <div key={obj.id} className="nova-stack-row" style={{ flexWrap: 'wrap' }}>
                    <input
                      type="checkbox"
                      checked={obj.visible}
                      onChange={(e) => updateScene2DObject(obj.id, { visible: e.target.checked })}
                    />
                    <strong style={{ minWidth: 120, fontSize: '0.79rem' }}>{obj.name}</strong>
                    <span className="nova-mini-pill">{obj.kind}</span>
                    <label style={{ fontSize: '0.72rem' }}>
                      X: <input type="range" min={0} max={100} value={obj.x} onChange={(e) => updateScene2DObject(obj.id, { x: Number(e.target.value) })} style={{ width: 80 }} />
                    </label>
                    <label style={{ fontSize: '0.72rem' }}>
                      Y: <input type="range" min={0} max={100} value={obj.y} onChange={(e) => updateScene2DObject(obj.id, { y: Number(e.target.value) })} style={{ width: 80 }} />
                    </label>
                    <label style={{ fontSize: '0.72rem' }}>
                      Opaklık: <input type="range" min={0.1} max={1} step={0.05} value={obj.opacity} onChange={(e) => updateScene2DObject(obj.id, { opacity: Number(e.target.value) })} style={{ width: 70 }} />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ) : activeWallpaper.procedural ? (
            <div className="nova-panel-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>
                  4.7 / 4.8 Programlanabilir Canvas &amp; Prosedürel Sahne Parametreleri ({activeWallpaper.procedural.preset})
                </h3>
                <button
                  type="button"
                  className="zk-btn sm ghost"
                  onClick={() => activateWallpaper('wp_2d_geometric_horizon')}
                >
                  Düzenlenebilir 2D Sahneye Geç →
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Seed (Tohum)</span><span className="nova-mono-val">{activeWallpaper.procedural.seed}</span></div>
                  <input type="range" min={1} max={500} value={activeWallpaper.procedural.seed} onChange={(e) => updateProceduralParams({ seed: Number(e.target.value) })} />
                </div>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Complexity</span><span className="nova-mono-val">{activeWallpaper.procedural.complexity}</span></div>
                  <input type="range" min={2} max={10} value={activeWallpaper.procedural.complexity} onChange={(e) => updateProceduralParams({ complexity: Number(e.target.value) })} />
                </div>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Density</span><span className="nova-mono-val">{activeWallpaper.procedural.density}%</span></div>
                  <input type="range" min={10} max={100} value={activeWallpaper.procedural.density} onChange={(e) => updateProceduralParams({ density: Number(e.target.value) })} />
                </div>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Speed</span><span className="nova-mono-val">{activeWallpaper.procedural.speed}×</span></div>
                  <input type="range" min={0} max={2.5} step={0.1} value={activeWallpaper.procedural.speed} onChange={(e) => updateProceduralParams({ speed: Number(e.target.value) })} />
                </div>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Scale</span><span className="nova-mono-val">{activeWallpaper.procedural.scale}×</span></div>
                  <input type="range" min={0.5} max={2.2} step={0.1} value={activeWallpaper.procedural.scale} onChange={(e) => updateProceduralParams({ scale: Number(e.target.value) })} />
                </div>
                <div className="nova-slider-row">
                  <div className="nova-slider-head"><span>Animation Intensity</span><span className="nova-mono-val">{activeWallpaper.procedural.animationIntensity}%</span></div>
                  <input type="range" min={0} max={100} value={activeWallpaper.procedural.animationIntensity} onChange={(e) => updateProceduralParams({ animationIntensity: Number(e.target.value) })} />
                </div>
              </div>
            </div>
          ) : (
            <div className="nova-panel-box">
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
                Aktif duvar kağıdı statik/medya modundadır. 2D Sahne veya Canvas editörünü kullanmak için bir 2D/Prosedürel sahne seçin:
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" className="zk-btn primary sm" onClick={() => activateWallpaper('wp_2d_geometric_horizon')}>
                  2D Sahne Yükle
                </button>
                <button type="button" className="zk-btn ghost sm" onClick={() => activateWallpaper('wp_canvas_kinetic_orbit')}>
                  Canvas Sahnesi Yükle
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          TAB 3: WALLPAPER-ONLY EFFECTS & 9 TRANSITIONS (INDEPENDENT OF LIQUID GLASS)
          ======================================================================== */}
      {activeTab === 'effects' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>6. Wallpaper Efekt Sistemi (Liquid Glass’tan Tamamen Bağımsız)</h3>
                <span style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                  Bu ayarlar yalnızca Z=0 duvar kağıdı içeriğine uygulanır; cam materyal sistemini değiştirmez ve ara katman oluşturmaz
                </span>
              </div>
              <button type="button" className="zk-btn ghost sm" onClick={resetEffects}>Efektleri Sıfırla</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {[
                { key: 'exposure', label: 'Exposure', min: -40, max: 40, unit: '' },
                { key: 'brightness', label: 'Brightness', min: 50, max: 150, unit: '%' },
                { key: 'contrast', label: 'Contrast', min: 50, max: 150, unit: '%' },
                { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                { key: 'hueDeg', label: 'Hue', min: -180, max: 180, unit: '°' },
                { key: 'temperature', label: 'Temperature', min: -50, max: 50, unit: '' },
                { key: 'vignette', label: 'Vignette (Opsiyonel)', min: 0, max: 80, unit: '%' },
                { key: 'parallaxStrength', label: 'Motion Parallax', min: 0, max: 100, unit: '%' }
              ].map((s) => (
                <div key={s.key} className="nova-slider-row">
                  <div className="nova-slider-head">
                    <span>{s.label}</span>
                    <span className="nova-mono-val">
                      {effects[s.key as keyof typeof effects]}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={Number(effects[s.key as keyof typeof effects])}
                    onChange={(e) => patchEffects({ [s.key]: Number(e.target.value) })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="nova-panel-box">
            <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>9. Duvar Kağıdı Geçişleri (9 Geçiş · Kalıcı Ara Katman Yok)</h3>
            <div className="zk-chip-row">
              {TRANSITIONS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  className={`zk-chip ${transitionKind === tr.id ? 'active' : ''}`}
                  onClick={() => {
                    setTransitionKind(tr.id);
                    notify(`Geçiş efekti: ${tr.labelTr}`);
                  }}
                >
                  {tr.labelTr}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 4: MULTI-DISPLAY MANAGER & HOT-PLUG
          ======================================================================== */}
      {activeTab === 'displays' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: '0.9rem' }}>8. Çoklu Ekran Atama &amp; Ölçekleme Yönetimi (Hot-Plug Destekli)</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select
                  className="zk-select"
                  style={{ width: 220 }}
                  value={assignmentMode}
                  onChange={(e) => setAssignmentMode(e.target.value as DisplayAssignmentMode)}
                  aria-label="Ekran atama modu"
                >
                  {ASSIGNMENT_MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.labelTr}</option>
                  ))}
                </select>
                <select
                  className="zk-select"
                  style={{ width: 185 }}
                  value={scalingMode}
                  onChange={(e) => setScalingMode(e.target.value as WallpaperScalingMode)}
                  aria-label="Ölçekleme modu"
                >
                  {SCALING_MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.labelTr}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="nova-flagship-grid">
              {displays.map((d) => (
                <div key={d.id} className="nova-panel-box" style={{ opacity: d.connected ? 1 : 0.55 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: '0.82rem' }}>{d.name}</strong>
                    <span className={`zk-badge ${d.connected ? 'healthy' : 'warning'}`} style={{ fontSize: '0.62rem' }}>
                      {d.connected ? 'BAĞLI' : 'AYRIK'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)', marginBottom: 8 }}>
                    {d.width}×{d.height} • {d.refreshHz}Hz • {d.dpiScale}× DPI • {d.orientation}
                  </div>
                  <select
                    className="zk-select"
                    value={d.assignedWallpaperId}
                    disabled={!d.connected}
                    onChange={(e) => assignToDisplay(d.id, e.target.value)}
                    style={{ marginBottom: 8 }}
                  >
                    {library.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                  {!d.isPrimary && (
                    <button
                      type="button"
                      className="zk-btn ghost sm"
                      onClick={() => toggleDisplayConnected(d.id)}
                    >
                      {d.connected ? 'Hot-Plug: Ekranı Ayır' : 'Hot-Plug: Ekranı Bağla'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 5: DIRECT LIQUID GLASS BACKDROP API, PERFORMANCE PROFILER & ROADMAP
          ======================================================================== */}
      {activeTab === 'profiler' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Direct Wallpaper-to-Liquid-Glass Architecture Telemetry */}
          <div className="nova-panel-box" style={{ borderColor: 'rgba(56, 189, 248, 0.45)' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>
              5. Doğrudan Wallpaper-to-Liquid-Glass Backdrop API (Tek Arka Plan · Çoklu Cam · Ara Katman Yok)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
              <div className="nova-subengine-chip"><strong>Shared Texture</strong><span className="nova-mono-val">{backdrop.textureLabel}</span></div>
              <div className="nova-subengine-chip"><strong>Generation</strong><span className="nova-mono-val">#{backdrop.generation} (Zero Glass Restart)</span></div>
              <div className="nova-subengine-chip"><strong>Color Space</strong><span className="nova-mono-val">{backdrop.colorSpace.toUpperCase()} · {backdrop.format}</span></div>
              <div className="nova-subengine-chip"><strong>Frame / FPS</strong><span className="nova-mono-val">#{diagnostics.backdropFrameId} · {diagnostics.currentFps} FPS ({diagnostics.frameTimeMs} ms)</span></div>
              <div className="nova-subengine-chip"><strong>Memory</strong><span className="nova-mono-val">{diagnostics.gpuMemoryMb} MB VRAM · {diagnostics.cpuMemoryMb} MB RAM</span></div>
              <div className="nova-subengine-chip"><strong>Decoder State</strong><span className="nova-mono-val">{diagnostics.decoderStatus}</span></div>
            </div>
          </div>

          {/* 11.3 Performance Profiles & 11.5 Power Management */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>11.3 Performans Profilleri</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {(Object.keys(WALLPAPER_PERFORMANCE_PROFILES) as WallpaperPerformanceProfileId[]).map((pid) => {
                  const p = WALLPAPER_PERFORMANCE_PROFILES[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      className={`nova-flagship-card ${performanceProfile === pid ? 'active' : ''}`}
                      onClick={() => {
                        setPerformanceProfile(pid);
                        notify(`Duvar kağıdı profili: ${p.nameTr}`);
                      }}
                    >
                      <strong style={{ fontSize: '0.78rem' }}>{p.nameTr}</strong>
                      <div style={{ fontSize: '0.68rem', color: 'var(--zk-text-secondary)', marginTop: 3 }}>
                        Max {p.targetFpsCap} FPS • {p.resolutionScale}× • {p.maxVramMb} MB
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>11.5 Güç Yönetimi &amp; Kilit Ekranı Duraklatma</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.75rem' }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" checked={powerRules.pauseWhenDisplayOff} onChange={(e) => patchPowerRules({ pauseWhenDisplayOff: e.target.checked })} />
                  Ekran kapandığında duraklat
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" checked={powerRules.pauseWhenSystemLocked} onChange={(e) => patchPowerRules({ pauseWhenSystemLocked: e.target.checked })} />
                  Sistem kilitlendiğinde duraklat
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" checked={powerRules.pauseWhenHiddenTab} onChange={(e) => patchPowerRules({ pauseWhenHiddenTab: e.target.checked })} />
                  Arka plan sekmesinde / gizliyken duraklat
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" checked={powerRules.pauseDuringFullscreenApp} onChange={(e) => patchPowerRules({ pauseDuringFullscreenApp: e.target.checked })} />
                  Tam ekran uygulamalarda duraklat
                </label>
                <button
                  id="btn-wp-simulate-lock"
                  type="button"
                  className={`zk-btn sm ${simulatedSystemLocked ? 'primary' : 'ghost'}`}
                  style={{ marginTop: 4 }}
                  onClick={() => setSimulatedSystemLocked(!simulatedSystemLocked)}
                >
                  {simulatedSystemLocked ? '🔒 Sistem Kilitli (Oynatma Duraklatıldı)' : '🔓 Kilit Ekranı Duraklatmasını Test Et'}
                </button>
              </div>
            </div>
          </div>

          {/* Runtime Events & 12-Phase Roadmap */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>15. Canlı Runtime Olay Günlüğü</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 190, overflow: 'auto', fontSize: '0.72rem' }}>
                {recentEvents.map((ev, i) => (
                  <div key={`${ev.timestampMs}_${i}`}>
                    <strong className="nova-mono-val">{ev.topic}</strong> —{' '}
                    <span style={{ color: 'var(--zk-text-secondary)' }}>{ev.detail}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>14. Geliştirme Yol Haritası (Faz 0–11)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem' }}>
                {WALLPAPER_ROADMAP_PHASES_12.map((ph) => (
                  <div key={ph.phase} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span>
                      <strong className="nova-mono-val">F{ph.phase}</strong> {ph.name} —{' '}
                      <span style={{ color: 'var(--zk-text-secondary)' }}>{ph.detailTr}</span>
                    </span>
                    <span className={`zk-badge ${ph.status === 'TAMAMLANDI' ? 'healthy' : 'info'}`} style={{ fontSize: '0.58rem' }}>
                      {ph.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
