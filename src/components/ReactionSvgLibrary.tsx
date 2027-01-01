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
  { code: 'happy', label: '開心' },
  { code: 'laugh', label: '笑到彎腰' },
  { code: 'fire', label: '太強了' },
  { code: 'cry', label: '感動哭' },
  { code: 'sad', label: '沮喪' },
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

    // 🤗 Hugging face: warm smiling face with rosy cheeks & two open outstretched hands
    case 'hug':
      return (
        <svg {...common}>
          <circle
            cx="14"
            cy="12.6"
            r="8.7"
            fill="#FDE07E"
            stroke="#3A2A18"
            strokeWidth="1.65"
          />
          <ellipse cx="9.1" cy="13.2" rx="1.85" ry="1.15" fill="#F59BA1" />
          <ellipse cx="18.9" cy="13.2" rx="1.85" ry="1.15" fill="#F59BA1" />
          <path
            d="M9.6 10.8C10.2 9.5 11.4 9.5 12 10.8M16 10.8C16.6 9.5 17.8 9.5 18.4 10.8"
            stroke="#3A2A18"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M11.3 13.7C12.3 15.1 15.7 15.1 16.7 13.7"
            stroke="#3A2A18"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Left outstretched open hand */}
          <path
            d="M4.2 17.4C3.5 16.2 4.3 15.1 5.3 15.8L6.1 16.4L5.6 14.9C5.3 13.9 6.5 13.4 7.1 14.4L7.7 15.6L7.7 14.2C7.7 13.2 8.9 13.1 9.2 14.2L9.5 15.8L10.3 15.1C11 14.5 11.9 15.4 11.2 16.3L9.9 18.2C9.5 19.6 8.3 21.4 6.6 21.3C5.1 21.2 4.7 19.1 4.2 17.4Z"
            fill="#F9C66D"
            stroke="#3A2A18"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Right outstretched open hand */}
          <path
            d="M23.8 17.4C24.5 16.2 23.7 15.1 22.7 15.8L21.9 16.4L22.4 14.9C22.7 13.9 21.5 13.4 20.9 14.4L20.3 15.6L20.3 14.2C20.3 13.2 19.1 13.1 18.8 14.2L18.5 15.8L17.7 15.1C17 14.5 16.1 15.4 16.8 16.3L18.1 18.2C18.5 19.6 19.7 21.4 21.4 21.3C22.9 21.2 23.3 19.1 23.8 17.4Z"
            fill="#F9C66D"
            stroke="#3A2A18"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 👏 Clapping hands: two angled hands clapping together with impact rays
    case 'clap':
      return (
        <svg {...common}>
          {/* Clap motion rays */}
          <path
            d="M6.2 6.8L8.2 8.2M9.2 4.1L10.1 6.5M4.5 10.6L6.9 10.9"
            stroke="#E79C33"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          {/* Back clapping hand */}
          <path
            d="M9.6 12.6L12.7 8.4C13.3 7.5 14.5 7.6 14.8 8.6L15.4 10.6L17.2 8.7C18 7.9 19.2 8.6 18.7 9.7L17.4 12.4L19.4 10.8C20.2 10.2 21.2 11 20.6 11.9L18.2 15.6C16.8 17.7 14.5 19.7 12.1 19.8C10 19.9 8.1 18.3 8 16.2C7.9 14.8 8.7 13.7 9.6 12.6Z"
            fill="#FCE2A6"
            stroke="#3A2A18"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Front clapping hand */}
          <path
            d="M11.6 14.4L14.5 10.2C15.1 9.3 16.3 9.5 16.5 10.5L16.7 12.4L18.8 10.3C19.6 9.5 20.7 10.3 20.1 11.3L18.3 14L20.9 11.7C21.7 11 22.7 11.9 22 12.8L19.7 15.6L21.9 13.9C22.6 13.4 23.4 14.2 22.8 15L19.4 19.6C17.9 21.6 15.3 22.5 13 21.8C10.7 21.1 9.5 18.9 10.2 16.6C10.5 15.7 11 15.1 11.6 14.4Z"
            fill="#F8C670"
            stroke="#3A2A18"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Subtle palm crease */}
          <path
            d="M14.2 17.5C15.2 17.1 16.3 16.4 17 15.5"
            stroke="#3A2A18"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.55"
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

    // 開心 (uses the previous smiling-laugh icon)
    case 'happy':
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

    // 🤣 Rolling on the floor laughing: tilted yellow face, > < eyes, wide open mouth w/ teeth, shooting blue tears
    case 'laugh':
      return (
        <svg {...common}>
          <g transform="rotate(20 14 14)">
            <circle
              cx="14"
              cy="14"
              r="8.4"
              fill="#FDE07B"
              stroke="#3A2A18"
              strokeWidth="1.65"
            />
            {/* Squinting > < eyes */}
            <path
              d="M8.8 10.4L12.1 12L8.8 13.4M19.2 10.4L15.9 12L19.2 13.4"
              stroke="#3A2A18"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Wide open ROFL mouth + upper teeth */}
            <path
              d="M9.6 15.1H18.4C18.2 18.4 16.4 20.1 14 20.1C11.6 20.1 9.8 18.4 9.6 15.1Z"
              fill="#E2636B"
              stroke="#3A2A18"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <path d="M10.3 15.5H17.7V16.9H10.3Z" fill="#FFFDF8" />
            {/* Shooting tears from both eye corners */}
            <path
              d="M7.6 13.3C5.6 13.4 3.5 14.3 3.2 15.8C3 16.9 4 17.8 5.1 17.5C6.5 17.1 7.2 15.1 7.6 13.3Z"
              fill="#62B8F6"
              stroke="#263B52"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M20.4 13.3C22.4 13.4 24.5 14.3 24.8 15.8C25 16.9 24 17.8 22.9 17.5C21.5 17.1 20.8 15.1 20.4 13.3Z"
              fill="#62B8F6"
              stroke="#263B52"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>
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

    // 🥹 Face holding back tears: warm yellow face, big glossy watery puppy eyes, shimmering lower tears, soft touched smile
    case 'cry':
      return (
        <svg {...common}>
          <circle
            cx="14"
            cy="14"
            r="9.2"
            fill="#FDE182"
            stroke="#3A2A18"
            strokeWidth="1.65"
          />
          {/* Soft upturned touched eyebrows */}
          <path
            d="M8.3 9.7C9.4 9.5 10.5 8.9 11.3 8.1M19.7 9.7C18.6 9.5 17.5 8.9 16.7 8.1"
            stroke="#3A2A18"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
          {/* Soft blush */}
          <ellipse cx="7.9" cy="15.8" rx="1.5" ry="0.95" fill="#F4A0A7" opacity="0.8" />
          <ellipse cx="20.1" cy="15.8" rx="1.5" ry="0.95" fill="#F4A0A7" opacity="0.8" />
          {/* Big glossy puppy eyes */}
          <circle cx="10.4" cy="13.2" r="2.6" fill="#2E221B" />
          <circle cx="17.6" cy="13.2" r="2.6" fill="#2E221B" />
          {/* Bright eye sparkle highlights */}
          <circle cx="9.6" cy="12.2" r="0.95" fill="#FFFFFF" />
          <circle cx="11.2" cy="13.8" r="0.45" fill="#FFFFFF" />
          <circle cx="16.8" cy="12.2" r="0.95" fill="#FFFFFF" />
          <circle cx="18.4" cy="13.8" r="0.45" fill="#FFFFFF" />
          {/* Welling translucent watery tears along bottom eyelid */}
          <path
            d="M7.9 14.3C8.5 15.9 10.1 16.5 11.6 16C12.3 15.7 12.8 15.1 12.9 14.4C11.5 15.1 9.5 15.1 7.9 14.3Z"
            fill="#7CC7FA"
            stroke="#3B6D96"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d="M20.1 14.3C19.5 15.9 17.9 16.5 16.4 16C15.7 15.7 15.2 15.1 15.1 14.4C16.5 15.1 18.5 15.1 20.1 14.3Z"
            fill="#7CC7FA"
            stroke="#3B6D96"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Small shimmering white dot on tear rim */}
          <circle cx="9.6" cy="15.4" r="0.45" fill="#FFFFFF" />
          <circle cx="18.4" cy="15.4" r="0.45" fill="#FFFFFF" />
          {/* Gentle touched slight smile */}
          <path
            d="M11.8 18.2C12.7 19.1 15.3 19.1 16.2 18.2"
            stroke="#3A2A18"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
        </svg>
      );

    // 沮喪 (uses the previous blue crying-face icon)
    case 'sad':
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
