/**
 * ZAIKO × GLASSCN + GLASSCN-COMPONENTS — Dual Optical Refraction & Specular Illumination Engine
 * Integrates:
 *  1) `third_party/glasscn/src/lib/glass-optics.ts` (Snell's Law n=1.5 convex lens map)
 *  2) `third_party/glasscn/src/components/glass/glass-effects.tsx` (DOM runtime, ResizeObserver, pointer light tracking, depth blur)
 *  3) `third_party/glasscn-components/components/ui/glasscn/liquid-glass.tsx` (Convex Squircle bezel displacement map)
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { createLensMap, lensGeometry } from '../../../../third_party/glasscn/src/lib/glass-optics';
import type { OpticalRefractionMode } from './glasscn-theme-engine';

export { createLensMap, lensGeometry };

const SVG_NS = 'http://www.w3.org/2000/svg';
const SURFACES_SELECTOR =
  '[class*="glass-liquid"], [class*="glass-prominent"], [class*="glass-knob-lens"], [data-liquid-surface]';
const ACCESSIBILITY_PREFS = [
  '(prefers-reduced-transparency: reduce)',
  '(prefers-contrast: more)',
  '(forced-colors: active)'
];

type CachedFilter = { id: string; node: SVGFilterElement; uses: number };
type SurfaceBinding = { key: string; filter: CachedFilter };

/** Convex squircle curve from `third_party/glasscn-components/components/ui/glasscn/liquid-glass.tsx` */
function convexSquircle(x: number): number {
  return Math.pow(1 - Math.pow(1 - x, 4), 0.25);
}

/** Generates a convex-squircle bezel RG displacement map for `glasscn-components` liquid-refract mode */
export function createSquircleLensMap(input: { width: number; height: number; radius: number; bezel: number }) {
  const geom = lensGeometry(input);
  const { width, height, radius, bezel } = geom;
  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;
  const r = Math.min(radius, halfW, halfH);
  const bezelPx = Math.max(2, bezel);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const py = y + 0.5 - halfH;
      const qx = Math.abs(px) - (halfW - r);
      const qy = Math.abs(py) - (halfH - r);

      let signedDist: number;
      let dirX = 0;
      let dirY = 0;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy);
        signedDist = len - r;
        dirX = (Math.sign(px) * qx) / len;
        dirY = (Math.sign(py) * qy) / len;
      } else if (qx > qy) {
        signedDist = qx - r;
        dirX = Math.sign(px);
      } else {
        signedDist = qy - r;
        dirY = Math.sign(py);
      }

      const idx = (y * width + x) * 4;
      const inside = -signedDist;
      if (inside <= 0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      const t = Math.min(1, inside / bezelPx);
      let magnitude = 1 - convexSquircle(t);
      magnitude *= Math.min(1, inside / 1.25);
      data[idx] = Math.round(128 + dirX * magnitude * 127);
      data[idx + 1] = Math.round(128 + dirY * magnitude * 127);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  return { ...geom, data };
}

export function supportsSvgBackdropRefraction(): boolean {
  if (typeof navigator === 'undefined' || typeof CSS === 'undefined') return false;
  const ua = navigator.userAgent;
  const isChromium = /\b(?:Chrome|Chromium|HeadlessChrome|Edg)\/\d+/.test(ua) && !/Firefox/.test(ua);
  return isChromium && CSS.supports('backdrop-filter', 'url(#glass)');
}

/**
 * Mounts Glasscn's global optical refraction, dynamic depth blur, window activity,
 * and pointer-tracking specular illumination runtime once at the application root.
 */
