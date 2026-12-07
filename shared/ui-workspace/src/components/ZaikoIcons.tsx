import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

/**
 * ZAIKO LIQUID GLASS LAYERED ICON SUITE
 * Precision vector geometry with luminous specular highlights, soft glass fills,
 * and Japanese 在庫 (Zaiko) crystal emblem. Zero emoji fallbacks.
 */
export const ZaikoSvgIcons = {
  BrandMark: ({ size = 30, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="zk-glass-brand-bg" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--primary, #E14658)" stopOpacity="0.96" />
          <stop offset="58%" stopColor="var(--primary, #A81D2C)" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#121722" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="zk-glass-brand-sheen" x1="4" y1="2" x2="26" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="34" rx="11" fill="url(#zk-glass-brand-bg)" />
      <rect x="1.5" y="1.5" width="33" height="33" rx="10.5" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      <path d="M4 11C4 6.5 7.5 3 12 3H24C28.5 3 32 6.5 32 11V13C24 16 12 16 4 13V11Z" fill="url(#zk-glass-brand-sheen)" />
      <path d="M10.5 12H25.5L12.5 24H25.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25.5" cy="12" r="2.2" fill="#FFFFFF" />
    </svg>
  ),
  Dashboard: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="7.5" height="9.5" rx="2.5" fill="currentColor" fillOpacity="0.14" />
      <rect x="13.5" y="3" width="7.5" height="5.5" rx="2.2" fill="currentColor" fillOpacity="0.08" />
      <rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2.5" fill="currentColor" fillOpacity="0.14" />
      <rect x="3" y="15.5" width="7.5" height="5.5" rx="2.2" fill="currentColor" fillOpacity="0.08" />
    </svg>
  ),
  Inventory: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" fill="currentColor" fillOpacity="0.12" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  ),
  Procurement: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 2H7a2.5 2.5 0 0 0-2.5 2.5v15A2.5 2.5 0 0 0 7 22h10a2.5 2.5 0 0 0 2.5-2.5V8z" fill="currentColor" fillOpacity="0.12" />
      <path d="M14 2v6h5.5" />
      <path d="M9 15.5h6" />
      <path d="M9 11.5h6" />
    </svg>
  ),
  Analytics: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" fillOpacity="0.1" />
      <path d="m7 15 3.5-3.5 3 2.5L17.5 9" />
      <circle cx="17.5" cy="9" r="1.4" fill="currentColor" />
    </svg>
  ),
  AiSpark: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" fill="currentColor" fillOpacity="0.16" />
    </svg>
  ),
  SyncHub: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.08" stroke="none" />
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  ),
  DualGraph: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="6" cy="6" r="3" fill="currentColor" fillOpacity="0.18" />
      <circle cx="18" cy="6" r="3" fill="currentColor" fillOpacity="0.18" />
      <circle cx="12" cy="18" r="3" fill="currentColor" fillOpacity="0.18" />
      <path d="M8.6 7.5 10.8 15.3" />
      <path d="M15.4 7.5 13.2 15.3" />
      <path d="M9 6h6" />
    </svg>
  ),
  DisplayStudio: ({ size = 20, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 2.5 21 8.5v7l-9 6-9-6v-7l9-6Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M12 2.5v19" strokeOpacity="0.65" />
      <path d="M3 8.5 12 14l9-5.5" />
    </svg>
  ),
  Search: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="11" cy="11" r="7.5" fill="currentColor" fillOpacity="0.1" />
      <path d="m20.5 20.5-4.2-4.2" />
    </svg>
  ),
  Barcode: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3 5v14" />
      <path d="M8 5v14" />
      <path d="M12 5v14" />
      <path d="M17 5v14" />
      <path d="M21 5v14" />
    </svg>
  ),
  Plus: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  ),
  ArrowDownIn: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  ),
  ArrowUpOut: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 21h14" />
    </svg>
  ),
  Transfer: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M17 3l4 4-4 4" />
      <path d="M3 7h18" />
      <path d="M7 21l-4-4 4-4" />
      <path d="M21 17H3" />
    </svg>
  ),
  Printer: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" fill="currentColor" fillOpacity="0.1" />
      <rect x="6" y="14" width="12" height="8" rx="1.5" fill="currentColor" fillOpacity="0.14" />
    </svg>
  ),
  CheckAnimated: ({ size = 22, className }: IconProps) => (
    <svg className={`zk-check-svg ${className || ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--zk-success)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="var(--zk-success)" fillOpacity="0.14" strokeOpacity="0.45" />
      <path d="m8 12.5 2.8 2.8L16.5 9.5" />
    </svg>
  ),
  Close: ({ size = 18, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  ),
  Sun: ({ size = 17, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" fillOpacity="0.2" />
      <path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
    </svg>
  ),
  Moon: ({ size = 17, className }: IconProps) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" fill="currentColor" fillOpacity="0.18" />
    </svg>
  )
};
