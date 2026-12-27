// Record the scene groups produced by the printable Level Maps for each built game disk.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { levelsOf } from '../src/manual/printables/levelMapLayout';
import { SECRETS, VIEWS } from '../src/manual/printables/levelMetadata';
import { listedRoomHints } from '../src/manual/printables/levelRoomHints';
import { mergeStates } from '../src/manual/printables/levelStates';
import { readDisk } from './levelViewsScan';

export function levelStateGroups(gamesDir: string): Record<string, string> {
  const groups: Record<string, string> = {};
  for (const id of readdirSync(gamesDir).sort()) {
    if (!existsSync(join(gamesDir, id, 'about.json'))) continue;
    const disk = readDisk(join(gamesDir, id, 'disk'));
    if (!disk) throw new Error(`Missing game disk for ${id}. Build the games before recording Level Map groups.`);
    const views = VIEWS[id];
    const levels = levelsOf(disk.game, disk.files, SECRETS[id] ?? {}, views?.maps, views?.unrolled, listedRoomHints(id), views?.courses);
    if (levels.length)
      groups[id] = mergeStates(disk.game, levels)
        .map((l) => l.group.scenes.join('+'))
        .join(' | ');
  }
  return groups;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const groups = levelStateGroups(join(__dirname, '../../games'));
  writeFileSync(join(__dirname, '../src/manual/printables/levelStateGroups.json'), JSON.stringify(groups, null, 2) + '\n');
  console.log(`Recorded Level Map groups for ${Object.keys(groups).length} games.`);
}
