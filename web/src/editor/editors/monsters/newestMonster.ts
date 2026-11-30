// The monster "+ New monster" just made, handed to the map editor once: the map opens with that
// slot as its brush in monster mode, so placing it takes no slot hunting. Editor state only; no file changes.
import { normalize } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';

const newest = new WeakMap<object, { file: string; slot: number }>();

export function noteNewestMonster(project: object, file: string, slot: number): void {
  newest.set(project, { file: normalize(file), slot });
}

/** Only a map using the same monster file can take the slot. */
export function takeNewestMonster(project: object, file: string): number | undefined {
  const monster = newest.get(project);
  if (!monster || monster.file !== normalize(file)) return undefined;
  newest.delete(project);
  return monster.slot;
}
