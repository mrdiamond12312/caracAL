import React, { useEffect, useRef } from 'react';

import { MAP_SCALE } from '@/const/live';
import { directionOf, glowOf } from '@/utils/sprites';

import { drawEntities, drawNames, drawNpcs, readPalette } from './helpers/drawEntities';
import { getMapCanvas } from './helpers/drawMap';
import { createChests } from './helpers/chests';
import { createEcuCombatText, type TAnchor } from './helpers/ecuCombatText';
import { createEmotes } from './helpers/emotes';
import { createFx } from './helpers/fx';
import { createProjectiles } from './helpers/projectiles';
import { createSmoother } from './helpers/smoothing';
import { createStateFx, playSkillFx } from './helpers/skillFx';

export type TMapCanvasProps = {
  /** the newest feed, read every frame without re-rendering React */
  feedRef: React.MutableRefObject<API.TLiveFeed>;
  focus?: string;
};

// theme colors change only when the user picks a theme
const PALETTE_REFRESH_MS = 1000;
// effects still find who was here this recently: news of a cleave can come after its kills
const GONE_MS = 1000;

/**
 * An own character from its beat, plus the arrival markers (teleport, blink motion) only the
 * focused character's view of it carries.
 */
const asEntity = (name: string, beat: API.TBeat, copy?: API.TEntity): API.TEntity => ({
  ...beat,
  id: name,
  name,
  tp: copy?.tp,
  motion: copy?.motion,
});

/**
 * The feed keeps its last 1.5s of events; the sequence number hands each one over once, and only
 * the focused character's copy, since every character on the map sees the same.
 */
const createFreshFilter = <T extends { seq: number; by: string }>() => {
  let lastSeq = 0;
  return (events: T[], focus: string) => {
    const fresh = events.filter((event) => event.seq > lastSeq && event.by === focus);
    for (const event of events) lastSeq = Math.max(lastSeq, event.seq);
    return fresh;
  };
};

