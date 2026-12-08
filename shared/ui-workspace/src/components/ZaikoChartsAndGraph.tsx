import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HighFpsPerformanceEngine } from '@zaiko/domain-core';

/**
 * Smoothly interpolates numeric changes on 60/90/120/240Hz displays while respecting Reduced Motion.
 */
export const ZaikoAnimatedNumber: React.FC<{
  value: number;
  formatter?: (n: number) => string;
  reducedMotion?: boolean;
}> = ({ value, formatter = (n) => Math.round(n).toLocaleString('tr-TR'), reducedMotion = false }) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reducedMotion || prevRef.current === value) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const start = prevRef.current;
    const delta = value - start;
    const duration = 320;
    const t0 = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(start + delta * eased);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, reducedMotion]);

  return <span className="zk-num">{formatter(display)}</span>;
};

/**
 * 1. Interactive Multi-Series Stock In/Out Area-Line Chart
 * Uses solid emerald stroke for Stock-In + dashed crimson stroke for Stock-Out (colorblind-safe!).
 */
export const ZaikoMultiSeriesTrendChart: React.FC<{
  points: Array<{ dayLabel: string; stockIn: number; stockOut: number }>;
  maxPoints?: number;
}> = ({ points, maxPoints = 90 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [rangeScale, setRangeScale] = useState<'7G' | '30G'>('7G');

  const activePoints = useMemo(() => {
    const expanded =
      rangeScale === '7G'
        ? points
        : Array.from({ length: 28 }, (_, i) => {
            const base = points[i % Math.max(1, points.length)] || { dayLabel: `G${i + 1}`, stockIn: 10, stockOut: 8 };
            return {
              dayLabel: `${i + 1} Ara`,
              stockIn: Math.max(2, Math.round(base.stockIn * (0.85 + ((i * 7) % 5) * 0.08))),
              stockOut: Math.max(1, Math.round(base.stockOut * (0.8 + ((i * 3) % 5) * 0.09)))
            };
          });
    return HighFpsPerformanceEngine.downsampleLttb(expanded, maxPoints, (p) => p.stockIn + p.stockOut);
  }, [points, rangeScale, maxPoints]);

  const width = 560;
  const height = 176;
  const padX = 24;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const maxVal = Math.max(1, ...activePoints.map((p) => Math.max(p.stockIn, p.stockOut)));
  const stepX = activePoints.length > 1 ? plotW / (activePoints.length - 1) : plotW;

  const buildPath = (key: 'stockIn' | 'stockOut') =>
    activePoints
      .map((p, i) => {
        const x = padX + i * stepX;
        const y = padY + plotH - (p[key] / maxVal) * plotH;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const inLine = buildPath('stockIn');
  const outLine = buildPath('stockOut');
  const inArea = `${inLine} L${(padX + (activePoints.length - 1) * stepX).toFixed(1)},${padY + plotH} L${padX},${padY + plotH} Z`;
  const hovered = hoverIdx !== null ? activePoints[hoverIdx] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: '0.79rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 14, height: 3, background: 'var(--zk-success)', borderRadius: 2 }} />
            Stok Girişi (Düz Çizgi)
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 14, height: 0, borderTop: '2.5px dashed var(--zk-brand)' }} />
            Stok Çıkışı (Kesikli Çizgi)
          </span>
        </div>
        <div className="zk-chip-row">
          <button type="button" className={`zk-chip ${rangeScale === '7G' ? 'active' : ''}`} onClick={() => setRangeScale('7G')}>
            Son 7 Gün
          </button>
          <button type="button" className={`zk-chip ${rangeScale === '30G' ? 'active' : ''}`} onClick={() => setRangeScale('30G')}>
            30 Günlük Eğilim
          </button>
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          role="img"
          aria-label="Stok giriş ve çıkış zaman serisi grafiği"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((g) => {
            const y = padY + plotH * g;
            return <line key={g} x1={padX} y1={y} x2={width - padX} y2={y} stroke="var(--zk-border)" strokeWidth="1" />;
          })}
          <path d={inArea} fill="var(--zk-success)" fillOpacity="0.11" />
          <path d={inLine} fill="none" stroke="var(--zk-success)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path
            d={outLine}
            fill="none"
            stroke="var(--zk-brand)"
            strokeWidth="2.3"
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {activePoints.map((pt, i) => {
            const x = padX + i * stepX;
            const yIn = padY + plotH - (pt.stockIn / maxVal) * plotH;
            const yOut = padY + plotH - (pt.stockOut / maxVal) * plotH;
            const isHov = hoverIdx === i;
            return (
              <g key={pt.dayLabel + i}>
                {isHov && <line x1={x} y1={padY} x2={x} y2={padY + plotH} stroke="var(--zk-text-muted)" strokeDasharray="3 3" />}
                <circle cx={x} cy={yIn} r={isHov ? 5 : 3.2} fill="var(--zk-success)" />
                <rect x={x - (isHov ? 4 : 2.6)} y={yOut - (isHov ? 4 : 2.6)} width={isHov ? 8 : 5.2} height={isHov ? 8 : 5.2} fill="var(--zk-brand)" />
                <rect
                  x={x - stepX / 2}
                  y={0}
                  width={Math.max(14, stepX)}
                  height={height}
                  fill="transparent"
                  style={{ cursor: 'crosshair' }}
                  onMouseEnter={() => setHoverIdx(i)}
                />
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div
            style={{
              position: 'absolute',
              top: 6,
              right: 8,
              background: 'var(--zk-surface-2)',
              border: '1px solid var(--zk-border-strong)',
              borderRadius: 8,
              padding: '6px 10px',
              fontSize: '0.77rem',
              pointerEvents: 'none'
            }}
          >
            <strong>{hovered.dayLabel}</strong> • Giriş: <span className="zk-num" style={{ color: 'var(--zk-success)' }}>+{hovered.stockIn}</span> • Çıkış:{' '}
            <span className="zk-num" style={{ color: 'var(--zk-brand)' }}>−{hovered.stockOut}</span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--zk-text-muted)' }}>
        {activePoints
          .filter((_, idx) => activePoints.length <= 8 || idx % Math.ceil(activePoints.length / 7) === 0)
          .map((pt) => (
            <span key={pt.dayLabel}>{pt.dayLabel}</span>
          ))}
      </div>
    </div>
  );
};

/**
 * 2. Interactive Stock Status Donut Infographic (click segment to filter workspace)
 */
export const ZaikoStatusDonutInfographic: React.FC<{
  healthy: number;
  low: number;
  critical: number;
  outOfStock: number;
  excess: number;
  onSelectStatus?: (status: string | null) => void;
}> = ({ healthy, low, critical, outOfStock, excess, onSelectStatus }) => {
  const segments = [
    { key: 'HEALTHY', label: 'Dengeli', count: healthy, color: 'var(--zk-success)' },
    { key: 'LOW', label: 'Düşük Stok', count: low, color: 'var(--zk-warning)' },
    { key: 'CRITICAL', label: 'Kritik', count: critical, color: 'var(--zk-critical)' },
    { key: 'OUT_OF_STOCK', label: 'Tükendi / Yolda', count: outOfStock, color: 'var(--zk-brand)' },
    { key: 'EXCESS', label: 'Fazla Stok', count: excess, color: 'var(--zk-info)' }
  ];
  const rawTotal = segments.reduce((s, x) => s + x.count, 0);
  const total = Math.max(1, rawTotal);
  const r = 44;
  const c = 2 * Math.PI * r;
  let offsetAcc = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: 118, height: 118, flexShrink: 0 }}>
        <svg width="118" height="118" viewBox="0 0 118 118" aria-label="Stok sağlık dağılım halkası">
          <circle cx="59" cy="59" r={r} fill="none" stroke="var(--zk-border)" strokeWidth="13" />
          {segments.map((seg) => {
            if (seg.count <= 0) return null;
            const len = (seg.count / total) * c;
            const dash = `${Math.max(2, len - 2)} ${c}`;
            const strokeDashoffset = -offsetAcc;
            offsetAcc += len;
            return (
              <circle
                key={seg.key}
                cx="59"
                cy="59"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="13"
                strokeDasharray={dash}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 59 59)"
                style={{ cursor: onSelectStatus ? 'pointer' : 'default' }}
                onClick={() => onSelectStatus?.(seg.key)}
              />
            );
          })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none'
          }}
        >
          <span className="zk-num" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
            {rawTotal}
          </span>
          <span style={{ fontSize: '0.68rem', color: 'var(--zk-text-muted)' }}>Aktif Kalem</span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {segments.map((seg) => (
          <button
            key={seg.key}
            type="button"
            onClick={() => onSelectStatus?.(seg.key)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 8px',
              border: '1px solid transparent',
              borderRadius: 6,
              background: 'transparent',
              color: 'inherit',
              fontFamily: 'inherit',
              fontSize: '0.82rem',
              cursor: onSelectStatus ? 'pointer' : 'default'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: seg.color }} />
              {seg.label}
            </span>
            <strong className="zk-num">{seg.count}</strong>
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * 3. Precision Stock Threshold Bullet Gauge
 */
export const ZaikoStockThresholdBulletGauge: React.FC<{
  available: number;
  reserved: number;
  reorderPoint: number;
  targetStock: number;
  unitSymbol: string;
}> = ({ available, reserved, reorderPoint, targetStock, unitSymbol }) => {
  const safeTarget = Math.max(1, targetStock, available);
  const availPct = Math.min(100, Math.max(0, (available / safeTarget) * 100));
  const reorderPct = Math.min(100, Math.max(0, (reorderPoint / safeTarget) * 100));
  const barColor =
    available <= 0 ? 'var(--zk-critical)' : available <= reorderPoint ? 'var(--zk-warning)' : 'var(--zk-success)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
        <span>
          Kullanılabilir: <strong className="zk-num">{available} {unitSymbol}</strong>
        </span>
        <span style={{ color: 'var(--zk-text-secondary)' }}>
          Hedef: <span className="zk-num">{targetStock} {unitSymbol}</span>
        </span>
      </div>
      <div style={{ position: 'relative', height: 12, borderRadius: 6, background: 'var(--zk-surface-2)', border: '1px solid var(--zk-border)' }}>
        <div
          style={{
            width: `${availPct}%`,
            height: '100%',
            borderRadius: 5,
            background: barColor,
            transition: 'width var(--zk-dur-chart) var(--zk-ease-decel)'
          }}
        />
        <div
          title={`Sipariş Eşiği: ${reorderPoint} ${unitSymbol}`}
          style={{
            position: 'absolute',
            left: `${reorderPct}%`,
            top: -3,
            bottom: -3,
            width: 2.5,
            background: 'var(--zk-critical)',
            borderRadius: 2
          }}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--zk-text-muted)' }}>
        <span>Rezerve: {reserved} {unitSymbol}</span>
        <span>Sipariş Eşiği İşareti: {reorderPoint} {unitSymbol}</span>
      </div>
    </div>
  );
};

