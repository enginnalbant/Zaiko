/**
 * NOVA WALLPAPER ENGINE — Z = 0 DIRECT BACKDROP RENDERER
 *
 * Renders the active wallpaper (Static Image, Video, Animated Image, 2D Scene,
 * Animated 2D Scene, Canvas Scene, Procedural Scene) directly at Z = 0.
 *
 * CRITICAL ARCHITECTURE RULE (Section 1.1 & 5):
 *  - NO intermediate visual layer between this Z = 0 output and Liquid Glass components.
 *  - Static images render ONCE with ZERO continuous animation loop.
 *  - Video/Canvas/2D/Procedural scenes pause automatically on power/visibility pause.
 *  - Liquid Glass components sample this backdrop independently via CSS/WebGPU backdrop pipeline.
 */
import React, { useEffect, useRef } from 'react';
import {
  WALLPAPER_PERFORMANCE_PROFILES,
  buildWallpaperCssFilter,
  evaluateTrackAtProgress,
  type WallpaperScalingMode
} from './wallpaper-core';
import { useNovaWallpaperEngine } from './NovaWallpaperContext';

function scalingToObjectFit(mode: WallpaperScalingMode): React.CSSProperties['objectFit'] {
  switch (mode) {
    case 'contain':
      return 'contain';
    case 'stretch':
      return 'fill';
    case 'center':
      return 'none';
    default:
      return 'cover';
  }
}

