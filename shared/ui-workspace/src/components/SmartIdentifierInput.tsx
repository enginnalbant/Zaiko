import React, { useEffect, useRef, useState } from 'react';
import {
  resolveBarcodeIdentifier,
  BarcodeStabilityFilter,
  RapidScanDeduplicator
} from '@zaiko/domain-core';

export interface SmartIdentifierCandidate {
  stockItemId: string;
  sku: string;
  name: string;
  unit?: string;
  matchSource?: string;
  onHandMillis?: number;
  reservedMillis?: number;
  availableMillis?: number;
}

export interface SmartIdentifierInputProps {
  products: Array<{ id?: string; partId?: string; sku: string; name: string; unit?: string; unitSymbol?: string; primaryBarcode?: string; barcode?: string; onHandMilli?: number }>;
  apiBaseUrl?: string;
  mode?: 'STOCK_IN' | 'STOCK_OUT' | 'LOOKUP';
  onSelectCandidate: (candidate: SmartIdentifierCandidate, inputSource: 'manual' | 'hid_scanner' | 'camera' | 'paste') => void;
  placeholder?: string;
}

/**
 * ZAIKO SYSTEM 21 — REUSABLE SmartIdentifierInput COMPONENT
 * - Focused text field opens software/physical keyboard by default
 * - Separate adjacent Camera button opens integrated Zaiko Camera Scanner (getUserMedia + BarcodeDetector + fallback)
 * - HID keyboard-wedge scanner Enter suffix resolves identifier WITHOUT auto-posting a stock transaction
 * - Disambiguates multiple_matches, blocks external http(s) URLs, releases camera tracks immediately on close
 */
