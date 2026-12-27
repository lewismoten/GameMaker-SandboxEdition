// FLAGS.EXE in C:\DOS on the desk PC (and in the BBS's Warez area): lists, sets, clears and resets
// the browser state that is hard to reach by playing (merit badges, felt eggs, tin hearts, score
// trophy tiers, the hint line bill, the registration card's mail, the BBS caller file, the room
// clock), and backs it up to C:\DOS\FLAGS.BAK. A simulation and debugging aid for this pretend PC
// only: it never writes a game's save files (SAVEHACK's job). See flagsItems.ts.
import type { RetroHost } from '../host';
import { toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { FlagError, ITEMS } from './flagsItems';
import { FLAGS_HELP, FLAGS_TITLE } from './flagsHelp';
import { wrap } from '../bbs/wrapWords';
import { keepBak, parseBak, readBak, restoreBak, BAK_NAME } from './flagsBackup';
import { BackupReadError } from './flagsBackupStore';

type FlagsCmd =
  | { kind: 'list' }
  | { kind: 'help' }
  | { kind: 'backup'; force: boolean }
  | { kind: 'restore' }
  | { kind: 'do'; verb: 'SET' | 'CLEAR' | 'RESET'; what: string; words: string[] }
  | { kind: 'error'; message: string };

const unknownName = (name: string) => `Don't know "${name}" - FLAGS /? lists the names`;
const unreadableBackup = `${BAK_NAME} exists but is unreadable. FLAGS /BACKUP /FORCE replaces it.`;

function backupDate(at: number): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return 'unknown date';
  return date.toLocaleString('en-US', date.getFullYear() <= 0 ? { era: 'short' } : undefined);
}

export function parseFlags(args: string[]): FlagsCmd {
  const words = args.flatMap((a) => a.split(/(?=\/)/)).filter(Boolean);
  const up = words.map((w) => w.toUpperCase());
  if (up.includes('/?') || up.includes('HELP')) return { kind: 'help' };
  if (!words.length) return { kind: 'list' };
  const sw = up.filter((w) => w.startsWith('/'));
  if (sw.length) {
    if (up.length === 2 && up.includes('/BACKUP') && up.includes('/FORCE')) return { kind: 'backup', force: true };
    if (sw.length > 1 || up.length > 1) return { kind: 'error', message: 'Use /BACKUP [/FORCE] or /RESTORE alone' };
    if (sw[0] === '/BACKUP') return { kind: 'backup', force: false };
    if (sw[0] === '/RESTORE') return { kind: 'restore' };
    return { kind: 'error', message: `Invalid switch - ${sw[0]}` };
  }
  const verb = up[0];
  if (verb !== 'SET' && verb !== 'CLEAR' && verb !== 'RESET') return { kind: 'error', message: `Don't know "${words[0]}" - SET, CLEAR or RESET` };
  const what = up[1];
  if (!what) return { kind: 'error', message: `${verb} what? Names are in FLAGS /?` };
  if (what !== 'ALL' && !ITEMS.some((i) => i.id === what)) return { kind: 'error', message: unknownName(words[1]) };
  if (what === 'ALL' && verb !== 'RESET') return { kind: 'error', message: `${verb} ALL isn't offered; only RESET ALL` };
  return { kind: 'do', verb, what: words[1], words: words.slice(2) };
}

/** The widest an item's line may run: one short of the 80 columns, so DOS never breaks it mid-word. */
const LINE_MAX = 79;

/**
 * One item's line: its name, then its text in a column one past the longest name (COURIER and
 * CHICKEN ran into theirs). A long text wraps at its spaces onto more lines in that same column.
 */
export const flagLine = (id: string, text: string): string => {
  const head = `  ${id.padEnd(Math.max(...ITEMS.map((i) => i.id.length)) + 1)}`;
  const rows = wrap(text, LINE_MAX - head.length);
  return (rows.length ? rows : ['']).map((row, i) => (i ? ' '.repeat(head.length) : head) + row).join('\n');
};

