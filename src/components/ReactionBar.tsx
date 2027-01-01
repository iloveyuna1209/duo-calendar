import { SmilePlus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ItemReaction, ReactionCode, ReactionTargetType } from '../core/models';
import { REACTION_LIBRARY, ReactionSvg } from './ReactionSvgLibrary';

interface ReactionBarProps {
  targetType: ReactionTargetType;
  targetId: string;
  reactions: readonly ItemReaction[];
  myUserId: string;
  canReact: boolean;
  onToggleReaction: (
    targetType: ReactionTargetType,
    targetId: string,
    code: ReactionCode,
  ) => Promise<void>;
  compact?: boolean;
}

export function ReactionBar({
  targetType,
  targetId,
  reactions,
  myUserId,
  canReact,
  onToggleReaction,
  compact = false,
}: ReactionBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busyCode, setBusyCode] = useState<ReactionCode | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [pickerOpen]);

  const grouped = useMemo(() => {
    const map = new Map<ReactionCode, { code: ReactionCode; count: number; mine: boolean }>();
    for (const r of reactions) {
      if (r.target_type !== targetType || r.target_id !== targetId) continue;
      const cur = map.get(r.reaction_code) ?? { code: r.reaction_code, count: 0, mine: false };
      cur.count += 1;
      if (r.user_id === myUserId) cur.mine = true;
      map.set(r.reaction_code, cur);
    }
    return Array.from(map.values());
  }, [reactions, targetType, targetId, myUserId]);

  if (!canReact && grouped.length === 0) return null;

  const handleSelect = async (code: ReactionCode) => {
    if (!canReact || busyCode) return;
    setBusyCode(code);
    setPickerOpen(false);
    try {
      await onToggleReaction(targetType, targetId, code);
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`reaction-bar ${compact ? 'reaction-bar-compact' : ''}`}
    >
      {grouped.map((g) => {
        const meta = REACTION_LIBRARY.find((m) => m.code === g.code);
        return (
          <button
            key={g.code}
            type="button"
            className={`reaction-pill ${g.mine ? 'mine' : ''}`}
            disabled={!canReact || busyCode !== null}
            title={meta?.label ?? g.code}
            aria-label={`${meta?.label ?? g.code}（${g.count}）`}
            onClick={() => canReact && handleSelect(g.code)}
          >
            <ReactionSvg code={g.code} size={compact ? 15 : 16} />
            {g.count > 1 && <span className="reaction-count">{g.count}</span>}
          </button>
        );
      })}

      {canReact && (
        <div className="reaction-trigger-wrap">
          <button
            type="button"
            className={`reaction-trigger-btn ${pickerOpen ? 'open' : ''}`}
            aria-label="展開表情選項"
            aria-expanded={pickerOpen}
            title="按個表情"
            onClick={() => setPickerOpen((v) => !v)}
          >
            <SmilePlus size={compact ? 14 : 15} />
          </button>

          {pickerOpen && (
            <div className="reaction-popover" role="menu" aria-label="選擇表情">
              {REACTION_LIBRARY.map((item) => {
                const alreadyMine = grouped.some((g) => g.code === item.code && g.mine);
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="menuitem"
                    className={`reaction-option-btn ${alreadyMine ? 'active' : ''}`}
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => handleSelect(item.code)}
                  >
                    <ReactionSvg code={item.code} size={22} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
