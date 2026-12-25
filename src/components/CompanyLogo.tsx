import { useId } from 'react';

interface LogoMarkProps {
  className?: string;
}

interface LogoFullProps {
  className?: string;
  compact?: boolean;
}

/**
 * Official Abontula Enterprise 3D metallic gold folded ribbon "A" mark.
 */
export function CompanyLogoMark({ className = 'w-10 h-10' }: LogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const leftGradId = `abontula-left-${uid}`;
  const rightGradId = `abontula-right-${uid}`;
  const baseGradId = `abontula-base-${uid}`;
  const rimGradId = `abontula-rim-${uid}`;

  return (
    <svg
      viewBox="0 0 180 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Abontula Enterprise Logo Mark"
    >
      <defs>
        {/* Left ascending ribbon metallic gold gradient */}
        <linearGradient id={leftGradId} x1="20" y1="142" x2="88" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1304" />
          <stop offset="16%" stopColor="#8A5E14" />
          <stop offset="42%" stopColor="#F5DE67" />
          <stop offset="68%" stopColor="#D59D28" />
          <stop offset="100%" stopColor="#6A450D" />
        </linearGradient>

        {/* Top-right folded ribbon metallic gold gradient */}
        <linearGradient id={rightGradId} x1="76" y1="14" x2="132" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A6741B" />
          <stop offset="28%" stopColor="#FCE97D" />
          <stop offset="56%" stopColor="#CE9422" />
          <stop offset="100%" stopColor="#5C3B09" />
        </linearGradient>

        {/* Bottom wedge bar metallic gold-to-bronze gradient */}
        <linearGradient id={baseGradId} x1="20" y1="142" x2="160" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4A2E07" />
          <stop offset="18%" stopColor="#FAF089" />
          <stop offset="42%" stopColor="#CE8D1D" />
          <stop offset="76%" stopColor="#894F0D" />
          <stop offset="100%" stopColor="#723E08" />
        </linearGradient>

        {/* Subtle inner bevel stroke */}
        <linearGradient id={rimGradId} x1="20" y1="14" x2="160" y2="142" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#D99B26" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {/* Left ascending ribbon */}
      <polygon
        points="20,142 74,14 98,14 52,138"
        fill={`url(#${leftGradId})`}
      />
      <polygon
        points="27,136 76,19 92,19 49,133"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />

      {/* Bottom diagonal base wedge */}
      <polygon
        points="20,142 138,94 160,142"
        fill={`url(#${baseGradId})`}
      />
      <polygon
        points="35,137 135,98 153,137"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />

      {/* Top-right folded ribbon overlapping apex */}
      <polygon
        points="74,14 98,14 132,82 100,98"
        fill={`url(#${rightGradId})`}
      />
      <polygon
        points="79,18 95,18 126,79 102,92"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />
    </svg>
  );
}

/**
 * Full official Abontula Enterprise logo with 3D gold emblem + dark-to-gold wordmark.
 */
export function CompanyLogoFull({ className = 'w-44 h-auto', compact = false }: LogoFullProps) {
  const uid = useId().replace(/:/g, '');
  const leftGradId = `full-left-${uid}`;
  const rightGradId = `full-right-${uid}`;
  const baseGradId = `full-base-${uid}`;
  const rimGradId = `full-rim-${uid}`;
  const textGradId = `full-text-${uid}`;

  return (
    <svg
      viewBox={compact ? '0 0 260 198' : '0 0 260 202'}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="ABONTULA ENTERPRISE Official Logo"
    >
      <defs>
        <linearGradient id={leftGradId} x1="56" y1="142" x2="128" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B1103" />
          <stop offset="16%" stopColor="#8A5E14" />
          <stop offset="42%" stopColor="#F5DE67" />
          <stop offset="68%" stopColor="#D59D28" />
          <stop offset="100%" stopColor="#6A450D" />
        </linearGradient>

        <linearGradient id={rightGradId} x1="112" y1="14" x2="168" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A6741B" />
          <stop offset="28%" stopColor="#FCE97D" />
          <stop offset="56%" stopColor="#CE9422" />
          <stop offset="100%" stopColor="#5C3B09" />
        </linearGradient>

        <linearGradient id={baseGradId} x1="56" y1="142" x2="196" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4A2E07" />
          <stop offset="18%" stopColor="#FAF089" />
          <stop offset="42%" stopColor="#CE8D1D" />
          <stop offset="76%" stopColor="#894F0D" />
          <stop offset="100%" stopColor="#723E08" />
        </linearGradient>

        <linearGradient id={rimGradId} x1="56" y1="14" x2="196" y2="142" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#D99B26" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.45" />
        </linearGradient>

        <linearGradient id={textGradId} x1="14" y1="176" x2="246" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#120C03" />
          <stop offset="38%" stopColor="#3B2407" />
          <stop offset="70%" stopColor="#8C5910" />
          <stop offset="100%" stopColor="#CC9019" />
        </linearGradient>
      </defs>

      {/* Left ascending ribbon */}
      <polygon points="56,142 110,14 134,14 88,138" fill={`url(#${leftGradId})`} />
      <polygon
        points="63,136 112,19 128,19 85,133"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />

      {/* Bottom diagonal base wedge */}
      <polygon points="56,142 174,94 196,142" fill={`url(#${baseGradId})`} />
      <polygon
        points="71,137 171,98 189,137"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />

      {/* Top-right folded ribbon overlapping apex */}
      <polygon points="110,14 134,14 168,82 136,98" fill={`url(#${rightGradId})`} />
      <polygon
        points="115,18 131,18 162,79 138,92"
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        fill="none"
      />

      {/* Official Company Wordmark */}
      <text
        x="130"
        y="179"
        textAnchor="middle"
        fill={`url(#${textGradId})`}
        fontFamily="'Plus Jakarta Sans', 'Arial Black', sans-serif"
        fontWeight="800"
        fontSize="19.5"
        letterSpacing="0.5"
      >
        ABONTULA ENTERPRISE
      </text>
    </svg>
  );
}
