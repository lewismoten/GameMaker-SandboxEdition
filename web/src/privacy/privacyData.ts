// What the Privacy page says this browser keeps, in plain words. The Record types make a new
// backup section (backup/inventory.ts SectionId) or database fail the typecheck or privacy.test.ts
// until it is described here. No DOM.
import { STORES, DATABASES_NOT_BACKED_UP, type SectionId } from '../backup/inventory';

/** Each kind of thing kept in localStorage or IndexedDB, in a sentence. */
export const KEPT: Record<SectionId, string> = {
  projects:
    'Games you made or opened, their files, where each came from, and walkthroughs you kept. The editor remembers where you left off, including map views and copied music tracks.',
  saves:
    'Saved games, scores and where you stopped playing. Single-page game exports and exported web apps keep their own saves in local storage under gamemaker-web:saves:<game id>.',
  trophies: 'Score trophies you earned.',
  achievements: 'Your achievements, course grades, award dates and the name you put on your certificate.',
  eggs: 'Eggs you found and the chicken you chose.',
  hearts: 'Tin hearts you found.',
  desk: 'The 1994 desk remembers your room and computer settings, C: drive, registration card name and mail. Its pretend bulletin boards keep your handle, fictional phone number and downloads in this browser.',
  notes: 'Notes, ratings and tags on imported games, records of removed games, and the last 20 imports, including their sources and any errors.',
  prefs:
    'Your theme, text size, Color help, last Library and editor views, controls, print options, offline choices and tour settings. The sound mix remembers the overall volume and the Music, Voice, Sound effects and Games levels.',
  ai: 'Your AI settings, including the service address, model, key, editing permissions and local tool port. A site backup includes the key only if you choose to include it.',
};

/** Each IndexedDB database, in a sentence (its name is what a developer tool shows). */
export const DATABASES: Record<string, string> = {
  'gamemaker-web': 'your games and saved games',
  'gamemaker-save-backups': 'copies of saved games taken before a change',
  'gamemaker-recently-deleted':
    'games you deleted, which can be brought back for 7 days. Older ones are emptied the next time the site keeps or lists deleted games, so they can stay here longer',
  'gamemaker-desk': 'the desk PC’s C: drive',
  'gamemaker-web-player': 'saved games for the separate web player that opens game folders',
  'gamemaker-deep-search': 'the words inside games that the home page’s search has read, so it can find them again quickly',
};

/** The databases the inventory knows (the privacy test checks DATABASES names every one). */
export const KNOWN_DATABASES: string[] = [...new Set([...Object.values(STORES).map((s) => s.db), ...Object.keys(DATABASES_NOT_BACKED_UP)])];

/** Caches: the site's own files for playing offline. */
export const CACHE_NAMES = [
  'gamemaker-site:<encoded site URL>:browse',
  'gm-site-v2 (older browsing cache)',
  'gamemaker-site:<encoded site URL>:stage:<version> (while a new version installs and until it takes over)',
  'gm-offline-control:<site URL>',
  'gm-offline-copy:<site URL>:<content hash>',
  'gm-site (older offline copy)',
];