export const WallpaperBackdropCanvas: React.FC = () => {
  const {
    activeWallpaper,
    scalingMode,
    effects,
    playback,
    performanceProfile,
    isPowerPaused,
    timelineProgressPct,
    reportFrameMetrics
  } = useNovaWallpaperEngine();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5 });

  // Subtle parallax pointer tracking only when parallaxStrength > 0
  useEffect(() => {
    if (effects.parallaxStrength <= 0 || typeof window === 'undefined') return;
    const onMove = (e: PointerEvent) => {
      pointerRef.current = {
        x: e.clientX / Math.max(1, window.innerWidth),
        y: e.clientY / Math.max(1, window.innerHeight)
      };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [effects.parallaxStrength]);

  // Synchronize HTML Video playback state (muted by default, pause on power/visibility)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || activeWallpaper.contentType !== 'video') return;
    vid.muted = playback.muted;
    vid.loop = playback.loop;
    vid.playbackRate = playback.speed;
    if (isPowerPaused) {
      vid.pause();
    } else {
      vid.play().catch(() => {});
    }
  }, [activeWallpaper.contentType, activeWallpaper.sourceUri, isPowerPaused, playback.loop, playback.muted, playback.speed]);

  // Real-time GPU-backed Canvas renderer for Procedural, Canvas, and 2D/Animated 2D Scenes
  useEffect(() => {
    const isCanvasType =
      activeWallpaper.contentType === 'procedural-scene' ||
      activeWallpaper.contentType === 'canvas-scene' ||
      activeWallpaper.contentType === '2d-scene' ||
      activeWallpaper.contentType === 'animated-2d';

    if (!isCanvasType) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const perfSpec = WALLPAPER_PERFORMANCE_PROFILES[performanceProfile];
    const minFrameMs = 1000 / Math.max(15, perfSpec.targetFpsCap);
    let raf = 0;
    let lastDraw = 0;
    let lastTelemetry = performance.now();
    let framesInWindow = 0;
    let frameCounter = 1;
    let simTimeSec = (timelineProgressPct / 100) * 12;

    const drawSceneFrame = (tSec: number) => {
      const scale = Math.min(1.25, perfSpec.resolutionScale);
      const w = Math.max(320, Math.round(window.innerWidth * scale * 0.75));
      const h = Math.max(200, Math.round(window.innerHeight * scale * 0.75));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const px = (pointerRef.current.x - 0.5) * (effects.parallaxStrength * 0.45);
      const py = (pointerRef.current.y - 0.5) * (effects.parallaxStrength * 0.45);

      // 1. 2D Scene / Animated 2D Scene Engine
      if (activeWallpaper.scene2D) {
        const sc = activeWallpaper.scene2D;
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, sc.backgroundHex);
        bg.addColorStop(1, sc.backgroundHex2);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const loopPct = ((tSec * 8.33) % 100 + 100) % 100;
        const ordered = [...sc.objects].filter((o) => o.visible).sort((a, b) => a.zOrder - b.zOrder);

        for (const obj of ordered) {
          const track = sc.tracks.find((tr) => tr.targetObjectId === obj.id);
          const anim = track ? evaluateTrackAtProgress(track, loopPct) : {};
          const ox = ((anim.x ?? obj.x) / 100) * w + px * (0.4 + obj.zOrder * 0.25);
          const oy = ((anim.y ?? obj.y) / 100) * h + py * (0.4 + obj.zOrder * 0.25);
          const ow = (obj.width / 100) * w * (anim.scale ?? obj.scale);
          const oh = (obj.height / 100) * h * (anim.scale ?? obj.scale);
          const rot = ((anim.rotationDeg ?? obj.rotationDeg) * Math.PI) / 180;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, anim.opacity ?? obj.opacity));
          ctx.globalCompositeOperation = obj.blendMode;
          ctx.translate(ox, oy);
          ctx.rotate(rot);

          const grad = ctx.createLinearGradient(-ow / 2, -oh / 2, ow / 2, oh / 2);
          grad.addColorStop(0, obj.colorA);
          grad.addColorStop(1, obj.colorB || obj.colorA);
          ctx.fillStyle = grad;

          if (obj.kind === 'circle') {
            ctx.beginPath();
            ctx.ellipse(0, 0, ow / 2, oh / 2, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (obj.kind === 'text') {
            ctx.font = `800 ${Math.round(Math.min(w, h) * 0.09)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(obj.text || obj.name, 0, 0);
          } else {
            ctx.beginPath();
            ctx.roundRect(-ow / 2, -oh / 2, ow, oh, 24);
            ctx.fill();
          }
          ctx.restore();
        }
        return;
      }

      // 2. Procedural & Programmable Canvas Scene Engine
      const proc = activeWallpaper.procedural;
      const [c0, c1, c2] = proc?.palette || ['#050814', '#38bdf8', '#6366f1'];
      const speed = (proc?.speed ?? 0.8) * playback.speed;
      const t = tSec * speed;

      const baseGrad = ctx.createLinearGradient(0, 0, w, h);
      baseGrad.addColorStop(0, c0);
      baseGrad.addColorStop(1, '#03050c');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      const ribbons = Math.max(3, Math.min(10, proc?.complexity ?? 6));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      if (proc?.preset === 'kinetic-orbit') {
        // Programmable Canvas Vector Orbits
        const count = Math.max(12, Math.round((proc.density || 60) * 0.6));
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + t * (0.25 + (i % 5) * 0.06);
          const radius = (0.14 + ((i * 19 + proc.seed) % 40) / 100) * Math.min(w, h) * (proc.scale || 1);
          const x = w * 0.5 + Math.cos(angle) * radius * 1.4 + px;
          const y = h * 0.5 + Math.sin(angle * 1.15) * radius * 0.85 + py;
          const r = 3 + (i % 4) * 2.2;
          ctx.fillStyle = i % 2 === 0 ? c1 : c2;
          ctx.globalAlpha = 0.28 + 0.35 * Math.sin(t + i);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Obsidian Topographic / Aurora Optical Flow
        for (let i = 0; i < ribbons; i++) {
          const ratio = i / Math.max(1, ribbons - 1);
          const cx = w * (0.18 + ratio * 0.68) + Math.sin(t * 0.45 + i * 1.3 + (proc?.seed || 1)) * w * 0.08 + px;
          const cy = h * (0.22 + ((i * 0.29) % 0.65)) + Math.cos(t * 0.38 + i) * h * 0.09 + py;
          const rad = Math.min(w, h) * (0.26 + ratio * 0.22) * (proc?.scale || 1);
          const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          rg.addColorStop(0, i % 2 === 0 ? c1 : c2);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.26 + ((proc?.animationIntensity ?? 70) / 360);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Topographic subtle horizon arcs
        ctx.strokeStyle = c1;
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 5; k++) {
          ctx.globalAlpha = 0.08 + k * 0.02;
          ctx.beginPath();
          for (let x = 0; x <= w; x += Math.max(32, Math.round(w / 24))) {
            const y =
              h * (0.35 + k * 0.12) +
              Math.sin(x * 0.004 + t * 0.6 + k * 1.1) * 34 * (proc?.scale || 1) +
              py * 0.6;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    // Always draw at least one immediate frame (even when paused/static)
    drawSceneFrame(simTimeSec);

    if (isPowerPaused) {
      return;
    }

    const tick = (now: number) => {
      if (now - lastDraw >= minFrameMs) {
        const dt = Math.min(0.1, (now - (lastDraw || now)) / 1000);
        lastDraw = now;
        const t0 = performance.now();
        simTimeSec += dt;
        drawSceneFrame(simTimeSec);
        const drawMs = Math.max(0.2, Number((performance.now() - t0).toFixed(2)));
        framesInWindow++;
        frameCounter++;
        if (now - lastTelemetry >= 1200) {
          const fps = Math.round((framesInWindow * 1000) / Math.max(1, now - lastTelemetry));
          reportFrameMetrics(fps, drawMs, frameCounter);
          framesInWindow = 0;
          lastTelemetry = now;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    activeWallpaper,
    effects.parallaxStrength,
    isPowerPaused,
    performanceProfile,
    playback.speed,
    reportFrameMetrics,
    timelineProgressPct
  ]);

  const cssFilter = buildWallpaperCssFilter(effects);
  const objectFit = scalingToObjectFit(scalingMode);

  const isStaticOrAnimatedImg =
    activeWallpaper.contentType === 'static-image' || activeWallpaper.contentType === 'animated-image';
  const isVideo = activeWallpaper.contentType === 'video';

  return (
    <div
      id="nova-wallpaper-z0"
      data-layer="wallpaper-z0"
      data-wallpaper-id={activeWallpaper.id}
      data-wallpaper-type={activeWallpaper.contentType}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        background: '#050814',
        filter: cssFilter,
        transition: 'filter 240ms ease'
      }}
    >
      {isStaticOrAnimatedImg && (
        <img
          src={activeWallpaper.sourceUri}
          alt=""
          style={{
            width: '100%',
            height: '100%',
            objectFit,
            display: 'block'
          }}
        />
      )}

      {isVideo && (
        <video
          ref={videoRef}
          src={activeWallpaper.sourceUri}
          muted={playback.muted}
          loop={playback.loop}
          playsInline
          autoPlay={!isPowerPaused}
          style={{
            width: '100%',
            height: '100%',
            objectFit,
            display: 'block'
          }}
        />
      )}

      {!isStaticOrAnimatedImg && !isVideo && (
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block'
          }}
        />
      )}

      {/* Optional Wallpaper-Only Vignette (Section 6.2 — OFF when 0) */}
      {effects.vignette > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `radial-gradient(circle at center, transparent 45%, rgba(0,0,0,${(effects.vignette / 100).toFixed(2)}) 100%)`
          }}
        />
      )}
    </div>
  );
};
