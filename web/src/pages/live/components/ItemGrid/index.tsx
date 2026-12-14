import React from 'react';

import { EQUIPMENT_LAYOUT } from '@/const/live';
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
};

/** The client's light border for +9 upgrades, +5 compounds and boosters with a level */
const isPompous = (item: NonNullable<API.TItem>) => {
  const def = G.items[item.name];
  const level = item.level ?? 0;
  return (
    !!def &&
    ((def.upgrade && level > 8) ||
      (def.compound && level > 4) ||
      (def.type === 'booster' && level > 0))
  );
};

export const ItemCell: React.FC<TItemCellProps> = ({
  item,
  shade,
  shadeOpacity = 0.4,
  isCompact,
  isFluid,
}) => {
  const iconSize = isCompact ? 20 : 40;
  const badge = isCompact ? 'text-[8px] leading-none' : 'text-sm';
  return (
    <div
      title={
        item
          ? `${G.items[item.name]?.name ?? item.name}${item.level ? ` +${item.level}` : ''}`
          : undefined
      }
      className={`relative flex items-center justify-center bg-black ${
        isCompact
          ? 'w-[24px] h-[24px] border'
          : `${isFluid ? 'w-full aspect-square' : 'w-12 h-12'} border-2`
      } ${item && isPompous(item) ? 'border-[#C5C5C5]' : 'border-neutral-600'}`}
    >
      {item ? (
        <>
          <div style={itemIconStyle(item, iconSize)} />
          {(item.q ?? 1) > 1 && (
            <span className={`absolute bottom-0 right-0.5 font-bold text-neutral-100 ${badge}`}>
              {item.q}
            </span>
          )}
          {!!item.level && (
            <span className={`absolute top-0 left-0.5 font-bold text-hud-accent ${badge}`}>
              +{item.level}
            </span>
          )}
        </>
      ) : (
        shade && <div style={{ ...iconStyle(shade, iconSize), opacity: shadeOpacity }} />
      )}
    </div>
  );
};

export type TItemGridProps = {
  items: (API.TItem | undefined)[];
};

/** Item icons as the game shows them, with quantity and upgrade level */
export const ItemGrid: React.FC<TItemGridProps> = ({ items }) => (
  <div className="grid grid-cols-7 gap-1 w-full">
    {items.map((item, index) => (
      <ItemCell key={index} item={item} isFluid />
    ))}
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
