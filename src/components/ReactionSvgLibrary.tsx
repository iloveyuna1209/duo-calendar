import type { ReactionCode } from '../core/models';

export interface ReactionAssetMeta {
  code: ReactionCode;
  label: string;
}

/**
 * Curated colorful hand-drawn SVG reaction library (zero emoji).
 * Styled with warm low-saturation pastel fills and crisp ink outlines matching DuoCalendar.
 */
export const REACTION_LIBRARY: readonly ReactionAssetMeta[] = [
  { code: 'heart', label: '愛心' },
  { code: 'hug', label: '抱抱' },
  { code: 'clap', label: '拍拍手' },
  { code: 'sparkle', label: '超棒' },
  { code: 'laugh', label: '大笑' },
  { code: 'fire', label: '太強了' },
  { code: 'cry', label: '秀秀' },
  { code: 'thumbs_up', label: '讚' },
] as const;

export function ReactionSvg({
  code,
  size = 18,
}: {
  code: ReactionCode | string;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 28 28',
    fill: 'none',
    'aria-hidden': true as const,
    style: { flexShrink: 0, display: 'block' },
  };

  switch (code) {
    case 'heart':
      return (
        <svg {...common}>
          <path
            d="M14 23.2C8.8 19.6 4.5 15.8 4.5 10.9C4.5 7.7 7 5.3 9.9 5.3C11.8 5.3 13.3 6.3 14 7.8C14.7 6.3 16.2 5.3 18.1 5.3C21 5.3 23.5 7.7 23.5 10.9C23.5 15.8 19.2 19.6 14 23.2Z"
            fill="#F27D83"
            stroke="#3A2324"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M8.6 9.6C9.1 8.4 10.1 7.9 11.1 8.1"
            stroke="#FFF4F4"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'hug':
      return (
        <svg {...common}>
          <circle
            cx="14"
            cy="13.5"
            r="8.8"
            fill="#FCDCA6"
            stroke="#3A2A1D"
            strokeWidth="1.7"
          />
          <ellipse cx="9.6" cy="14.5" rx="2" ry="1.2" fill="#F4A3A8" />
          <ellipse cx="18.4" cy="14.5" rx="2" ry="1.2" fill="#F4A3A8" />
          <path
            d="M9.8 11.8C10.3 11 11.2 11 11.7 11.8M16.3 11.8C16.8 11 17.7 11 18.2 11.8"
            stroke="#3A2A1D"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M11.6 15.3C12.3 16.4 15.7 16.4 16.4 15.3"
            stroke="#3A2A1D"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M6.4 18.4C5 16.8 5.4 14.8 7.3 15.1C8.8 15.4 9.7 17.5 10.4 19.3C9 20.1 7.5 19.7 6.4 18.4Z"
            fill="#F7C47C"
            stroke="#3A2A1D"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M21.6 18.4C23 16.8 22.6 14.8 20.7 15.1C19.2 15.4 18.3 17.5 17.6 19.3C19 20.1 20.5 19.7 21.6 18.4Z"
            fill="#F7C47C"
            stroke="#3A2A1D"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'clap':
      return (
        <svg {...common}>
          <path
            d="M7.5 5.4L8.6 7.8M12.2 3.8L12.5 6.4M4.8 9.2L7.1 10.2"
            stroke="#E8A23E"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M10.4 11.4L14.2 7.5C15 6.7 16.2 6.8 16.8 7.6L19.6 11.4C21.1 13.4 20.8 16.3 18.9 18L15.8 20.7C13.8 22.4 10.8 22.2 9.1 20.2L7.7 18.6C6.4 17.1 6.6 14.8 8 13.5L10.4 11.4Z"
            fill="#FCE2AC"
            stroke="#3A2A1D"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12.8 12.6L17.4 8.2C18.2 7.4 19.5 7.5 20.1 8.4L22.3 11.9C23.5 13.9 23.1 16.6 21.3 18.2L18.4 20.8C16.5 22.5 13.6 22.4 11.9 20.5L10.8 19.2C9.5 17.7 9.7 15.5 11.1 14.2L12.8 12.6Z"
            fill="#F9C97E"
            stroke="#3A2A1D"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'sparkle':
      return (
        <svg {...common}>
          <path
            d="M13.5 4.2L15.8 10.4L22 12.7L15.8 15L13.5 21.2L11.2 15L5 12.7L11.2 10.4L13.5 4.2Z"
            fill="#FAD46B"
            stroke="#3A2B18"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M21.4 16.8L22.4 19.3L24.9 20.3L22.4 21.3L21.4 23.8L20.4 21.3L17.9 20.3L20.4 19.3L21.4 16.8Z"
            fill="#F5A6B5"
            stroke="#3A2328"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cx="7.4" cy="6.6" r="1.5" fill="#9ED3B6" stroke="#2B3A32" strokeWidth="1.2" />
        </svg>
      );

    case 'laugh':
      return (
        <svg {...common}>
          <circle
            cx="14"
            cy="14"
            r="9.4"
            fill="#FDE38A"
            stroke="#3A2A18"
            strokeWidth="1.7"
          />
          <ellipse cx="8.8" cy="14.9" rx="1.9" ry="1.1" fill="#F59AA0" />
          <ellipse cx="19.2" cy="14.9" rx="1.9" ry="1.1" fill="#F59AA0" />
          <path
            d="M8.8 12.2C9.6 10.8 10.9 10.8 11.7 12.2M16.3 12.2C17.1 10.8 18.4 10.8 19.2 12.2"
            stroke="#3A2A18"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M10.2 15.6H17.8C17.6 18.4 16 20 14 20C12 20 10.4 18.4 10.2 15.6Z"
            fill="#EA6D72"
            stroke="#3A2A18"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'fire':
      return (
        <svg {...common}>
          <path
            d="M14.6 4.2C16.2 7.5 19.7 9.4 20.6 13.5C21.3 16.9 19.5 22.8 14 23.2C8.9 23.5 6.4 19.2 7.2 14.7C7.7 12 9.4 10.1 10.5 8.8C10.5 10.4 11.3 11.4 12.1 11.6C11.9 9.1 12.8 6.4 14.6 4.2Z"
            fill="#F48256"
            stroke="#3A2218"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M14.2 13C15.5 15 16.7 16.5 16.6 18.6C16.5 20.4 15.4 21.7 13.9 21.7C12.3 21.7 11.2 20.3 11.4 18.4C11.5 16.7 12.9 15.1 14.2 13Z"
            fill="#FCE07A"
          />
        </svg>
      );

    case 'cry':
      return (
        <svg {...common}>
          <circle
            cx="14"
            cy="14"
            r="9.2"
            fill="#DCEBF8"
            stroke="#273747"
            strokeWidth="1.7"
          />
          <circle cx="10.4" cy="12.8" r="1.2" fill="#273747" />
          <circle cx="17.6" cy="12.8" r="1.2" fill="#273747" />
          <path
            d="M11.6 17.5C12.5 16.5 15.5 16.5 16.4 17.5"
            stroke="#273747"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M9.6 15.1C9.6 15.1 8.1 17.2 8.1 18.2C8.1 19 8.8 19.7 9.6 19.7C10.4 19.7 11.1 19 11.1 18.2C11.1 17.2 9.6 15.1 9.6 15.1Z"
            fill="#6FB3EA"
            stroke="#273747"
            strokeWidth="1.2"
          />
          <path
            d="M18.4 15.1C18.4 15.1 16.9 17.2 16.9 18.2C16.9 19 17.6 19.7 18.4 19.7C19.2 19.7 19.9 19 19.9 18.2C19.9 17.2 18.4 15.1 18.4 15.1Z"
            fill="#6FB3EA"
            stroke="#273747"
            strokeWidth="1.2"
          />
        </svg>
      );

    case 'thumbs_up':
    default:
      return (
        <svg {...common}>
          <rect
            x="4.8"
            y="12.6"
            width="4.4"
            height="9.4"
            rx="1.6"
            fill="#8DC5A6"
            stroke="#25382E"
            strokeWidth="1.6"
          />
          <path
            d="M9.2 13.4L12.6 6.6C13.1 5.6 14.5 5.4 15.3 6.2C15.9 6.8 16.1 7.8 15.8 8.7L14.8 11.4H20.2C21.6 11.4 22.6 12.6 22.4 14L21.4 19.6C21.2 21 20 22 18.6 22H9.2V13.4Z"
            fill="#FBE2B4"
            stroke="#25382E"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
