/**
 * NOVA VISUAL ATELIER X — INTERACTIVE GUI WIDGETS
 *  1. AtelierPrecisionControl     — Section 4.3 Adaptive Slider (Recommended Range Band, Double-Click Reset, Shift Ultra-Fine, Mouse-Wheel)
 *  2. AtelierInfluenceGraphSvg    — Section 5.3 Interactive Parameter Dependency & Influence Graph
 *  3. AtelierSensitivityCurveSvg  — Section 8.2 Impact Lab Sensitivity Response Curve (Labeled MODEL TAHMİNİ)
 *  4. AtelierProceduralNodeGraph  — Section 12.2 Interactive SVG-Wired Procedural Material Node Graph
 */
import React from 'react';
import {
  computeSensitivityCurve,
  type AtelierParameterDefinition,
  type AtelierPrecisionMode,
  type DependencyRelationKind
} from './atelier-core';
import { AtelierIcons } from './AtelierIcons';
import type { ProceduralMaterialNode } from '../nova-visual-engine/v2-architecture';

const RELATION_STYLE: Record<DependencyRelationKind, { color: string; dash?: string; labelTr: string }> = {
  'direct-dependency': { color: '#38bdf8', labelTr: 'Doğrudan Bağımlılık' },
  'indirect-influence': { color: '#818cf8', dash: '5 3', labelTr: 'Dolaylı Etki' },
  'optional-interaction': { color: '#94a3b8', dash: '2 3', labelTr: 'Opsiyonel Etkileşim' },
  'hard-constraint': { color: '#fbbf24', labelTr: 'Sert Kısıt' },
  'performance-relationship': { color: '#fb7185', dash: '4 2', labelTr: 'Performans İlişkisi' }
};

/* ============================================================================
   1. ADAPTIVE PRECISION PARAMETER CONTROL (Section 4.3 & 4.4)
   ============================================================================ */
