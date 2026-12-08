/**
 * NOVA VISUAL ATELIER X — CRISP 1.5PX STROKE SVG ICON SYSTEM
 * Replaces emojis in studio chrome for consistent high-DPI optical craftsmanship.
 */
import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.65,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
  className
});

export const AtelierIcons = {
  Spark: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
    </svg>
  ),
  Story: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  ),
  Sliders: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <circle cx="4" cy="12" r="2" />
      <circle cx="12" cy="10" r="2" />
      <circle cx="20" cy="14" r="2" />
    </svg>
  ),
  Impact: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="3 17 8 11 13 14 21 5" />
      <polyline points="16 5 21 5 21 10" />
      <line x1="3" y1="21" x2="21" y2="21" />
    </svg>
  ),
  Compare: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="12" y1="2" x2="12" y2="22" />
      <polyline points="8 10 6 12 8 14" />
      <polyline points="16 10 18 12 16 14" />
    </svg>
  ),
  Nodes: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <rect x="2" y="4" width="6" height="5" rx="1.2" />
      <rect x="2" y="15" width="6" height="5" rx="1.2" />
      <rect x="16" y="9.5" width="6" height="5" rx="1.2" />
      <path d="M8 6.5h4v5.5h4" />
      <path d="M8 17.5h4v-5.5" />
    </svg>
  ),
  Layers: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 12 12 17 22 12" />
      <polyline points="2 17 12 22 22 17" />
    </svg>
  ),
  Search: ({ size = 15, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  Lock: ({ size = 13, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  ),
  Unlock: ({ size = 13, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 7.6-1.7" />
    </svg>
  ),
  Reset: ({ size = 13, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <polyline points="3 3 3 8 8 8" />
    </svg>
  ),
  Check: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  Undo: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="9 14 4 9 9 4" />
      <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
    </svg>
  ),
  Redo: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="15 14 20 9 15 4" />
      <path d="M4 20v-7a4 4 0 0 1 4-4h12" />
    </svg>
  ),
  Camera: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  Expand: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  ),
  Shield: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  ),
  Cpu: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9" y="9" width="6" height="6" />
      <line x1="9" y1="2" x2="9" y2="6" />
      <line x1="15" y1="2" x2="15" y2="6" />
      <line x1="9" y1="18" x2="9" y2="22" />
      <line x1="15" y1="18" x2="15" y2="22" />
      <line x1="2" y1="9" x2="6" y2="9" />
      <line x1="2" y1="15" x2="6" y2="15" />
      <line x1="18" y1="9" x2="22" y2="9" />
      <line x1="18" y1="15" x2="22" y2="15" />
    </svg>
  ),
  Plus: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  ChevronLeft: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="15 18 9 12 15 6" />
    </svg>
  ),
  ChevronRight: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  ),
  GitBranch: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <line x1="6" y1="3" x2="6" y2="15" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M18 9a9 9 0 0 1-9 9" />
    </svg>
  ),
  Alert: ({ size = 14, className }: IconProps) => (
    <svg {...baseProps(size, className)}>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  )
};
