import React, { useId } from 'react';
import { ClubKitDesign } from '../types';
import { KitMakerMarkStyle, hexLuminance } from '../utils/kitSystem';

interface KitJerseySvgProps {
  kit: ClubKitDesign;
  clubShortName?: string;
  clubLogo?: string;
  kitMakerName?: string;
  kitMakerMark?: KitMakerMarkStyle;
  sponsorName?: string | null;
  jerseyNumber?: number | string;
  showShorts?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const KitMakerEmblem: React.FC<{
  markStyle: KitMakerMarkStyle;
  color: string;
  className?: string;
}> = ({ markStyle, color, className = 'w-4 h-4' }) => {
  switch (markStyle) {
    case 'chevrons':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 10L12 4L19 10" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 17L12 11L19 17" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'wings':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 17L11 6L14 11L20 5L15 18H4Z" fill={color} />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <polygon points="12,3 21,12 12,21 3,12" stroke={color} strokeWidth="2.5" fill="none" />
          <polygon points="12,8 16,12 12,16 8,12" fill={color} />
        </svg>
      );
    case 'star_arc':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 15C7.5 8 16.5 8 20 15" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="12" cy="14" r="3" fill={color} />
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 18L13 5L20 11L15 18H4Z" fill={color} />
        </svg>
      );
    case 'stripes':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="13" width="3.8" height="7" rx="0.8" fill={color} />
          <rect x="10.1" y="9" width="3.8" height="11" rx="0.8" fill={color} />
          <rect x="16.2" y="5" width="3.8" height="15" rx="0.8" fill={color} />
        </svg>
      );
    case 'hex':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" stroke={color} strokeWidth="2.4" />
          <circle cx="12" cy="12" r="2.6" fill={color} />
        </svg>
      );
    case 'crest':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 3L19 6.5V12.5C19 16.8 15.9 19.8 12 21C8.1 19.8 5 16.8 5 12.5V6.5L12 3Z" stroke={color} strokeWidth="2.4" />
          <path d="M9 12L12 9L15 12" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

