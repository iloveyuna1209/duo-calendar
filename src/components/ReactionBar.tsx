import { SmilePlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ItemReaction, ReactionCode, ReactionTargetType } from '../core/models';
import { REACTION_LIBRARY, ReactionSvg } from './ReactionSvgLibrary';

interface ReactionBarProps {
  targetType: ReactionTargetType;
  targetId: string;
  reactions: readonly ItemReaction[];
  myUserId: string;
  userNames: Record<string, string>;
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
  userNames,
  canReact,
  onToggleReaction,
  compact = false,
}: ReactionBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openTooltipCode, setOpenTooltipCode] = useState<ReactionCode | null>(null);
  const [busyCode, setBusyCode] = useState<ReactionCode | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen && !openTooltipCode) return;
    const onOutside = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
        setOpenTooltipCode(null);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [pickerOpen, openTooltipCode]);

  const grouped = useMemo(() => {
    const map = new Map<
      ReactionCode,
      { code: ReactionCode; count: number; mine: boolean; userIds: string[] }
    >();
    for (const r of reactions) {
      if (r.target_type !== targetType || r.target_id !== targetId) continue;
      const cur = map.get(r.reaction_code) ?? {
        code: r.reaction_code,
        count: 0,
        mine: false,
        userIds: [],
      };
      cur.count += 1;
      if (!cur.userIds.includes(r.user_id)) cur.userIds.push(r.user_id);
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
    setOpenTooltipCode(null);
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
        const senderLabel = g.userIds.map((uid) => userNames[uid] || '夥伴').join('、');
        const tooltipVisible = openTooltipCode === g.code;

        return (
          <div key={g.code} className="reaction-pill-wrap">
            {tooltipVisible && (
              <div className="reaction-sender-tooltip" role="tooltip">
                <span>{senderLabel}</span>
                {canReact && g.mine && (
                  <button
                    type="button"
                    className="reaction-tooltip-remove"
                    aria-label="收回表情"
                    title="收回表情"
                    disabled={busyCode !== null}
                    onClick={() => handleSelect(g.code)}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              className={`reaction-pill ${g.mine ? 'mine' : ''} ${tooltipVisible ? 'active-tip' : ''}`}
              title={`${meta?.label ?? g.code} · ${senderLabel}`}
              aria-label={`${meta?.label ?? g.code}，由 ${senderLabel} 傳送`}
              aria-expanded={tooltipVisible}
              onClick={() => {
                setPickerOpen(false);
                setOpenTooltipCode((prev) => (prev === g.code ? null : g.code));
              }}
            >
              <ReactionSvg code={g.code} size={compact ? 15 : 16} />
              {g.count > 1 && <span className="reaction-count">{g.count}</span>}
            </button>
          </div>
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
            onClick={() => {
              setOpenTooltipCode(null);
              setPickerOpen((v) => !v);
            }}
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
