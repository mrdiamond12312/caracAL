import React, { useLayoutEffect, useRef } from 'react';

import { CardLines, HoverCard } from '@/components/HoverCard';
import { useHover } from '@/hooks/useHover';
import { formatDurationCompact, formatTime, syncEndsAt } from '@/lib/ecu/lib/format';
import { EffectRing, syncRing } from '@/lib/ecu/ui/chrome/effectRing';
import {
  BuiltEffect,
  buildEntityEffects,
  effectBadgeText,
  stabilizeEffectOrder,
} from '@/lib/ecu/ui/chrome/effectsModel';
import { buildEffectTipModel } from '@/lib/ecu/ui/chrome/effectTooltip';
import { useLeavingEffects } from '@/lib/ecu/ui/hooks/useLeavingEffects';
import { effectIconUrl } from '@/utils/sprites';

export type TEffectsRowProps = {
  id: string;
  conditions?: API.TConditions;
  isMonster?: boolean;
  /** px of the art, the ring adds 8 */
  size?: number;
  /** names and time left beside the icons, for cards the mouse cannot reach into */
  isDetailed?: boolean;
  className?: string;
};

type TEffectProps = {
  effect: BuiltEffect;
  entity: { id: string; s?: API.TConditions };
  size: number;
  isLeaving: boolean;
  isDetailed?: boolean;
};

const KIND_COLOR = { Skill: '#35e04a', Buff: '#35e04a', Aura: '#35e04a', Debuff: '#ff4f6d' };

/** What an effect does, who cast it and how long it lasts, as ECU's tooltip tells it */
const EffectDetails: React.FC<Pick<TEffectProps, 'effect' | 'entity'>> = ({ effect, entity }) => {
  const tip = buildEffectTipModel(effect, entity, effect.ms);
  return (
    <>
      <div style={{ color: KIND_COLOR[tip.kind] }}>{tip.kind}</div>
      <CardLines
        lines={[
          ...tip.stats,
          ...(tip.from ? [{ label: 'From', value: tip.from }] : []),
          ...(tip.stacks ? [{ label: 'Stacks', value: tip.stacks }] : []),
          ...(tip.target ? [{ label: 'Target', value: tip.target.name }] : []),
          ...(tip.charges ? [{ label: 'Kills left', value: tip.charges }] : []),
          ...(tip.remainingMs
            ? [{ label: 'Remaining', value: formatTime(tip.remainingMs / 1000) }]
            : []),
        ]}
      />
      {tip.explanation && (
        <div className="mt-1 text-caption text-neutral-400">{tip.explanation}</div>
      )}
    </>
  );
};

/** ECU's Cow Retro effect: a round tile in a ring that runs out, an arrow up or down */
const Effect: React.FC<TEffectProps> = ({ effect, entity, size, isLeaving, isDetailed }) => {
  const [hoverAt, hoverHandlers] = useHover();
  const tileRef = useRef<HTMLSpanElement>(null);
  const clock = useRef({ endsAt: 0, lastMs: 0, full: 0, ring: null as EffectRing | null });

  // every beat repeats the time left, and only a moved end restarts the ring
  useLayoutEffect(() => {
    const now = Date.now();
    const { current } = clock;
    current.endsAt = syncEndsAt(current.endsAt, effect.ms, now, current.lastMs);
    current.lastMs = effect.ms ?? 0;
    const remaining = Math.max(0, current.endsAt - now);
    current.full = Math.max(effect.duration ?? 0, current.full, remaining);
    const left = current.endsAt ? (remaining / current.full).toFixed(2) : '1';
    tileRef.current!.style.setProperty('--fx-left', left);
    if (document.documentElement.hasAttribute('data-low-performance')) {
      current.ring?.animation?.cancel();
      current.ring = null;
    } else current.ring = syncRing(tileRef.current!, current.ring, current.endsAt, current.full);
  });

  const name = effect.name ?? effect.id;
  const badge = effectBadgeText(effect);
  const url = effectIconUrl(effect.skin);
  return (
    <span
      {...hoverHandlers}
      className={`fx-icon ${effect.debuff ? 'is-debuff' : ''} ${isLeaving ? 'is-leaving' : ''}`}
      style={{ '--fx-size': `${size}px` } as React.CSSProperties}
    >
      <span ref={tileRef} className="fx-icon__tile">
        {url && <img src={url} alt={name} className="fx-icon__art" />}
        {badge && <span className="fx-icon__badge">{badge}</span>}
      </span>
      {isDetailed && (
        <span className="ml-2 text-caption">
          {name}
          {effect.ms ? (
            <span className="text-neutral-400"> {formatDurationCompact(effect.ms / 1000)}</span>
          ) : null}
        </span>
      )}
      {hoverAt && !isLeaving && (
        <HoverCard at={hoverAt} title={name}>
          <EffectDetails effect={effect} entity={entity} />
        </HoverCard>
      )}
    </span>
  );
};

/** Buffs and debuffs from an entity's live conditions, oldest first */
export const EffectsRow: React.FC<TEffectsRowProps> = ({
  id,
  conditions,
  isMonster,
  size = 18,
  isDetailed,
  className = '',
}) => {
  const order = useRef<string[]>([]);
  const entity = { id, type: isMonster ? 'monster' : 'character', s: conditions };
  const { effects, orderIds } = stabilizeEffectOrder(
    // the attack penalty comes and goes with every hit, which would keep the row jumping
    buildEntityEffects(entity).filter((effect) => effect.id !== 'penalty_cd'),
    order.current,
  );
  order.current = orderIds;
  const shown = useLeavingEffects(effects);
  if (!shown.length) return null;
  return (
    <div
      className={`flex ${
        isDetailed ? 'flex-col items-start gap-1.5' : 'flex-wrap gap-1.5'
      } ${className}`}
    >
      {shown.map(({ effect, leftAt }) => (
        <Effect
          key={effect.id}
          effect={effect}
          entity={entity}
          size={size}
          isLeaving={leftAt !== undefined}
          isDetailed={isDetailed}
        />
      ))}
    </div>
  );
};