/** The focused character's map and surroundings, redrawn every frame from the latest beats */
export const MapCanvas: React.FC<TMapCanvasProps> = ({ feedRef, focus }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const focusRef = useRef(focus);
  focusRef.current = focus;

  useEffect(() => {
    let frameId = 0;
    const combatText = createEcuCombatText();
    const projectiles = createProjectiles();
    const chests = createChests();
    const smoother = createSmoother();
    const fx = createFx();
    const emotes = createEmotes();
    const stateFx = createStateFx(fx, combatText.say);
    const freshHits = createFreshFilter<API.THit>();
    const freshActions = createFreshFilter<API.TAction>();
    const freshTexts = createFreshFilter<API.TText>();
    const freshFx = createFreshFilter<API.TFx>();
    let shownFocus: string | undefined;
    let palette = readPalette();
    let paletteAt = Date.now();
    // everyone drawn lately: a disappear's entity is already gone from this frame
    const recent = new Map<string, { entity: API.TEntity; anchor: TAnchor; at: number }>();
    let drawnAt = 0;
    let shownInstance: string | undefined;

    const render = () => {
      frameId = requestAnimationFrame(render);
      // a frame can still fire after unmount
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d')!;
      if (canvas.width !== innerWidth || canvas.height !== innerHeight)
        (canvas.width = innerWidth), (canvas.height = innerHeight);
      if (Date.now() - paletteAt > PALETTE_REFRESH_MS) (palette = readPalette()), (paletteAt = Date.now());
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = palette.ink;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const { beats, hits, actions, texts, fx: fxEvents } = feedRef.current;
      const focus = focusRef.current;
      const me = focus ? beats[focus] : undefined;
      if (!focus || !me) return;
      if (focus !== shownFocus)
        (shownFocus = focus), combatText.clear(), projectiles.clear(), fx.clear(), emotes.clear(), smoother.clear();
      const camera = smoother.at(focus, me.x, me.y);

      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(
        MAP_SCALE,
        0,
        0,
        MAP_SCALE,
        Math.round(canvas.width / 2 - camera.x * MAP_SCALE),
        Math.round(canvas.height / 2 - camera.y * MAP_SCALE),
      );
      const mapCanvas = getMapCanvas(me.map);
      if (mapCanvas) {
        const geo = G.geometry[me.map];
        ctx.drawImage(mapCanvas, geo.min_x, geo.min_y);
      }
      drawNpcs(ctx, me.map, new Set(me.entities.flatMap(({ npc }) => npc ?? [])));
      chests.draw(ctx, me.map, me.chests);

      // own characters in the same instance replace their copies in the focused one's view
      const own = Object.entries(beats).filter(([, beat]) => beat.in === me.in);
      const ownNames = new Set(own.map(([name]) => name));
      const entities = [
        ...me.entities.filter((entity) => !ownNames.has(entity.id)),
        ...own.map(([name, beat]) =>
          asEntity(name, beat, me.entities.find((entity) => entity.id === name)),
        ),
      ].map((entity) => ({ ...entity, ...smoother.at(entity.id, entity.x, entity.y) }));
      smoother.keep(new Set(entities.map((entity) => entity.id)));

      // new attacks turn and swing their attacker before this frame draws it
      const newActions = freshActions(actions, focus);
      for (const action of newActions) {
        const from = recent.get(action.attacker)?.anchor;
        const to = (action.target && recent.get(action.target)?.anchor) || (action.x !== undefined && action.y !== undefined ? { x: action.x, y: action.y } : undefined);
        if (from && to && action.shield) fx.slam(action.attacker, action.shield, from, to);
        if (from && to) fx.attack(action.attacker, from, to, action.source);
      }

      // whoever left since the last frame fades out where it stood
      if (me.in !== shownInstance) recent.clear(), (shownInstance = me.in);
      const here = new Set(entities.map((entity) => entity.id));
      for (const [id, { entity, anchor, at }] of recent) {
        if (here.has(id) || at !== drawnAt) continue;
        const direction = directionOf(entity.heading ?? entity.angle);
        fx.ghost({ entity, x: anchor.x, y: anchor.y, frame: 1, direction, alpha: 1 });
      }

      const anchors = drawEntities(ctx, entities, palette, fx, emotes);
      emotes.draw(ctx, anchors);
      // never the same twice, or the departed would fade again
      drawnAt = performance.now();
      for (const entity of entities)
        recent.set(entity.id, { entity, anchor: anchors.get(entity.id)!, at: drawnAt });
      for (const [id, { at }] of recent) if (drawnAt - at > GONE_MS) recent.delete(id);
      for (const entity of entities) {
        const anchor = anchors.get(entity.id);
        if (anchor) stateFx(entity, anchor);
      }

      const newHits = freshHits(hits, focus);
      projectiles.ingest(newActions, (id) =>
        glowOf(entities.find((entity) => entity.id === id)?.slots?.mainhand),
      );
      projectiles.land(newHits);
      projectiles.draw(ctx, anchors);
      for (const hit of newHits) {
        if (!hit.id || hit.evade || hit.miss || hit.avoid) continue;
        const s = recent.get(hit.id)?.entity.s;
        const shield = hit.shield_reaction || (s?.mshield ? 'mshield' : s?.aether_shield && 'aether_shield');
        if (shield && !hit.reflect && (hit.damage || hit.mp_damage || hit.shield_reaction))
          fx.shieldHit(hit.id, shield);
        const def = hit.projectile ? G.projectiles[hit.projectile] : undefined;
        if (def?.hit_animation) fx.startAnim(hit.id, def.hit_animation);
        if (hit.heal !== undefined && (hit.source === 'partyheal' || hit.source === 'selfheal'))
          fx.startAnim(hit.id, 'party_heal');
      }
      // the module needs this frame's entities before it can place the new hits on them
      combatText.sync(
        entities.flatMap((entity) => {
          const anchor = anchors.get(entity.id);
          return anchor ? [{ ...entity, anchor }] : [];
        }),
        focus,
        me.target,
      );
      const newFx = freshFx(fxEvents, focus);
      if (newFx.length) {
        const known = [...recent];
        const anchorsById = new Map(known.map(([id, { anchor }]) => [id, anchor]));
        const entitiesById = new Map(known.map(([id, { entity }]) => [id, entity]));
        for (const event of newFx) {
          if (event.event === 'emote' && event.type) {
            const player = entitiesById.get(event.name);
            const direction = directionOf(player?.heading ?? player?.angle);
            emotes.start(event.type, event.name, event.target, direction, event.variation, fx);
          } else playSkillFx(event, anchorsById, fx, combatText.say, entitiesById);
        }
      }
      combatText.ingest(newHits, freshTexts(texts, focus));
      fx.drawMap(ctx);
      combatText.draw(ctx);
      drawNames(ctx, entities, anchors, ownNames, palette);
    };
    render();
    return () => cancelAnimationFrame(frameId);
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" />;
};