export async function runFlags(h: RetroHost, args: string[], onNotice?: (message: string) => void): Promise<void> {
  const out = (text = '') => h.screen.print(`${toCp437(text)}\n`);
  const backupNotice = (message: string) => {
    out(message);
    onNotice?.(message);
  };
  const cmd = parseFlags(args);
  out(FLAGS_TITLE);
  out();
  const error = (message: string) => out(`${message}. Type FLAGS /? for help.`);
  if (cmd.kind === 'error') return error(cmd.message);
  const readError = () => backupNotice(`Error reading ${BAK_NAME}. Nothing was changed. Try again.`);
  const read = async () => {
    try {
      return { text: await readBak() };
    } catch {
      readError();
    }
  };
  const backup = async (force = false) => {
    try {
      return await keepBak(force);
    } catch (error) {
      if (error instanceof BackupReadError) readError();
      else backupNotice(`Error writing ${BAK_NAME}. Nothing was changed.`);
    }
  };
  const list = async () => {
    for (const i of ITEMS) {
      const v = await i.show();
      if (v !== undefined) out(flagLine(i.id, v));
    }
  };
  if (cmd.kind === 'help') {
    return FLAGS_HELP.forEach((l) => out(l));
  }
  if (cmd.kind === 'list') {
    await list();
    const current = await read();
    if (!current) return;
    const bak = parseBak(current.text);
    out();
    if (!bak && current.text !== null) backupNotice(unreadableBackup);
    else out(bak ? `${BAK_NAME} holds a backup from ${backupDate(bak.at)}.` : `No ${BAK_NAME} yet. FLAGS /BACKUP makes one.`);
    out('Nothing was changed. FLAGS /? tells how.');
    return;
  }
  if (cmd.kind === 'backup') {
    const result = await backup(cmd.force);
    if (!result) return;
    if (!result.saved) return backupNotice(`${BAK_NAME} already exists. Use FLAGS /BACKUP /FORCE to replace it.`);
    return out(`Saved C:\\DOS\\${BAK_NAME}. FLAGS /RESTORE puts everything back as it is now.`);
  }
  if (cmd.kind === 'restore') {
    const current = await read();
    if (!current) return;
    const bak = parseBak(current.text);
    if (!bak) return backupNotice(current.text !== null ? unreadableBackup : `No usable ${BAK_NAME}. Make one with FLAGS /BACKUP.`);
    if (!(await restoreBak(bak))) {
      out('Restore incomplete. Some data could not be saved.');
      return out(`${BAK_NAME} was kept. Free some space and try FLAGS /RESTORE again.`);
    }
    return out(`Restored from ${BAK_NAME} (${backupDate(bak.at)}).`);
  }
  // a change: keep a backup first when there is none
  const what = cmd.what.toUpperCase();
  const targets = what === 'ALL' ? ITEMS.filter((i) => i.reset) : ITEMS.filter((i) => i.id === what);
  const act = (i: (typeof ITEMS)[number]) => (cmd.verb === 'SET' ? i.set : cmd.verb === 'CLEAR' ? i.clear : i.reset);
  const none = targets.find((i) => !act(i));
  // Bonus games stay unnamed until one is open: before then BONUS answers like any unknown name.
  if (none?.id === 'BONUS' && (await none.show()) === undefined) return error(unknownName(cmd.what));
  if (none) return out(`${none.id} can't be ${cmd.verb === 'SET' ? 'set' : cmd.verb === 'CLEAR' ? 'cleared' : 'reset'} here. ${none.elsewhere ?? ''}`.trim());
  const result = await backup();
  if (!result) return;
  if (!parseBak(result.text)) return backupNotice(`No usable ${BAK_NAME}. Use FLAGS /BACKUP /FORCE to replace it.`);
  if (result.saved) {
    out(`Kept ${BAK_NAME} first; FLAGS /RESTORE undoes this session.`);
  }
  let failed = false;
  for (const i of targets) {
    try {
      out(flagLine(i.id, await act(i)!.call(i, cmd.words)));
    } catch (e) {
      if (!(e instanceof FlagError)) throw e;
      failed = true;
      out(flagLine(i.id, `${e.message}. FLAGS /? tells how.`));
    }
  }
  out();
  out(failed ? 'Nothing was changed there. Game saves were not touched.' : 'Done. Game saves were not touched.');
}
