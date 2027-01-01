import {
  Angry,
  BookOpen,
  CircleCheck,
  Clock,
  Cloud,
  CloudRain,
  Frown,
  Heart,
  Leaf,
  Moon,
  PartyPopper,
  Smile,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import type { MoodCode, UserStatusCode } from '../core/models';

export function StatusIcon({
  code,
  size = 14,
}: {
  code?: UserStatusCode | string | null;
  size?: number;
}) {
  switch (code) {
    case 'free':
      return <CircleCheck size={size} strokeWidth={2.2} style={{ color: '#3E8E5A', flexShrink: 0 }} />;
    case 'busy':
      return <Clock size={size} strokeWidth={2.2} style={{ color: '#C7524A', flexShrink: 0 }} />;
    case 'event':
      return <PartyPopper size={size} strokeWidth={2.1} style={{ color: '#D47B34', flexShrink: 0 }} />;
    case 'studying':
      return <BookOpen size={size} strokeWidth={2.1} style={{ color: '#4B6FA5', flexShrink: 0 }} />;
    case 'resting':
      return <Moon size={size} strokeWidth={2.1} style={{ color: '#6C5FA7', flexShrink: 0 }} />;
    case 'custom':
    default:
      return <Sparkles size={size} strokeWidth={2.1} style={{ color: '#C98A2E', flexShrink: 0 }} />;
  }
}

export function MoodIcon({
  code,
  size = 15,
}: {
  code?: MoodCode | string | null;
  size?: number;
}) {
  switch (code) {
    case 'warm':
      return <Sun size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'happy':
      return <Smile size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'blissful':
      return <Heart size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'calm':
      return <Leaf size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'excited':
      return <Star size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'tired':
      return <Cloud size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'stressed':
      return <CloudRain size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'down':
      return <Frown size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    case 'angry':
      return <Angry size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
    default:
      return <Sparkles size={size} strokeWidth={2.1} style={{ flexShrink: 0 }} />;
  }
}

/** Custom hand-drawn ribbon/book emblem SVG */
export function HandDrawnHeartSvg({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M12 20.2c-4.2-2.9-8.5-6.1-8.5-10.3 0-2.7 2-4.7 4.4-4.7 1.7 0 3.2.9 4.1 2.3.9-1.4 2.4-2.3 4.1-2.3 2.4 0 4.4 2 4.4 4.7 0 4.2-4.3 7.4-8.5 10.3Z" />
    </svg>
  );
}