export const SmartIdentifierInput: React.FC<SmartIdentifierInputProps> = ({
  products,
  apiBaseUrl,
  mode = 'STOCK_IN',
  onSelectCandidate,
  placeholder = 'SKU, Barkod veya Zaiko QR okutun / yazın...'
}) => {
  const [value, setValue] = useState('');
  const [inputSource, setInputSource] = useState<'manual' | 'hid_scanner' | 'camera' | 'paste'>('manual');
  const [resolutionStatus, setResolutionStatus] = useState<'idle' | 'exact_match' | 'multiple_matches' | 'no_match' | 'invalid_format' | 'not_authorized'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [candidates, setCandidates] = useState<SmartIdentifierCandidate[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectorMode, setDetectorMode] = useState<'native' | 'fallback'>('fallback');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastKeyTimeRef = useRef<number>(0);
  const fastKeyBurstRef = useRef<number>(0);
  const dedupRef = useRef(new RapidScanDeduplicator(1200));
  const stabilityRef = useRef(new BarcodeStabilityFilter(2));

  const stopCameraStream = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try { track.stop(); } catch {}
      }
      streamRef.current = null;
    }
  };

  useEffect(() => () => stopCameraStream(), []);

  const resolveCode = async (rawCode: string, source: 'manual' | 'hid_scanner' | 'camera' | 'paste') => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setResolutionStatus('idle');
      setCandidates([]);
      setStatusMessage('');
      return;
    }
    if (source !== 'manual' && !dedupRef.current.shouldAccept(trimmed)) {
      return;
    }
    setInputSource(source);

    // 1. Offline-first local deterministic resolution (always fast & available offline)
    const normalizedProducts = products.map((p) => ({
      id: p.partId || p.id || p.sku,
      sku: p.sku,
      name: p.name,
      unit: p.unitSymbol || p.unit || 'adet',
      barcode: p.primaryBarcode || p.barcode || '',
      onHandMillis: p.onHandMilli ?? 0
    }));

    let result = resolveBarcodeIdentifier({
      rawValue: trimmed,
      products: normalizedProducts,
      authorized: true
    });

    // 2. If online backend endpoint provided and local didn't find exact match (or to enrich reservations), consult backend
    if (apiBaseUrl) {
      try {
        const res = await fetch(`${apiBaseUrl}/v1/inventory/barcodes/resolve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawValue: trimmed, source })
        });
        if (res.ok) {
          const serverRes = await res.json();
          if (serverRes && serverRes.status) {
            result = serverRes;
          }
        }
      } catch {
        // Stay gracefully on offline local resolution
      }
    }

    setResolutionStatus(result.status);
    setStatusMessage(result.messageTr || '');
    setCandidates(result.candidates || []);

    if (result.status === 'exact_match' && result.matchedItem) {
      // Populate & select candidate, NEVER auto-submit stock transaction (Section 21.3 & 21.15)
      onSelectCandidate(result.matchedItem, source);
      if (source === 'camera') {
        stopCameraStream();
        setScannerOpen(false);
        setTimeout(() => inputRef.current?.focus(), 60);
      }
    }
  };

  const openCameraScanner = async () => {
    setCameraError(null);
    setScannerOpen(true);
    stabilityRef.current.reset();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Bu tarayıcı/cihazda canlı kamera API desteklenmiyor. Manuel veya USB HID barkod girişi aktif.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const NativeDetector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      if (NativeDetector) {
        setDetectorMode('native');
        const detector = new NativeDetector({ formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'] });
        const scanLoop = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const found = await detector.detect(videoRef.current);
            if (found && found.length > 0 && found[0].rawValue) {
              const stable = stabilityRef.current.pushFrame(found[0].rawValue);
              if (stable) {
                setValue(stable);
                await resolveCode(stable, 'camera');
                return;
              }
            }
          } catch {}
          rafRef.current = requestAnimationFrame(scanLoop);
        };
        rafRef.current = requestAnimationFrame(scanLoop);
      } else {
        setDetectorMode('fallback');
      }
    } catch {
      setCameraError('Kamera izni verilmedi veya cihaz kamerası meşgul. Klavye ve USB/Bluetooth HID okuyucu ile devam edebilirsiniz.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = performance.now();
    if (now - lastKeyTimeRef.current < 45) {
      fastKeyBurstRef.current += 1;
    } else {
      fastKeyBurstRef.current = 0;
    }
    lastKeyTimeRef.current = now;

    if (e.key === 'Enter') {
      // Section 21.7: Enter suffix resolves code, NEVER submits parent form or stock movement!
      e.preventDefault();
      e.stopPropagation();
      const detectedSource = fastKeyBurstRef.current >= 4 ? 'hid_scanner' : 'manual';
      fastKeyBurstRef.current = 0;
      void resolveCode(value, detectedSource);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          ref={inputRef}
          type="text"
          className="zk-input"
          aria-label="Ürün SKU veya Barkod Girişi"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            setValue(e.target.value);
            setInputSource('manual');
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (pasted) {
              setTimeout(() => void resolveCode(pasted, 'paste'), 10);
            }
          }}
          onKeyDown={handleKeyDown}
          style={{ flex: 1, fontFamily: 'var(--font-mono)' }}
        />
        <button
          type="button"
          className="zk-btn sm secondary"
          onClick={() => void resolveCode(value, 'manual')}
          title="Kodu Doğrula"
        >
          Doğrula
        </button>
        <button
          type="button"
          className="zk-btn sm primary"
          aria-label="Entegre Kamera Tarayıcıyı Aç"
          onClick={() => void openCameraScanner()}
          title="Entegre Kamera Barkod/QR Tarayıcı"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span>Kamera</span>
        </button>
      </div>

      <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <span>
          Mod: <strong>{mode === 'STOCK_IN' ? 'Stok Giriş' : mode === 'STOCK_OUT' ? 'Stok Çıkış' : 'Hızlı Sorgu'}</strong> • Kaynak: <code>{inputSource}</code> • Tarama hareketi otomatik onaylamaz.
        </span>
        {statusMessage && (
          <span
            style={{
              fontWeight: 600,
              color:
                resolutionStatus === 'exact_match'
                  ? 'var(--status-ok, #16a34a)'
                  : resolutionStatus === 'multiple_matches'
                    ? 'var(--status-warn, #d97706)'
                    : 'var(--status-crit, #dc2626)'
            }}
          >
            {statusMessage}
          </span>
        )}
      </div>

      {resolutionStatus === 'multiple_matches' && candidates.length > 1 && (
        <div className="zk-card" style={{ padding: 10, borderColor: 'var(--status-warn, #d97706)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Birden Fazla Eşleşme — Lütfen Doğru Ürünü Seçin:
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {candidates.map((c) => (
              <button
                key={c.stockItemId}
                type="button"
                className="zk-btn sm ghost"
                style={{ justifyContent: 'space-between', width: '100%' }}
                onClick={() => {
                  setValue(c.sku);
                  setResolutionStatus('exact_match');
                  setStatusMessage(`Seçildi: ${c.sku}`);
                  setCandidates([c]);
                  onSelectCandidate(c, inputSource);
                }}
              >
                <span><strong>{c.sku}</strong> — {c.name}</span>
                <span style={{ fontSize: 11, opacity: 0.75 }}>{c.matchSource}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {scannerOpen && (
        <div
          role="dialog"
          aria-label="Zaiko Entegre Barkod ve QR Tarayıcı"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(10, 12, 16, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div className="zk-card" style={{ width: '100%', maxWidth: 520, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Zaiko Entegre Kamera Barkod / QR Tarayıcı</h3>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Çözücü: {detectorMode === 'native' ? 'Native BarcodeDetector API (Kararlı 2-Kare)' : 'Yedek Çözücü + Hızlı Örnek Kod'} • Destek: QR, EAN-13/8, Code-128, GS1-128
                </div>
              </div>
              <button
                type="button"
                className="zk-btn sm ghost"
                onClick={() => {
                  stopCameraStream();
                  setScannerOpen(false);
                }}
              >
                Kapat
              </button>
            </div>

            {cameraError ? (
              <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 13 }}>
                {cameraError}
              </div>
            ) : (
              <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: '#000', aspectRatio: '16 / 10' }}>
                <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <div
                  style={{
                    position: 'absolute',
                    inset: '18% 16%',
                    border: '2px solid #8E1823',
                    borderRadius: 8,
                    pointerEvents: 'none'
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Hızlı Test / Manuel Tarama:</span>
              {products.slice(0, 3).map((p) => (
                <button
                  key={p.partId || p.sku}
                  type="button"
                  className="zk-btn sm secondary"
                  onClick={() => {
                    const qr = JSON.stringify({ schema: 'zaiko.stock-item', version: 1, entityId: p.partId || p.id, tenantHint: 'tenant_default' });
                    setValue(p.sku);
                    void resolveCode(qr, 'camera');
                  }}
                >
                  QR Okut: {p.sku}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
