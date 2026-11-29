// Getting the PC back to its DOS prompt for a disk (the desk's disk box and drive, the DOS page's
// disk menu): a game playing quits, and Game-Maker closes after asking to save a designer's
// unsaved changes (saveFirst.ts), saving them where they belong. Something else running (the
// BBS terminal, a utility) is left to the page: the desk asks you to quit it; the DOS page
// offers to stop it.
import type { Computer } from './computer';

interface LeaveOptions {
  /** The disk in drive A: is write-protected (a designer's work there goes to a copy on C:). */
  readOnlyA: boolean;
  /** A short message for the page to show (a toast, a status line). */
  say(text: string, kind?: 'info' | 'error'): void;
  /** Something other than a game or Game-Maker is running: true once it has been stopped. Left out, it is refused. */
  other?(pc: Computer): Promise<boolean>;
}

/** True once the PC is at its prompt; false if you'd rather keep going (or it couldn't stop). */
export async function leaveProgram(pc: Computer | undefined, o: LeaveOptions): Promise<boolean> {
  if (!pc?.busy) return true;
  if (await pc.stopGame()) return true;
  if (!pc.inGameMaker) {
    if (o.other) return o.other(pc);
    o.say('Quit the program that is running first (Esc usually does it).');
    return false;
  }
  const open = pc.designer;
  let saveAs = '';
  let saveToCopy = false;
  if (open && !open.saved && open.contents().length) {
    // A buffer already tied to a project saves there, even when the picker still shows the CD.
    const at = open.work.folder.drive;
    saveToCopy = !open.work.projectName && (at === 'D' || (at === 'A' && o.readOnlyA) || (at === 'C' && open.work.folder.parts[0] === 'DOWNLOAD'));
    const { askSaveFirst } = await import('./saveFirst');
    const answer = await askSaveFirst(open, saveToCopy);
    if (answer === null) return false;
    saveAs = answer;
  }
  if (open && saveAs) {
    const contents = open.contents();
    const list = contents.map((c) => `${saveAs}.${c.ext}`.toUpperCase()).join(' and ');
    pc.quiet = true;
    let saved = false;
    try {
      for (const c of contents) {
        saved = await open.work.write(`${saveAs}.${c.ext}`, c.bytes, saveToCopy);
        if (!saved) break;
      }
    } catch {
      saved = false;
    } finally {
      pc.quiet = false;
    }
    if (!saved) {
      o.say(`Couldn’t save ${list}.`, 'error');
      return false;
    }
    o.say(`Saved ${list} in ${open.work.projectName ?? (await import('./saveFirst')).folderText(open)}.`);
  }
  if (!(await pc.stopProgram())) {
    o.say('Game-Maker didn’t close. Quit it with Esc first.', 'error');
    return false;
  }
  return true;
}
