import React, { useState } from 'react';
import { createPortal } from 'react-dom';

import { EQUIPMENT_LAYOUT } from '@/const/live';
import { itemGrade, itemLines, itemTitle, levelColor, levelLabel } from '@/utils/itemInfo';
import { iconStyle, itemIconStyle } from '@/utils/sprites';

export type TItemCellProps = {
  item?: API.TItem;
  /** silhouette shown while the slot is empty */
  shade?: string;
  shadeOpacity?: number;
  /** small cells for watching gear next to the HUD */
  isCompact?: boolean;
  /** stretch to the grid column instead of a fixed 48px */
  isFluid?: boolean;
  /** dimmed by a search that it doesn't match */
  isDimmed?: boolean;
  /** ringed as a search match */
  isMatch?: boolean;
};

/** html.js item_container's light border: +9 upgrades, +5 compounds, rare grade, specials, boosters */
const isPompous = (item: NonNullable<API.TItem>) => {
  const def = G.items[item.name];
  const level = item.level ?? 0;
  return (
    !!def &&
    ((def.upgrade && level > 8) ||
      (def.compound && level > 4) ||
      def.special ||
      itemGrade(def, level) === 2 ||
      (def.type === 'booster' && level > 0))
  );
};

/** the client's .glow8-10 box shadows on items above +7 */
const LEVEL_GLOW: Record<number, string> = {
  8: '0 0 3px orange',
  9: '0 0 5px #E6434B',
  10: '0 0 7px #ffe000',
};

/** .iqhp / .iqmp: potions show their count in their colour */
const quantityColor = (def: any) =>
  def?.gives?.[0]?.[0] === 'hp' ? '#F37A87' : def?.gives?.[0]?.[0] === 'mp' ? '#66B3F6' : 'white';

/** render_item's card: name, stats in the client's colours, explanation */
const ItemCard: React.FC<{ item: NonNullable<API.TItem>; at: { x: number; y: number } }> = ({
  item,
  at,
}) => {
  const def = G.items[item.name];
  // flips to the cursor's left near the right edge, where the panels are
  const left = at.x > innerWidth / 2;
  return createPortal(
    <div
      className="fixed z-50 max-w-[260px] px-4 py-3 bg-black border-4 border-neutral-500 font-title text-body leading-6 pointer-events-none"
      style={{
        top: Math.min(at.y + 12, innerHeight - 40),
        ...(left ? { right: innerWidth - at.x + 12 } : { left: at.x + 12 }),
      }}
    >
      <div className="inline-block mb-1 border-b-2 border-dashed border-neutral-500 text-[#E4E4E4]">
        {itemTitle(item)}
      </div>
      {itemLines(item).map(({ label, value, color }) => (
        <div key={label}>
          <span style={{ color }}>{label}</span>: {value}
        </div>
      ))}
      {def?.explanation && <div className="mt-1 text-caption text-neutral-400">{def.explanation}</div>}
    </div>,
    document.body,
  );
};

export const ItemCell: React.FC<TItemCellProps> = ({
  item,
  shade,
  shadeOpacity = 0.4,
  isCompact,
  isFluid,
  isDimmed,
  isMatch,
}) => {
  const [hoverAt, setHoverAt] = useState<{ x: number; y: number }>();
  const iconSize = isCompact ? 20 : 40;
  const badge = isCompact ? 'text-[8px] leading-none' : 'text-sm leading-none';
  const def = item && G.items[item.name];
  const level = item?.level ?? 0;
  const pompous = !!item && isPompous(item);
  return (
    <div
      onMouseMove={item ? (event) => setHoverAt({ x: event.clientX, y: event.clientY }) : undefined}
      onMouseLeave={() => setHoverAt(undefined)}
      className={`pointer-events-auto relative flex items-center justify-center bg-black ${
        isCompact
          ? 'w-[24px] h-[24px] border'
          : `${isFluid ? 'w-full aspect-square' : 'w-12 h-12'} border-2`
      } ${pompous ? 'border-[#C5C5C5]' : 'border-neutral-600'} ${isDimmed ? 'opacity-20' : ''} ${
        isMatch ? 'outline outline-2 outline-hud-accent z-10' : ''
      }`}
      style={level > 7 ? { boxShadow: LEVEL_GLOW[Math.min(level, 10)] } : undefined}
    >
      {item ? (
        <>
          <div style={itemIconStyle(item, iconSize)} />
          {(item.q ?? 1) > 1 && (
            <span
              className={`absolute bottom-0 right-0.5 font-title ${badge}`}
              style={{ color: quantityColor(def) }}
            >
              {item.q}
            </span>
          )}
          {!!level && def && (
            <span
              className={`absolute bottom-0 left-0.5 font-title ${badge}`}
              style={{ color: levelColor(def, level, pompous) }}
            >
              {levelLabel(def, level)}
            </span>
          )}
          {hoverAt && <ItemCard item={item} at={hoverAt} />}
        </>
      ) : (
        shade && <div style={{ ...iconStyle(shade, iconSize), opacity: shadeOpacity }} />
      )}
    </div>
  );
};

export type TItemGridProps = {
  items: (API.TItem | undefined)[];
  /** a search: matching items are ringed, the rest dimmed */
  isMatch?: (item: NonNullable<API.TItem>) => boolean;
};

/** Item icons as the game shows them, with quantity and upgrade level */
export const ItemGrid: React.FC<TItemGridProps> = ({ items, isMatch }) => (
  <div className="grid grid-cols-7 gap-1 w-full">
    {items.map((item, index) => {
      const match = isMatch && (item ? isMatch(item) : false);
      return (
        <ItemCell
          key={index}
          item={item}
          isFluid
          isMatch={match}
          isDimmed={!!isMatch && !match}
        />
      );
    })}
  </div>
);

export type TEquipmentGridProps = {
  slots: Record<string, API.TItem>;
  isCompact?: boolean;
};

/** Equipped items in the client's character-sheet layout */
export const EquipmentGrid: React.FC<TEquipmentGridProps> = ({ slots, isCompact }) => (
  <div className={`grid grid-cols-4 w-max ${isCompact ? 'gap-px' : 'gap-1 mx-auto'}`}>
    {EQUIPMENT_LAYOUT.map(([slot, shade, opacity]) => (
      <ItemCell
        key={slot}
        item={slots[slot]}
        shade={shade}
        shadeOpacity={opacity}
        isCompact={isCompact}
      />
    ))}
  </div>
);
