export type TCoopPlayer = Pick<API.TEntity, 'id' | 'name' | 'ctype' | 's'>;

export type TCoopBoss = {
  id: string;
  name: string;
  /** highest first; `share` is 0 to 1 */
  players: { name: string; ctype?: string; value: number; share: number }[];
};

/**
 * Who earned what on each cooperative boss in sight, by enhance-comm-ui's two measures.
 * v1: plain share of the points. v2: the server's reward share (issue_monster_awards).
 * Only players in sight are known, so shares run high while others fight out of view.
 */
export const coopShares = (
  entities: API.TEntity[],
  self: TCoopPlayer,
  isV2: boolean,
): TCoopBoss[] =>
  entities
    .filter((entity) => entity.mtype)
    .map((boss) => {
      const players = [self, ...entities.filter((entity) => entity.id !== self.id)]
        .filter(({ s }) => s?.coop?.p > 0 && String(s?.coop?.id) === String(boss.id))
        .map(({ id, name, ctype, s }) => ({
          name: name ?? id,
          ctype,
          value: isV2 ? s!.coop!.p ** 0.65 : (s!.coop!.p as number),
        }))
        .sort((a, b) => b.value - a.value);
      const total = players.reduce((sum, { value }) => sum + value, isV2 ? 0.1 : 0);
      return {
        id: boss.id,
        name: boss.name ?? boss.mtype!,
        players: players.map((player) => ({ ...player, share: player.value / total })),
      };
    })
    .filter(({ players }) => players.length);
