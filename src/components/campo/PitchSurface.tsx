import { memo } from "react";

export const PitchSurface = memo(function PitchSurface() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
    >
      <defs>
        <pattern id="pitch-stripes" width="100" height="20" patternUnits="userSpaceOnUse">
          <rect width="100" height="10" fill="#17603a" />
          <rect y="10" width="100" height="10" fill="#1d7043" />
        </pattern>
        <radialGradient id="pitch-vignette" cx="50%" cy="48%" r="70%">
          <stop offset="55%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.42" />
        </radialGradient>
      </defs>
      <rect width="100" height="140" fill="url(#pitch-stripes)" />
      <g fill="none" stroke="#f5f5f5" strokeOpacity="0.72" strokeWidth="0.75">
        <rect x="4" y="4" width="92" height="132" rx="1" />
        <line x1="4" y1="70" x2="96" y2="70" />
        <circle cx="50" cy="70" r="10" />
        <circle cx="50" cy="70" r="0.9" fill="#f5f5f5" stroke="none" />
        <rect x="22" y="4" width="56" height="20" />
        <rect x="34" y="4" width="32" height="8" />
        <circle cx="50" cy="18" r="0.9" fill="#f5f5f5" stroke="none" />
        <rect x="22" y="116" width="56" height="20" />
        <rect x="34" y="128" width="32" height="8" />
        <circle cx="50" cy="122" r="0.9" fill="#f5f5f5" stroke="none" />
        <path d="M4 12 A8 8 0 0 0 12 4" />
        <path d="M96 12 A8 8 0 0 1 88 4" />
        <path d="M4 128 A8 8 0 0 1 12 136" />
        <path d="M96 128 A8 8 0 0 0 88 136" />
      </g>
      <rect width="100" height="140" fill="url(#pitch-vignette)" />
    </svg>
  );
});
