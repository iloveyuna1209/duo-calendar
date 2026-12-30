import type { MemoirCoverIconId } from '../core/models';

export const MEMOIR_COVER_ICONS: ReadonlyArray<{ id: MemoirCoverIconId; label: string }> = [
  { id: 'calendar_heart', label: '年曆愛心' },
  { id: 'sparkle_moon', label: '彎月星辰' },
  { id: 'botanical_leaf', label: '手繪枝葉' },
  { id: 'coffee_cup', label: '暖心咖啡' },
  { id: 'paw_print', label: '毛孩肉球' },
  { id: 'book_ribbon', label: '書籤小誌' },
  { id: 'sun_flower', label: '暖陽小花' },
  { id: 'star_constellation', label: '雙星軌道' },
];

export function MemoirCoverCrestSvg({
  iconId,
  size = 38,
}: {
  iconId: MemoirCoverIconId;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (iconId) {
    case 'sparkle_moon':
      return (
        <svg {...common}>
          <path d="M31 32.5A12.5 12.5 0 0 1 17.5 14a12.5 12.5 0 1 0 17.5 16.5A11.8 11.8 0 0 1 31 32.5Z" />
          <path d="M33 11v6M30 14h6" />
          <path d="M38 20v4M36 22h4" />
        </svg>
      );
    case 'botanical_leaf':
      return (
        <svg {...common}>
          <path d="M12 38C15 24 23 14 36 10c-2 13-10 22-24 28Z" />
          <path d="M12 38C18 30 25 22 33 14" />
          <path d="M19 29l-2-6M25 23l-2-5M22 28l6-1" />
        </svg>
      );
    case 'coffee_cup':
      return (
        <svg {...common}>
          <path d="M12 20h19v11a8 8 0 0 1-8 8h-3a8 8 0 0 1-8-8V20Z" />
          <path d="M31 22h4a4 4 0 0 1 0 8h-4" />
          <path d="M17 14c0-2 2-3 2-5M23 14c0-2 2-3 2-5" />
          <path d="M10 39h24" />
        </svg>
      );
    case 'paw_print':
      return (
        <svg {...common}>
          <ellipse cx="15" cy="19" rx="3" ry="4" />
          <ellipse cx="22" cy="14" rx="3" ry="4" />
          <ellipse cx="29" cy="15" rx="3" ry="4" />
          <ellipse cx="34" cy="21" rx="2.8" ry="3.8" />
          <path d="M16 32c0-4.2 3.8-7.5 8-7.5s8 3.3 8 7.5c0 2.6-2 4.5-4.5 4.5-1.5 0-2.5-.6-3.5-.6s-2 .6-3.5.6c-2.5 0-4.5-1.9-4.5-4.5Z" />
        </svg>
      );
    case 'book_ribbon':
      return (
        <svg {...common}>
          <path d="M12 10h21a3 3 0 0 1 3 3v24a2 2 0 0 1-2 2H15a3 3 0 0 1-3-3V10Z" />
          <path d="M12 34a3 3 0 0 1 3-3h21" />
          <path d="M22 10v13l3.5-2.5L29 23V10" />
        </svg>
      );
    case 'sun_flower':
      return (
        <svg {...common}>
          <circle cx="24" cy="24" r="7" />
          <path d="M24 8v5M24 35v5M8 24h5M35 24h5" />
          <path d="M12.7 12.7l3.5 3.5M31.8 31.8l3.5 3.5M35.3 12.7l-3.5 3.5M16.2 31.8l-3.5 3.5" />
        </svg>
      );
    case 'star_constellation':
      return (
        <svg {...common}>
          <circle cx="15" cy="18" r="3.5" />
          <circle cx="33" cy="15" r="2.5" />
          <circle cx="29" cy="32" r="4" />
          <path d="M18.2 17.5L30.5 15.4M32.2 17.5L29.8 28M17.5 20.8L26.2 29.4" />
        </svg>
      );
    case 'calendar_heart':
    default:
      return (
        <svg {...common}>
          <rect x="8" y="10" width="32" height="30" rx="6" />
          <path d="M16 6v8M32 6v8M8 19h32" />
          <path d="M24 33c-3.2-2.2-6-4.5-6-7.3 0-1.9 1.4-3.2 3.1-3.2 1.2 0 2.2.7 2.9 1.7.7-1 1.7-1.7 2.9-1.7 1.7 0 3.1 1.3 3.1 3.2 0 2.8-2.8 5.1-6 7.3Z" />
        </svg>
      );
  }
}