export const AtelierPrecisionControl: React.FC<{
  param: AtelierParameterDefinition;
  value: number;
  appliedValue: number;
  step: number;
  precisionMode: AtelierPrecisionMode;
  isSelected: boolean;
  isLocked: boolean;
  onSelect: () => void;
  onChange: (nextVal: number) => void;
  onToggleLock: () => void;
  onReset: () => void;
  onOpenImpact: () => void;
}> = ({
  param,
  value,
  appliedValue,
  step,
  precisionMode,
  isSelected,
  isLocked,
  onSelect,
  onChange,
  onToggleLock,
  onReset,
  onOpenImpact
}) => {
  const span = Math.max(0.0001, param.max - param.min);
  const toPct = (v: number) => Math.max(0, Math.min(100, ((v - param.min) / span) * 100));
  const recLeft = toPct(param.recommendedMin);
  const recWidth = Math.max(2, toPct(param.recommendedMax) - recLeft);
  const appliedLeft = toPct(appliedValue);
  const isDirty = Math.abs(value - appliedValue) > 1e-6;
  const outOfRecommended = value < param.recommendedMin || value > param.recommendedMax;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isLocked) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const delta = e.shiftKey ? param.ultraStep : step;
      onChange(value + delta);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = e.shiftKey ? param.ultraStep : step;
      onChange(value - delta);
    }
  };

  return (
    <div
      className={`atelier-param-card ${isSelected ? 'selected' : ''} ${isDirty ? 'dirty' : ''}`}
      onClick={onSelect}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '0.83rem', color: '#f8fafc' }}>{param.nameTr}</strong>
            {isDirty && <span className="atelier-pill amber" style={{ fontSize: '0.58rem', padding: '1px 6px' }}>TASLAK</span>}
            {outOfRecommended && (
              <span className="atelier-pill rose" style={{ fontSize: '0.58rem', padding: '1px 6px' }}>Önerilen Dışı</span>
            )}
            {param.performanceSensitive && (
              <span className="atelier-pill" style={{ fontSize: '0.58rem', padding: '1px 6px' }}>GPU Duyarlı</span>
            )}
          </div>
          <div className="atelier-mono" style={{ fontSize: '0.65rem', color: '#64748b', marginTop: 1 }}>
            {param.id} · {param.engine} · {param.mapping}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }} onClick={(e) => e.stopPropagation()}>
          <input
            type="number"
            className="zk-input atelier-mono"
            style={{ width: 92, fontSize: '0.76rem', padding: '4px 7px', textAlign: 'right' }}
            min={param.min}
            max={param.max}
            step={step}
            disabled={isLocked}
            value={Number(value.toFixed(param.displayPrecision))}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isNaN(n)) onChange(n);
            }}
            aria-label={`${param.nameTr} sayısal değer`}
          />
          <span className="atelier-mono" style={{ fontSize: '0.7rem', color: '#94a3b8', minWidth: 28 }}>
            {param.unit}
          </span>
          <button
            type="button"
            className={`atelier-icon-btn ${isLocked ? 'active' : ''}`}
            onClick={onToggleLock}
            title={isLocked ? 'Kilidi Aç' : 'Parametreyi Kilitle'}
            aria-label={isLocked ? `${param.nameTr} kilidini aç` : `${param.nameTr} parametresini kilitle`}
          >
            {isLocked ? <AtelierIcons.Lock /> : <AtelierIcons.Unlock />}
          </button>
          <button
            type="button"
            className="atelier-icon-btn"
            disabled={isLocked}
            onClick={onReset}
            title="Varsayılana Sıfırla (veya kaydırıcıya çift tıklayın)"
            aria-label={`${param.nameTr} varsayılana sıfırla`}
          >
            <AtelierIcons.Reset />
          </button>
          <button
            type="button"
            className="atelier-icon-btn"
            onClick={onOpenImpact}
            title="Impact Lab 4-noktalı taramada test et"
            aria-label={`${param.nameTr} Impact Lab`}
          >
            <AtelierIcons.Impact size={13} />
            <span>Impact</span>
          </button>
        </div>
      </div>

      {/* Adaptive Slider Track with Recommended Range Band + Applied Value Tick */}
      <div className="atelier-slider-stage" onClick={(e) => e.stopPropagation()}>
        <div
          className="atelier-slider-band"
          style={{ left: `${recLeft}%`, width: `${recWidth}%` }}
          title={`Önerilen Aralık: ${param.recommendedMin} – ${param.recommendedMax} ${param.unit}`}
        />
        {isDirty && (
          <div
            className="atelier-slider-applied-tick"
            style={{ left: `${appliedLeft}%` }}
            title={`Aktif Masaüstü Değeri: ${appliedValue} ${param.unit}`}
          />
        )}
        <input
          type="range"
          className="atelier-range-input"
          min={param.min}
          max={param.max}
          step={step}
          disabled={isLocked}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={() => {
            if (!isLocked) onReset();
          }}
          onKeyDown={handleKeyDown}
          aria-label={`${param.nameTr} hassas kaydırıcı`}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: '#64748b', flexWrap: 'wrap', gap: 6 }}>
        <span className="atelier-mono">
          Aralık: {param.min}–{param.max} {param.unit} · Önerilen: {param.recommendedMin}–{param.recommendedMax}
        </span>
        <span className="atelier-mono">
          Adım ({precisionMode}): {step} · Shift+Ok: {param.ultraStep} · Çift Tık: Sıfırla
        </span>
      </div>
    </div>
  );
};

/* ============================================================================
   2. INTERACTIVE SVG INFLUENCE & DEPENDENCY GRAPH (Section 5.3)
   ============================================================================ */