/**
 * 4. High-DPI Interactive Dual-Graph Explorer Canvas
 * Visualizes Layer 1 Verified Application Graph (solid links) vs Layer 2 AI Knowledge Graph (dashed links).
 */
export const ZaikoDualGraphCanvasExplorer: React.FC<{
  focusLabel: string;
  verifiedNeighbors: Array<{ node_id: string; display_label: string; entity_type: string; via_relation: string; hop_depth: number }>;
  aiCandidates: Array<{ candidate_id: string; proposed_relation: string; confidence: number; rationale_tr: string }>;
  onSelectNodeId?: (nodeId: string) => void;
}> = ({ focusLabel, verifiedNeighbors, aiCandidates, onSelectNodeId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitBoxesRef = useRef<Array<{ x: number; y: number; r: number; nodeId: string }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 620;
    const cssH = 290;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const style = getComputedStyle(document.documentElement);
    const textCol = style.getPropertyValue('--zk-text').trim() || '#F5F7FA';
    const mutedCol = style.getPropertyValue('--zk-text-secondary').trim() || '#94A3B8';
    const brandCol = style.getPropertyValue('--zk-brand').trim() || '#E04B56';
    const okCol = style.getPropertyValue('--zk-success').trim() || '#4AD295';
    const infoCol = style.getPropertyValue('--zk-info').trim() || '#6EAEEB';
    const warnCol = style.getPropertyValue('--zk-warning').trim() || '#F0B84B';
    const surfCol = style.getPropertyValue('--zk-surface-2').trim() || '#252D39';

    ctx.clearRect(0, 0, cssW, cssH);
    const cx = cssW * 0.42;
    const cy = cssH * 0.5;
    const boxes: Array<{ x: number; y: number; r: number; nodeId: string }> = [];

    // Verified Application Graph ring (solid deterministic links)
    const capped = verifiedNeighbors.slice(0, 7);
    capped.forEach((n, idx) => {
      const angle = -Math.PI * 0.8 + (idx / Math.max(1, capped.length - 1 || 1)) * Math.PI * 1.45;
      const radius = n.hop_depth === 1 ? 104 : 142;
      const nx = cx + Math.cos(angle) * radius;
      const ny = cy + Math.sin(angle) * (radius * 0.78);

      ctx.beginPath();
      ctx.setLineDash([]);
      ctx.strokeStyle = n.entity_type === 'SUPPLIER' ? infoCol : okCol;
      ctx.lineWidth = 1.8;
      ctx.moveTo(cx, cy);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      ctx.beginPath();
      ctx.fillStyle = surfCol;
      ctx.arc(nx, ny, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textCol;
      ctx.font = '600 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.display_label.slice(0, 22), nx, ny + 28);
      ctx.fillStyle = mutedCol;
      ctx.font = '500 9px monospace';
      ctx.fillText(n.via_relation, nx, ny - 21);

      boxes.push({ x: nx, y: ny, r: 18, nodeId: n.node_id });
    });

    // AI Unverified Candidate nodes on right side (explicitly dashed & isolated!)
    aiCandidates.slice(0, 2).forEach((cand, idx) => {
      const ax = cssW * 0.84;
      const ay = 86 + idx * 116;
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = warnCol;
      ctx.lineWidth = 1.6;
      ctx.moveTo(cx, cy);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.fillStyle = surfCol;
      ctx.arc(ax, ay, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = warnCol;
      ctx.stroke();

      ctx.fillStyle = warnCol;
      ctx.font = '600 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`AI Aday (${Math.round(cand.confidence * 100)}%)`, ax, ay + 27);
    });

    // Center focus node
    ctx.beginPath();
    ctx.fillStyle = brandCol;
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ODAK', cx, cy + 3.5);
    ctx.fillStyle = textCol;
    ctx.font = '700 11.5px sans-serif';
    ctx.fillText(focusLabel.slice(0, 28), cx, cy + 36);

    hitBoxesRef.current = boxes;
  }, [focusLabel, verifiedNeighbors, aiCandidates]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectNodeId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = hitBoxesRef.current.find((b) => Math.hypot(b.x - x, b.y - y) <= b.r);
    if (hit && hit.nodeId.startsWith('PRODUCT:')) {
      onSelectNodeId(hit.nodeId);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{
        width: '100%',
        height: 290,
        display: 'block',
        borderRadius: 10,
        background: 'var(--zk-bg-elevated)',
        border: '1px solid var(--zk-border)',
        cursor: 'pointer'
      }}
      aria-label="Doğrulanmış Uygulama Grafı ve AI Bilgi Grafı karşılaştırmalı görselleştirmesi"
    />
  );
};
