// ROOMFIX.EXE's manual and FILE_ID.DIZ in the Sandbox BBS's Warez area, apart from roomFix.ts so
// the BBS file list can show them without loading the program. Said as a debugging tool for this
// pretend PC's desk room; no secret game is named here.
import { warezSignoff } from '../bbs/fileId';

export const ROOMFIX_DIZ = [
  'ROOMFIX 1.0 - DESK ROOM RESET [1/1]',
  'by vesuvian, 1994                   Freeware',
  '---------------------------------------------',
  'Puts the desk room back the way it started:',
  "Teddy's toy safe, lights, lume paint, mug,",
  'mouse pad, mouse spot, shelf. Lists first,',
  'changes only what you name. Never touches',
  'saves, scores, trophies, eggs or hearts.',
  warezSignoff(),
];

export const ROOMFIX_DOC = [
  'ROOMFIX 1.0 - puts the desk room back the way it started',
  '',
  'ROOMFIX alone lists each thing in the room and how it is now.',
  'Nothing changes until you name something. ROOMFIX /? tells the rest.',
  '',
  "  ROOMFIX /SAFE         lock Teddy's toy safe again (coins and treats kept)",
  '  ROOMFIX /SAFE /FULL   the same, with the coins back and the treats gone',
  '  ROOMFIX /ROOM         lights, lume paint, mug, pad, mouse and shelf',
  '  ROOMFIX LIGHTS MUG    only the ones you name',
  '  ROOMFIX /ALL          all of it',
  '',
  'Why: the room remembers little things for good. ROOMFIX lets you see',
  'the room fresh again without wiping your games or badges.',
  "It changes this browser's pretend PC only. FLAGS does badges, eggs and",
  "hearts; saved games are SAVEHACK's. A copy is already in C:\\DOS.",
  '',
  'Freeware. Sandbox Software, 1994. Teddy approves of the treats part.',
];
