// The monster "+ New monster" just made, handed to the map editor once: the map opens with that
// slot as its brush in monster mode, so placing it takes no slot hunting. Editor state only; no file changes.
// An Undo that empties the slot drops the note, and a slot found unused when a map takes it is never offered.
import { normalize } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';

const newest = new WeakMap<object, { file: string; slot: number }>();

type Slots = readonly { readonly used: number }[];

export function noteNewestMonster(project: object, file: string, slot: number): void {
  newest.set(project, { file: normalize(file), slot });
}

/** Drops the note when its slot in this monster file is unused again (an Undo took the monster back). */
export function forgetUnusedNewestMonster(project: object, file: string, mons: Slots): void {
  const monster = newest.get(project);
  if (monster && monster.file === normalize(file) && !mons[monster.slot]?.used) newest.delete(project);
}

/** Only a map using the same monster file can take the slot, and only while the slot still holds a monster. */
export function takeNewestMonster(project: object, file: string, mons: Slots): number | undefined {
  const monster = newest.get(project);
  if (!monster || monster.file !== normalize(file)) return undefined;
  newest.delete(project);
  return mons[monster.slot]?.used ? monster.slot : undefined;
}
