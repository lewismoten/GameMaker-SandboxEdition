// Save recognition stays available offline without downloading the reward's names or artwork.
import { idHash } from '../project/secretGames';
import { savesHold } from './eggState';

export const bonusDetectors = { rotten: { block: 4 }, faberge: { block: 5 } } as const;

export function bonusKeysInSave(game: string, files: Record<string, Uint8Array>): string[] {
  if (idHash(game) !== 0x3cb23e5f) return [];
  return Object.entries(bonusDetectors)
    .filter(([, detect]) => savesHold(files, detect))
    .map(([key]) => `${game}/${key}`);
}