export const GlassEffectsRuntime: React.FC<{
  enabled?: boolean;
  opticalMode?: OpticalRefractionMode;
}> = ({ enabled = true, opticalMode = 'snell' }) => {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;

    const doc = document;
    let frame = 0;
    let pointerFrame = 0;
    let latestPointer: PointerEvent | null = null;
    let seq = 0;

    const surfaces = new Map<HTMLElement, SurfaceBinding>();
    const candidates = new Set<HTMLElement>();
    const filters = new Map<string, CachedFilter>();
    const maps = new Map<string, string>();
    const depths = new Map<HTMLElement, string>();

    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('data-slot', 'glass-effects');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden';
    const defs = doc.createElementNS(SVG_NS, 'defs');
    svg.append(defs);
    doc.body.append(svg);

    const prefMedia = ACCESSIBILITY_PREFS.map((q) => window.matchMedia(q));
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canRefract = supportsSvgBackdropRefraction();

    const syncWindowActivity = () => {
      const active = doc.visibilityState !== 'hidden' && doc.hasFocus();
      doc.documentElement.setAttribute('data-glass-window-active', String(active));
    };

    const removeSurface = (el: HTMLElement) => {
      const binding = surfaces.get(el);
      if (!binding) return;
      surfaces.delete(el);
      el.style.removeProperty('--glass-optical-filter');
      el.removeAttribute('data-glass-refracting');
      binding.filter.uses -= 1;
      if (binding.filter.uses <= 0) {
        binding.filter.node.remove();
        filters.delete(binding.key);
      }
    };

    const clearDepth = (el: HTMLElement) => {
      if (!depths.has(el)) return;
      el.style.removeProperty('--glass-surface-depth');
      depths.delete(el);
    };

    const updateSurface = (el: HTMLElement) => {
      if (!el.isConnected) {
        removeSurface(el);
        clearDepth(el);
        candidates.delete(el);
        resizeObserver.unobserve(el);
        io?.unobserve(el);
        return;
      }

      const rect = el.getBoundingClientRect();
      if (
        rect.bottom < -120 ||
        rect.top > window.innerHeight + 120 ||
        rect.right < -120 ||
        rect.left > window.innerWidth + 120
      ) {
        removeSurface(el);
        clearDepth(el);
        return;
      }

      const style = getComputedStyle(el);
      const width = Math.round(el.offsetWidth);
      const height = Math.round(el.offsetHeight);
      const strength = parseFloat(style.getPropertyValue('--glass-refraction')) || 0;
      const clarity = parseFloat(style.getPropertyValue('--glass-clarity')) || 0.5;
      const filterStr = style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter') || '';
      const reducedTransparency =
        prefMedia.some((m) => m.matches) || doc.documentElement.hasAttribute('data-glass-reduce-transparency');

      // Adaptive surface depth blur & elevation (larger floating panels carry deeper liquid frost)
      const regular = el.classList.contains('glass-liquid') || el.hasAttribute('data-liquid-surface');
      const depth =
        regular && !reducedTransparency && parseFloat(style.getPropertyValue('--glass-liquid-blur')) > 0
          ? Math.min(1, Math.max(0, (Math.min(width, height) - 56) / 224))
          : 0;
      if (depth > 0) {
        const val = depth.toFixed(3);
        if (depths.get(el) !== val) {
          depths.set(el, val);
          el.style.setProperty('--glass-surface-depth', val);
        }
      } else {
        clearDepth(el);
      }

      const allowRefract =
        canRefract &&
        !reducedTransparency &&
        strength > 0 &&
        clarity < 0.96 &&
        !el.closest('[data-glass-optics="off"]') &&
        width > 20 &&
        height > 20 &&
        width * height <= 240_000 &&
        height <= 640 &&
        /blur\((?!0(?:px)?\))/.test(filterStr) &&
        !el.hidden;

      if (!allowRefract) {
        removeSurface(el);
        return;
      }

      const cornerStr = style.borderTopLeftRadius;
      const radius = cornerStr.includes('%')
        ? (Math.min(width, height) * parseFloat(cornerStr)) / 100
        : parseFloat(cornerStr) || 0;
      const bezel = parseFloat(style.getPropertyValue('--glass-bezel')) || 14;
      const mode = (el.getAttribute('data-optical-mode') as OpticalRefractionMode) || opticalMode;
      const key = `${mode}:${width}:${height}:${Math.round(radius)}:${bezel}:${strength}`;

      if (surfaces.get(el)?.key === key) return;
      removeSurface(el);

      let entry = filters.get(key);
      if (!entry) {
        const geomKey = `${mode}:${width}:${height}:${Math.round(radius)}:${bezel}`;
        let texture = maps.get(geomKey);
        if (!texture) {
          const map =
            mode === 'squircle'
              ? createSquircleLensMap({ width, height, radius, bezel })
              : createLensMap({ width, height, radius, bezel });
          const canvas = doc.createElement('canvas');
          canvas.width = map.width;
          canvas.height = map.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const img = ctx.createImageData(map.width, map.height);
          img.data.set(map.data);
          ctx.putImageData(img, 0, 0);
          texture = canvas.toDataURL();
          if (maps.size >= 64) {
            const oldest = maps.keys().next().value;
            if (oldest) maps.delete(oldest);
          }
          maps.set(geomKey, texture);
        }

        const id = `zaiko-glass-lens-${++seq}`;
        const node = doc.createElementNS(SVG_NS, 'filter');
        node.id = id;
        node.setAttribute('x', '0');
        node.setAttribute('y', '0');
        node.setAttribute('width', String(width));
        node.setAttribute('height', String(height));
        node.setAttribute('filterUnits', 'userSpaceOnUse');
        node.setAttribute('color-interpolation-filters', 'sRGB');

        const feImg = doc.createElementNS(SVG_NS, 'feImage');
        feImg.setAttribute('href', texture);
        feImg.setAttribute('width', String(width));
        feImg.setAttribute('height', String(height));
        feImg.setAttribute('preserveAspectRatio', 'none');
        feImg.setAttribute('result', 'lens');

        const feDisp = doc.createElementNS(SVG_NS, 'feDisplacementMap');
        feDisp.setAttribute('in', 'SourceGraphic');
        feDisp.setAttribute('in2', 'lens');
        feDisp.setAttribute('scale', String(strength * 1.8));
        feDisp.setAttribute('xChannelSelector', 'R');
        feDisp.setAttribute('yChannelSelector', 'G');

        node.append(feImg, feDisp);
        defs.append(node);
        entry = { id, node, uses: 0 };
        filters.set(key, entry);
      }

      entry.uses += 1;
      surfaces.set(el, { key, filter: entry });
      el.style.setProperty('--glass-optical-filter', `url("#${entry.id}")`);
      el.setAttribute('data-glass-refracting', mode);
    };

    const collect = (root: ParentNode) => {
      if (root instanceof HTMLElement && root.matches(SURFACES_SELECTOR)) {
        if (!candidates.has(root)) {
          candidates.add(root);
          resizeObserver.observe(root);
          io?.observe(root);
        }
      }
      root.querySelectorAll<HTMLElement>(SURFACES_SELECTOR).forEach((el) => {
        if (!candidates.has(el)) {
          candidates.add(el);
          resizeObserver.observe(el);
          io?.observe(el);
        }
      });
    };

    const refresh = () => {
      frame = 0;
      collect(doc);
      for (const el of candidates) updateSurface(el);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(refresh);
    };

    const resizeObserver = new ResizeObserver(schedule);
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(schedule, { rootMargin: '120px' });

    const stripRuntimeVars = (s: string) =>
      s.replace(/--glass-(?:press-[xy]|light-angle|optical-filter|surface-depth)\s*:[^;]*(?:;|$)/g, '').trim();

    const mutationObserver = new MutationObserver((records) => {
      const relevant = records.some((r) => {
        if (svg.contains(r.target)) return false;
        if (r.type === 'attributes' && r.attributeName === 'style' && r.target instanceof HTMLElement) {
          return stripRuntimeVars(r.oldValue || '') !== stripRuntimeVars(r.target.getAttribute('style') || '');
        }
        return true;
      });
      if (relevant) schedule();
    });

    const flushPointer = () => {
      pointerFrame = 0;
      const ev = latestPointer;
      latestPointer = null;
      if (!ev || !(ev.target instanceof Element)) return;
      const el = ev.target.closest<HTMLElement>(
        '[class*="glass-illuminate"], [class*="glass-prominent"], [data-liquid-surface], .zk-btn, .zk-kpi-card, .zk-nav-item, .zk-dock-item'
      );
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--glass-press-x', `${Math.round(ev.clientX - rect.left)}px`);
      el.style.setProperty('--glass-press-y', `${Math.round(ev.clientY - rect.top)}px`);
      if (!motionMedia.matches && ev.pointerType === 'mouse') {
        const angle = Math.round(
          (Math.atan2(ev.clientX - rect.left - rect.width / 2, rect.height / 2 - ev.clientY + rect.top) * 180) /
            Math.PI
        );
        el.style.setProperty('--glass-light-angle', `${angle}deg`);
      }
    };

    const onPointer = (ev: PointerEvent) => {
      latestPointer = ev;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(flushPointer);
    };

    syncWindowActivity();
    mutationObserver.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ['class', 'style', 'data-liquid-surface', 'data-glass-optics', 'data-glass-reduce-transparency']
    });
    prefMedia.forEach((m) => m.addEventListener('change', schedule));
    window.addEventListener('focus', syncWindowActivity);
    window.addEventListener('blur', syncWindowActivity);
    doc.addEventListener('visibilitychange', syncWindowActivity);
    doc.addEventListener('pointermove', onPointer, { passive: true });
    doc.addEventListener('pointerdown', onPointer, { passive: true });
    schedule();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (pointerFrame) cancelAnimationFrame(pointerFrame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      io?.disconnect();
      prefMedia.forEach((m) => m.removeEventListener('change', schedule));
      window.removeEventListener('focus', syncWindowActivity);
      window.removeEventListener('blur', syncWindowActivity);
      doc.removeEventListener('visibilitychange', syncWindowActivity);
      doc.removeEventListener('pointermove', onPointer);
      doc.removeEventListener('pointerdown', onPointer);
      for (const el of Array.from(surfaces.keys())) removeSurface(el);
      for (const el of Array.from(depths.keys())) clearDepth(el);
      svg.remove();
    };
  }, [enabled, opticalMode]);

  return null;
};

/** GPU-composited 3D micro-tilt + specular sheen pointer hook for Liquid Glass cards and lenses */
export function useFluidTilt(enabled = true, maxDeg = 4.5) {
  const ref = useRef<HTMLDivElement | null>(null);

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (!enabled || !ref.current) return;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const rect = ref.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      ref.current.style.setProperty('--tilt-rx', `${(-y * maxDeg * 2).toFixed(2)}deg`);
      ref.current.style.setProperty('--tilt-ry', `${(x * maxDeg * 2).toFixed(2)}deg`);
      ref.current.style.setProperty('--glass-press-x', `${Math.round(e.clientX - rect.left)}px`);
      ref.current.style.setProperty('--glass-press-y', `${Math.round(e.clientY - rect.top)}px`);
    },
    [enabled, maxDeg]
  );

  const onMouseLeave = useCallback(() => {
    if (!ref.current) return;
    ref.current.style.setProperty('--tilt-rx', '0deg');
    ref.current.style.setProperty('--tilt-ry', '0deg');
  }, []);

  return { ref, onMouseMove, onMouseLeave };
}