export const KitJerseySvg: React.FC<KitJerseySvgProps> = ({
  kit,
  clubShortName = 'CLB',
  clubLogo,
  kitMakerName = 'KRONVIK',
  kitMakerMark = 'chevrons',
  sponsorName,
  jerseyNumber = 7,
  showShorts = true,
  className = '',
  size = 'md',
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `kit-torso-clip-${uid}`;
  const gradId = `kit-sheen-${uid}`;

  const primaryLum = hexLuminance(kit.primary);
  const inkColor = primaryLum > 0.62 ? '#14161D' : '#FFFFFF';
  const subtleInk = primaryLum > 0.62 ? 'rgba(20,22,29,0.22)' : 'rgba(255,255,255,0.22)';
  const outlineStroke = primaryLum > 0.78 ? 'rgba(20,22,29,0.28)' : 'rgba(15,23,42,0.45)';
  const shortLum = hexLuminance(kit.shorts);
  const shortInk = shortLum > 0.62 ? '#14161D' : '#FFFFFF';

  const cleanSponsor = (sponsorName || '').trim().toUpperCase();
  const sponsorDisplay =
    cleanSponsor.length > 14 ? `${cleanSponsor.slice(0, 13)}…` : cleanSponsor;
  const sponsorFontPx =
    sponsorDisplay.length > 11 ? 7.2 : sponsorDisplay.length > 8 ? 8.4 : 9.6;

  const monogram = (clubShortName || 'CLB')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase();

  const viewBoxHeight = showShorts ? 186 : 138;
  const sizeClass =
    size === 'sm' ? 'w-20' : size === 'lg' ? 'w-44 sm:w-48' : 'w-28 sm:w-32';

  const renderPatternLayer = () => {
    switch (kit.pattern) {
      case 'vertical_stripes':
        return (
          <g>
            <rect x="40" y="18" width="12" height="114" fill={kit.secondary} opacity="0.92" />
            <rect x="64" y="18" width="12" height="114" fill={kit.secondary} opacity="0.92" />
            <rect x="88" y="18" width="12" height="114" fill={kit.secondary} opacity="0.92" />
          </g>
        );
      case 'diagonal_sash':
        return (
          <g>
            <polygon points="28,16 54,16 116,132 90,132" fill={kit.secondary} opacity="0.94" />
            <polygon points="56,16 61,16 123,132 118,132" fill={kit.accent} opacity="0.55" />
          </g>
        );
      case 'nordic_chevrons':
        return (
          <g>
            <polygon points="26,56 70,84 114,56 114,72 70,100 26,72" fill={kit.secondary} opacity="0.92" />
            <polygon points="26,78 70,106 114,78 114,87 70,115 26,87" fill={kit.accent} opacity="0.45" />
          </g>
        );
      case 'hoops':
        return (
          <g>
            <rect x="20" y="42" width="100" height="16" fill={kit.secondary} opacity="0.9" />
            <rect x="20" y="76" width="100" height="16" fill={kit.secondary} opacity="0.9" />
            <rect x="20" y="110" width="100" height="14" fill={kit.secondary} opacity="0.9" />
          </g>
        );
      case 'split_halves':
        return <rect x="70" y="16" width="54" height="118" fill={kit.secondary} opacity="0.94" />;
      case 'side_panels':
        return (
          <g>
            {/* Sculpted pro athletic side flank panels + contrast piping */}
            <path d="M 32 50 L 42 57 L 41 130 L 32 130 Z" fill={kit.secondary} opacity="0.95" />
            <path d="M 108 50 L 98 57 L 99 130 L 108 130 Z" fill={kit.secondary} opacity="0.95" />
            <path d="M 42 57 L 44.5 58.5 L 43.5 130 L 41 130 Z" fill={kit.accent} opacity="0.78" />
            <path d="M 98 57 L 95.5 58.5 L 96.5 130 L 99 130 Z" fill={kit.accent} opacity="0.78" />
          </g>
        );
      case 'classic_solid':
      default:
        return (
          <g>
            {/* Clean heritage torso with subtle hem accent */}
            <rect x="34" y="123" width="72" height="5" fill={kit.secondary} opacity="0.65" />
          </g>
        );
    }
  };

  const renderMakerBadgeInline = (cx: number, cy: number) => {
    switch (kitMakerMark) {
      case 'chevrons':
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`} fill="none" stroke={inkColor} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 5L6 1L11 5" />
            <path d="M1 9L6 5L11 9" />
          </g>
        );
      case 'wings':
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`}>
            <path d="M1 9L5 2L7 5.5L11 1L8.5 9H1Z" fill={inkColor} />
          </g>
        );
      case 'stripes':
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`} fill={inkColor}>
            <rect x="1" y="5" width="2.2" height="5" rx="0.4" />
            <rect x="4.8" y="3" width="2.2" height="7" rx="0.4" />
            <rect x="8.6" y="1" width="2.2" height="9" rx="0.4" />
          </g>
        );
      case 'diamond':
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`}>
            <polygon points="6,1 11,5.5 6,10 1,5.5" fill="none" stroke={inkColor} strokeWidth="1.7" />
            <circle cx="6" cy="5.5" r="1.5" fill={inkColor} />
          </g>
        );
      case 'prism':
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`}>
            <path d="M1 9L6.5 1.5L11 5L8 9H1Z" fill={inkColor} />
          </g>
        );
      default:
        return (
          <g transform={`translate(${cx - 6}, ${cy - 5})`}>
            <polygon points="6,1 10.5,3.5 10.5,7.5 6,10 1.5,7.5 1.5,3.5" fill="none" stroke={inkColor} strokeWidth="1.7" />
            <circle cx="6" cy="5.5" r="1.4" fill={inkColor} />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox={`0 0 140 ${viewBoxHeight}`}
      className={`${sizeClass} h-auto block select-none drop-shadow-[0_6px_14px_rgba(15,23,42,0.16)] ${className}`}
      role="img"
      aria-label={`${clubShortName} ${kitMakerName} handball kit`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M 46 20 L 20 33 L 10 62 L 29 70 L 36 56 L 36 128 Q 70 133 104 128 L 104 56 L 111 70 L 130 62 L 120 33 L 94 20 Q 70 30 46 20 Z" />
        </clipPath>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
          <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {/* Jersey Base Silhouette */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="8" y="14" width="124" height="122" fill={kit.primary} />
        {renderPatternLayer()}

        {/* Sleeve Cuffs */}
        <path d="M 9 57 L 31 66 L 28 73 L 7 63 Z" fill={kit.secondary} />
        <path d="M 131 57 L 109 66 L 112 73 L 133 63 Z" fill={kit.secondary} />

        {/* Signature Shoulder Chevrons for chevron makers */}
        {kitMakerMark === 'chevrons' && (
          <g fill="none" stroke={kit.accent} strokeWidth="2" strokeLinecap="round" opacity="0.82">
            <path d="M 27 33 L 33 34 L 31 40" />
            <path d="M 22 41 L 28 42 L 26 48" />
            <path d="M 113 33 L 107 34 L 109 40" />
            <path d="M 118 41 L 112 42 L 114 48" />
          </g>
        )}

        {/* Fabric shading sheen */}
        <rect x="8" y="14" width="124" height="122" fill={`url(#${gradId})`} />
      </g>

      {/* Jersey Outer Contour */}
      <path
        d="M 46 20 L 20 33 L 10 62 L 29 70 L 36 56 L 36 128 Q 70 133 104 128 L 104 56 L 111 70 L 130 62 L 120 33 L 94 20 Q 70 30 46 20 Z"
        fill="none"
        stroke={outlineStroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Collar Variants */}
      {kit.collar === 'v_neck' && (
        <g>
          <path d="M 50 20 L 70 35 L 90 20" fill="none" stroke={kit.secondary} strokeWidth="4.2" strokeLinejoin="round" />
          <path d="M 52 20 L 70 32 L 88 20 Q 70 23 52 20 Z" fill="#141824" opacity="0.88" />
        </g>
      )}
      {kit.collar === 'crew' && (
        <g>
          <path d="M 50 20 Q 70 32 90 20" fill="none" stroke={kit.secondary} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M 52 20 Q 70 28 88 20 Q 70 22 52 20 Z" fill="#141824" opacity="0.88" />
        </g>
      )}
      {kit.collar === 'polo' && (
        <g>
          <path d="M 49 19 L 64 31 L 70 27 L 76 31 L 91 19 L 85 16 Q 70 22 55 16 Z" fill={kit.secondary} stroke={outlineStroke} strokeWidth="1" />
          <line x1="70" y1="27" x2="70" y2="37" stroke={kit.accent} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {/* Right Chest: Kit Maker Emblem (Viewer Left) */}
      {renderMakerBadgeInline(50, 48)}

      {/* Left Chest: Club Crest / Monogram (Viewer Right) */}
      <g transform="translate(88, 48)">
        <circle cx="0" cy="0" r="8.5" fill={primaryLum > 0.62 ? '#14161D' : '#FFFFFF'} fillOpacity="0.16" stroke={subtleInk} strokeWidth="1" />
        {clubLogo ? (
          <image href={clubLogo} x="-7" y="-7" width="14" height="14" preserveAspectRatio="xMidYMid meet" />
        ) : (
          <text
            x="0"
            y="2.8"
            textAnchor="middle"
            fontSize="6.2"
            fontWeight="800"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fill={inkColor}
          >
            {monogram}
          </text>
        )}
      </g>

      {/* Center Chest: Active Main Shirt Sponsor Banner */}
      <g transform="translate(70, 74)">
        {cleanSponsor ? (
          <>
            <rect
              x="-28"
              y="-10"
              width="56"
              height="18"
              rx="3.5"
              fill={primaryLum > 0.62 ? 'rgba(20,22,29,0.08)' : 'rgba(15,23,42,0.34)'}
              stroke={subtleInk}
              strokeWidth="0.7"
            />
            <text
              x="0"
              y="2.5"
              textAnchor="middle"
              fontSize={sponsorFontPx}
              fontWeight="800"
              letterSpacing="0.5"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fill={inkColor}
            >
              {sponsorDisplay}
            </text>
          </>
        ) : (
          <>
            <rect
              x="-25"
              y="-8.5"
              width="50"
              height="15"
              rx="3"
              fill="none"
              stroke={subtleInk}
              strokeWidth="0.9"
              strokeDasharray="2.5 2"
            />
            <text
              x="0"
              y="1.5"
              textAnchor="middle"
              fontSize="5.4"
              fontWeight="700"
              letterSpacing="0.6"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fill={inkColor}
              opacity="0.58"
            >
              FRONT SPONSOR
            </text>
          </>
        )}
      </g>

      {/* Lower Front Athletic Number */}
      <text
        x="70"
        y="112"
        textAnchor="middle"
        fontSize="21"
        fontWeight="900"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fill={inkColor}
        opacity="0.92"
      >
        {jerseyNumber}
      </text>

      {/* Matching Handball Shorts */}
      {showShorts && (
        <g transform="translate(0, 136)">
          <path
            d="M 41 2 L 99 2 L 105 42 L 74 44 L 70 27 L 66 44 L 35 42 Z"
            fill={kit.shorts}
            stroke={outlineStroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Side trim stripes */}
          <line x1="41" y1="6" x2="37" y2="39" stroke={kit.secondary} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="99" y1="6" x2="103" y2="39" stroke={kit.secondary} strokeWidth="2.8" strokeLinecap="round" />
          {/* Waistband */}
          <rect x="41" y="2" width="58" height="5" rx="1" fill={shortLum > 0.62 ? 'rgba(20,22,29,0.12)' : 'rgba(255,255,255,0.14)'} />
          {/* Shorts Number */}
          <text
            x="87"
            y="34"
            textAnchor="middle"
            fontSize="10"
            fontWeight="800"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fill={shortInk}
            opacity="0.88"
          >
            {jerseyNumber}
          </text>
        </g>
      )}
    </svg>
  );
};