export const AtelierInfluenceGraphSvg: React.FC<{
  param: AtelierParameterDefinition;
  registry: AtelierParameterDefinition[];
  onSelectParamId: (id: string) => void;
}> = ({ param, registry, onSelectParamId }) => {
  const links = param.dependencies;
  if (links.length === 0) {
    return (
      <div style={{ fontSize: '0.73rem', color: '#94a3b8', padding: '6px 0' }}>
        Bu parametre doğrudan alt bağımlılık gerektirmiyor (bağımsız kalibre edilebilir).
      </div>
    );
  }

  const height = Math.max(115, links.length * 46 + 22);
  const centerY = height / 2;

  return (
    <div style={{ marginTop: 8 }}>
      <svg
        viewBox={`0 0 560 ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 10, background: 'rgba(2, 6, 23, 0.5)' }}
        role="img"
        aria-label={`${param.nameTr} parametre etki ve bağımlılık grafiği`}
      >
        {links.map((link, idx) => {
          const targetY = ((idx + 1) / (links.length + 1)) * height;
          const sty = RELATION_STYLE[link.relation];
          const targetDef = registry.find((r) => r.id === link.targetParamId);
          return (
            <g key={link.targetParamId}>
              <path
                d={`M 188 ${centerY} C 245 ${centerY}, 265 ${targetY}, 318 ${targetY}`}
                fill="none"
                stroke={sty.color}
                strokeWidth={1.8}
                strokeDasharray={sty.dash}
              />
              <circle cx={318} cy={targetY} r={3.5} fill={sty.color} />
              <g
                style={{ cursor: targetDef ? 'pointer' : 'default' }}
                onClick={() => targetDef && onSelectParamId(targetDef.id)}
              >
                <rect
                  x={324}
                  y={targetY - 16}
                  width={224}
                  height={32}
                  rx={8}
                  fill="rgba(15, 23, 42, 0.92)"
                  stroke={sty.color}
                  strokeWidth={1.1}
                />
                <text x={334} y={targetY - 2} fill="#f8fafc" fontSize="10.5" fontWeight="700">
                  {targetDef ? targetDef.nameTr : link.targetParamId}
                </text>
                <text x={334} y={targetY + 10} fill={sty.color} fontSize="8.8">
                  {sty.labelTr}
                </text>
              </g>
            </g>
          );
        })}

        {/* Source Parameter Root Node */}
        <rect
          x={12}
          y={centerY - 22}
          width={176}
          height={44}
          rx={10}
          fill="rgba(14, 165, 233, 0.22)"
          stroke="#38bdf8"
          strokeWidth={1.5}
        />
        <text x={22} y={centerY - 4} fill="#f0f9ff" fontSize="11" fontWeight="800">
          {param.nameTr.slice(0, 22)}
        </text>
        <text x={22} y={centerY + 11} fill="#7dd3fc" fontSize="8.8" fontFamily="monospace">
          {param.id}
        </text>
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
        {links.map((d) => (
          <button
            key={d.targetParamId}
            type="button"
            className="atelier-icon-btn"
            style={{ height: 'auto', padding: '3px 8px', fontSize: '0.67rem' }}
            onClick={() => {
              if (registry.some((r) => r.id === d.targetParamId)) onSelectParamId(d.targetParamId);
            }}
          >
            <span style={{ color: RELATION_STYLE[d.relation].color }}>●</span>
            <span>{d.targetParamId}: {d.noteTr}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   3. IMPACT LAB SENSITIVITY RESPONSE CURVE (Section 8.2)
   ============================================================================ */
export const AtelierSensitivityCurveSvg: React.FC<{
  param: AtelierParameterDefinition;
  currentValue: number;
  onSelectValue: (val: number) => void;
}> = ({ param, currentValue, onSelectValue }) => {
  const { points } = computeSensitivityCurve(param, 9);
  const w = 520;
  const h = 132;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toX = (t: number) => padL + t * plotW;
  const toY = (v: number) => padT + (1 - v) * plotH;

  const visualPath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.xNorm).toFixed(1)} ${toY(pt.visualIntensityNorm).toFixed(1)}`)
    .join(' ');
  const costPath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.xNorm).toFixed(1)} ${toY(pt.costNorm).toFixed(1)}`)
    .join(' ');

  const curNorm = Math.max(0, Math.min(1, (currentValue - param.min) / Math.max(0.0001, param.max - param.min)));

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
        <strong style={{ fontSize: '0.76rem' }}>8.2 Duyarlılık Tepki Eğrisi (Görsel Tepki vs. GPU Maliyeti)</strong>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="atelier-pill sky" style={{ fontSize: '0.6rem' }}>─ Görsel Tepki</span>
          <span className="atelier-pill rose" style={{ fontSize: '0.6rem' }}>┄ GPU Maliyeti</span>
          <span className="atelier-pill amber" style={{ fontSize: '0.6rem' }}>MODEL TAHMİNİ</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12, background: 'rgba(2, 6, 23, 0.56)', border: '1px solid rgba(226,238,255,0.09)' }}
        role="img"
        aria-label={`${param.nameTr} tahmini duyarlılık tepki eğrisi`}
      >
        {/* Subtle Horizontal Grid */}
        {[0, 0.5, 1].map((gy) => (
          <line
            key={gy}
            x1={padL}
            y1={toY(gy)}
            x2={w - padR}
            y2={toY(gy)}
            stroke="rgba(148,163,184,0.16)"
            strokeDasharray="3 3"
          />
        ))}

        {/* Current Value Reference Vertical */}
        <line
          x1={toX(curNorm)}
          y1={padT}
          x2={toX(curNorm)}
          y2={h - padB}
          stroke="#fbbf24"
          strokeWidth={1.4}
          strokeDasharray="4 2"
        />

        {/* Curves */}
        <path d={costPath} fill="none" stroke="#fb7185" strokeWidth={1.8} strokeDasharray="5 3" />
        <path d={visualPath} fill="none" stroke="#38bdf8" strokeWidth={2.3} />

        {/* Interactive Clickable Sample Nodes */}
        {points.map((pt) => (
          <g
            key={pt.xNorm}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelectValue(pt.paramValue)}
          >
            <circle cx={toX(pt.xNorm)} cy={toY(pt.visualIntensityNorm)} r={4} fill="#38bdf8" stroke="#020617" strokeWidth={1.5} />
            <title>{`${pt.paramValue} ${param.unit} — tıklayıp taslağa uygula`}</title>
          </g>
        ))}

        {/* Axis Labels */}
        <text x={padL} y={h - 7} fill="#94a3b8" fontSize="9.5" fontFamily="monospace">{param.min} {param.unit}</text>
        <text x={w / 2} y={h - 7} textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
          Mevcut: {currentValue} {param.unit}
        </text>
        <text x={w - padR} y={h - 7} textAnchor="end" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">{param.max} {param.unit}</text>
      </svg>
    </div>
  );
};

/* ============================================================================
   4. PROCEDURAL MATERIAL & OPTICAL NODE GRAPH EDITOR (Section 12.2)
   ============================================================================ */
export const AtelierProceduralNodeGraph: React.FC<{
  nodes: ProceduralMaterialNode[];
  onToggleNode: (nodeId: string, enabled: boolean) => void;
  onChangeValue: (nodeId: string, value: number) => void;
}> = ({ nodes, onToggleNode, onChangeValue }) => {
  return (
    <div className="atelier-surface">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        <div>
          <strong style={{ fontSize: '0.86rem' }}>Prosedürel Materyal &amp; Optik Düğüm Grafiği (Z=0 → Clean Optical Output)</strong>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
            Her düğüm doğrudan Nova Visual Engine X WGSL / GLSL gölgelendirici birleşimini etkiler (grensiz &amp; glowsuz).
          </div>
        </div>
        <span className="atelier-pill sky">{nodes.filter((n) => n.enabled).length} / {nodes.length} Düğüm Aktif</span>
      </div>

      {/* Signal Flow Visual Wire Diagram */}
      <svg viewBox="0 0 680 68" style={{ width: '100%', height: 'auto', marginBottom: 10, borderRadius: 10, background: 'rgba(2, 6, 23, 0.55)' }}>
        <line x1="58" y1="34" x2="622" y2="34" stroke="rgba(56,189,248,0.45)" strokeWidth="2" />
        {[
          { x: 14, label: 'Z=0 Backdrop', active: true },
          ...nodes.slice(0, 4).map((n, idx) => ({
            x: 138 + idx * 112,
            label: n.titleTr.slice(0, 14),
            active: n.enabled
          })),
          { x: 586, label: 'BSDF Output', active: true }
        ].map((box, i) => (
          <g key={`${box.label}_${i}`}>
            <rect
              x={box.x}
              y={16}
              width={92}
              height={36}
              rx={8}
              fill={box.active ? 'rgba(14, 165, 233, 0.22)' : 'rgba(30, 41, 59, 0.55)'}
              stroke={box.active ? '#38bdf8' : 'rgba(148,163,184,0.3)'}
              strokeWidth={1.2}
            />
            <text x={box.x + 46} y={37} textAnchor="middle" fill={box.active ? '#f0f9ff' : '#94a3b8'} fontSize="9.2" fontWeight="700">
              {box.label}
            </text>
          </g>
        ))}
      </svg>

      {/* Editable Node Inspector Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(205px, 1fr))', gap: 8 }}>
        {nodes.map((node) => (
          <div
            key={node.id}
            style={{
              padding: 10,
              borderRadius: 12,
              border: `1px solid ${node.enabled ? 'rgba(56,189,248,0.42)' : 'rgba(226,238,255,0.09)'}`,
              background: node.enabled ? 'rgba(15, 23, 42, 0.7)' : 'rgba(15, 23, 42, 0.3)',
              opacity: node.enabled ? 1 : 0.6
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong style={{ fontSize: '0.76rem' }}>{node.titleTr}</strong>
              <input
                type="checkbox"
                checked={node.enabled}
                onChange={(e) => onToggleNode(node.id, e.target.checked)}
                aria-label={`${node.titleTr} etkin`}
              />
            </div>
            <div className="atelier-mono" style={{ fontSize: '0.64rem', color: '#94a3b8', marginTop: 2 }}>
              {node.kind} · {node.paramLabel}: {node.value}
            </div>
            <input
              type="range"
              className="atelier-range-input"
              style={{ marginTop: 8 }}
              min={0}
              max={100}
              disabled={!node.enabled}
              value={node.value}
              onChange={(e) => onChangeValue(node.id, Number(e.target.value))}
              aria-label={`${node.titleTr} ${node.paramLabel}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
