// CHK.EXE (code/GM/CHK.C): what GM ran before its menu. `GM REGISTER` asks for the name and
// registration number from the card and writes PLAYGAME.REG (regi); then firststart reads
// it: no file or another copy's serial number and GM won't start; a registration number that
// doesn't match the name means the manual check (manualcheck) every time; then the
// "Registered To:" box, which stays under the menu bars until a program clears the screen.
import type { RetroHost } from '../host';
import { attr } from '../text/textScreen';
import { BARATTR, MENUATTR, SHADATTR, TITLEATTR, errorBox } from '../text/textUi';
import { toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { pcExtras } from '../hacks/pcExtras';
import { CARD_NAME_MAX, NAME_MAX, NUMBER_MAX, cardCheck, checkRegistration, regFile } from './registration';
import { QUESTIONS, questionFor, rightAnswer } from './copyCheck';
import { setRegDesk, type ApplyResult, type RegAsk } from './regDesk';
import { unlockAchievement } from '../../achievements';

const GMTOPBAR = '                           G A M E  -  M A K E R  SE 3.00                       ';
const MAIN_BAR = '     Play        Design      Utilities      About        Quit         Help      ';

/** A key no keyboard sends: the registration card beside the monitor was applied. */
const CARD_KEY = 'RegistrationCard';

/**
 * While GM asks `ask`, the desk's registration card can answer instead: applied() is true once
 * it has. `onApplied` (GM's menu) takes the news itself; otherwise a key no keyboard sends
 * wakes the question on the screen.
 */
function offerCard(h: RetroHost, ask: RegAsk, onApplied?: (name: string) => void): { applied: () => boolean; done: () => void } {
  let applied = false;
  // taken off the desk (GM went on or left): a save still pending finishes, but tells no one
  let gone = false;
  // a save under way: a second press gets its result instead of registering twice
  let pending: Promise<ApplyResult | undefined> | undefined;
  const serial = pcExtras().serial;
  async function apply(name: string, number: string): Promise<ApplyResult | undefined> {
    const wrong = cardCheck(name, number, serial);
    if (wrong) return { error: wrong, field: !name.trim() || name.trim().length > CARD_NAME_MAX ? 'name' : 'number' };
    pcExtras().setReg(regFile(name.trim(), serial, number.trim()));
    const saved = await pcExtras().saved();
    if (!saved && !pcExtras().readFailed) return { error: "Couldn't save registration; nothing changed." };
    if (gone) return { gone: true };
    applied = true;
    if (onApplied) onApplied(name.trim());
    else h.keys.push({ key: CARD_KEY, code: '', ctrl: false, shift: false, alt: false });
    return saved ? undefined : { warning: "Couldn't save registration; this visit only." };
  }
  setRegDesk({
    ask,
    serial,
    apply(name, number) {
      pending ??= apply(name, number).finally(() => (pending = undefined));
      return pending;
    },
    type: (text) => h.keys.type(text),
  });
  return {
    applied: () => applied,
    done: () => {
      gone = true;
      setRegDesk(null);
    },
  };
}

/**
 * GM running on an unregistered copy: CHK.EXE has let it start (the word was right), but the
 * card beside the monitor stays, as a reminder, until it is filled in. Applying it writes
 * PLAYGAME.REG and gives `onRegistered` the name for the "Registered To:" box.
 * Returns how to take the card away again, or undefined when the copy is registered.
 */
export function offerCardAtMenu(h: RetroHost, onRegistered: (name: string) => void): (() => void) | undefined {
  if (checkRegistration(pcExtras().reg, pcExtras().serial).kind === 'registered') return undefined;
  const card = offerCard(h, { kind: 'unregistered' }, (name) => {
    card.done();
    onRegistered(name);
  });
  return card.done;
}

/** qwindow(x, y, len, q, ans): a one-line question box; null for Esc (or the card applied). */
async function qWindow(h: RetroHost, x: number, y: number, len: number, question: string, start = ''): Promise<string | null> {
  const s = h.screen;
  const saved = s.window(x, y, question.length + len + 2, 1, MENUATTR, SHADATTR);
  let answer = start;
  s.cursorVisible = true;
  try {
    for (;;) {
      s.write(x + 1, y, attr(14, 1), question);
      s.write(x + 1 + question.length, y, attr(15, 1), toCp437(answer).padEnd(len));
      s.cursorX = Math.min(79, x + 1 + question.length + answer.length);
      s.cursorY = y;
      const k = await h.keys.next();
      if (k.key === 'Escape' || k.key === CARD_KEY) return null;
      if (k.key === 'Enter') return answer;
      if (k.key === 'Backspace') answer = answer.slice(0, -1);
      else if (k.key.length === 1 && answer.length < len) answer += k.key;
    }
  } finally {
    s.cursorVisible = false;
    s.restore(saved);
  }
}

/** regi(): `GM REGISTER`. */
async function regi(h: RetroHost): Promise<void> {
  const s = h.screen;
  const abort = async () => void (await errorBox(h, 'Aborting Registration', '(O)k'));
  s.fill(0, 1, 79, 23, 1);
  s.box(27, 5, 51, 7, 1, 2, 8);
  s.write(29, 6, 2, 'GM V3.00 Registration');
  s.write(0, 0, TITLEATTR, GMTOPBAR);
  s.write(0, 1, BARATTR, MAIN_BAR);
  const card = offerCard(h, { kind: 'register' });
  const complete = async () => {
    card.done(); // the card has done its job: off the desk while GM says so
    if (!(await pcExtras().saved())) {
      return errorBox(
        h,
        pcExtras().readFailed ? "Couldn't save; registration is this visit only." : "Couldn't save registration; nothing changed.",
        'Hit any key to continue',
      );
    }
    return errorBox(h, 'REGISTRATION   COMPLETE', 'Hit any key to start GM');
  };
  try {
    const name = await qWindow(h, 5, 14, 30, 'Enter your name (Exactly as on card): ');
    if (card.applied()) return void (await complete());
    if (!name) return abort();
    const number = await qWindow(h, 13, 14, NUMBER_MAX, 'Enter registration number from card: ');
    if (card.applied()) return void (await complete());
    if (!number) return abort();
    pcExtras().setReg(regFile(name.slice(0, NAME_MAX), pcExtras().serial, number));
  } finally {
    card.done();
  }
  await complete();
}

/** manualcheck(0): three tries at a word from the manual (or the card, registered meanwhile). */
async function manualCheck(h: RetroHost): Promise<boolean> {
  const s = h.screen;
  const store = pcExtras();
  const n = questionFor(store.question);
  // PLAYGAME.EXE remembers another question for next time...
  store.setQuestion(questionFor(undefined));
  const q = QUESTIONS[n];
  const saved = s.window(14, 3, 50, 10, MENUATTR, SHADATTR);
  const white = attr(15, 1);
  const yellow = attr(14, 1);
  const card = offerCard(h, { kind: 'question', page: q.page, paragraph: q.paragraph, word: q.word });
  try {
    for (let i = 0; i < 3; i++) {
      s.write(15, 3, white, '   Please enter the following informantion.');
      s.write(15, 4, yellow, '       OR send in your registration card');
      s.write(15, 5, yellow, '             to skip this hassle!');
      // RSD's lines asked about its printed manual; this edition asks about its own guide
      s.write(15, 7, white, "Look in the Game-Maker SE Owner's Guide.");
      s.write(15, 8, white, 'Count paragraphs, not headings, tables, lists,');
      s.write(15, 9, white, 'notes or captions. ("Game-Maker" is one word.)');
      s.write(15, 10, yellow, `Page: ${q.page}`);
      s.write(15, 11, yellow, `Paragraph: ${q.paragraph}`);
      s.write(15, 12, yellow, `Word: ${q.word}`);
      const typed = (await qWindow(h, 24, 15, 15, 'Word Found: ')) ?? '';
      if (card.applied() || rightAnswer(q, typed)) return true;
      if (i < 2) {
        await errorBox(h, 'THAT IS INCORRECT', '(R)etry');
        if (card.applied()) return true;
        continue;
      }
      s.restore(saved);
      await errorBox(h, 'THAT IS INCORRECT', '(E)xit');
      if (card.applied()) return true;
      // ...unless you got it wrong: then the same question waits for you
      store.setQuestion(n);
      return false;
    }
    return false;
  } finally {
    card.done();
    s.restore(saved);
  }
}

/**
 * CHK.EXE: the name for the "Registered To:" box, or undefined when GM must not start.
 * `args` are GM's command line (GM REGISTER).
 */
export async function chk(h: RetroHost, args: string[]): Promise<string | undefined> {
  const s = h.screen;
  s.gameMakerColors();
  s.cursorVisible = false;
  const store = pcExtras();
  await store.ready;
  if (args[0]?.toUpperCase() === 'REGISTER') await regi(h);
  // firststart()
  s.fill(0, 0, 79, 23, 0);
  const r = checkRegistration(store.reg, store.serial);
  if (r.kind === 'missing') {
    await errorBox(h, 'Missing File:  PLAYGAME.REG', '(Q)uit');
    return undefined;
  }
  if (r.kind === 'bad') {
    await errorBox(h, 'Bad Registration File!', '(Q)uit');
    return undefined;
  }
  if (r.kind === 'check') {
    if (!(await manualCheck(h))) return undefined;
    unlockAchievement('desk-copycheck');
    // registered with the card while GM asked: "Registered To:" the name
    const now = checkRegistration(store.reg, store.serial);
    if (now.kind === 'registered') return now.userName;
  }
  return r.userName;
}

/** gmmain(): the box CHK.EXE left on the screen for the menu to draw its bars over. */
export function registeredBox(h: RetroHost, userName: string): void {
  const s = h.screen;
  const name = toCp437(userName);
  s.fill(15, 12, 31 + name.length, 12, 0);
  s.box(14, 11, 32 + name.length, 13, 1, 2, 8);
  s.write(16, 12, 2, 'Registered To: ');
  s.write(31, 12, 2, name);
}
