// What GMCRACK and Game-Maker's registration changed on the retro PC, kept in the browser
// beside C:'s download lists (retro/dos/cDriveStore.ts): C:\GM\PLAYGAME.REG (or that it was
// deleted), the copy-protection question PLAYGAME.EXE remembers for the next start, the serial
// number in PLAYGAME.EXE (GMCRACK's RESERIAL stamps a new one there), and the shareware games GMCRACK "cracked" in C:\DOWNLOAD (with when, for DIR's date).
import { pretendUnregistered } from '../gmReg/tourPretend';
import { idbRecord } from '../dos/cDriveStore';
import { FACTORY_SERIAL, checkRegistration, defaultReg, validSerial } from '../gmReg/registration';
import { unlockAchievement } from '../../achievements';

export interface PcExtrasState {
  /** PLAYGAME.REG's text; null once deleted; undefined: as the PC came (DEFAULT_REG, unregistered). */
  reg?: string | null;
  /** The copy-protection question for the next start (the byte CHK.C kept in PLAYGAME.EXE). */
  question?: number;
  /** The serial number in PLAYGAME.EXE at PLAYBYTE+30; undefined: as it came (FACTORY_SERIAL). */
  serial?: number;
  /** Cracked shareware ids, with Date.now() of the crack. */
  cracked?: [string, number][];
}

type Change = (state: PcExtrasState) => PcExtrasState;

interface ExtrasStore {
  load(): Promise<PcExtrasState | undefined>;
  update(change: (current: PcExtrasState | undefined) => PcExtrasState): Promise<PcExtrasState>;
}

export class PcExtras {
  private committed: PcExtrasState = {};
  private pending: Change[] = [];
  private loadFailed = false;
  private saving = Promise.resolve(true);
  readonly ready: Promise<void>;
  onChange?: () => void;
  private listeners = new Set<() => void>();
  private lastNotified = '{}';

  constructor(
    private store: ExtrasStore = idbRecord<PcExtrasState>('EXTRAS'),
    private now: () => number = Date.now,
  ) {
    this.ready = Promise.resolve()
      .then(() => store.load())
      .then((state) => {
        this.committed = state ?? {};
      })
      .catch(() => {
        this.loadFailed = true;
      });
  }

  get readFailed(): boolean {
    return this.loadFailed;
  }

  // Setters take effect immediately, even before the initial read or a queued write finishes.
  private get state(): PcExtrasState {
    return this.pending.reduce((state, change) => change(state), this.committed);
  }

  /** C:\GM\PLAYGAME.REG, or null when there is none. */
  get reg(): string | null {
    if (pretendUnregistered()) return defaultReg(this.serial); // the tour only: nothing is saved
    const { reg } = this.state;
    return reg === undefined ? defaultReg(FACTORY_SERIAL) : reg;
  }

  setReg(text: string | null): void {
    if (text && checkRegistration(text, this.serial).kind === 'registered') unlockAchievement('desk-register');
    this.persist((state) => ({ ...state, reg: text }));
  }

  /** This copy's serial number, as CHK.EXE reads it out of PLAYGAME.EXE. */
  get serial(): number {
    const n = this.state.serial;
    return n !== undefined && Number.isInteger(n) && n < 2 ** 32 && validSerial(n) ? n : FACTORY_SERIAL;
  }

  /** GMCRACK's RESERIAL: a new serial in PLAYGAME.EXE (FACTORY_SERIAL puts the original back). */
  setSerial(serial: number): void {
    if (!validSerial(serial)) return;
    this.persist((state) => ({ ...state, serial: serial === FACTORY_SERIAL ? undefined : serial }));
  }

  get question(): number | undefined {
    return this.state.question;
  }

  setQuestion(n: number): void {
    this.persist((state) => ({ ...state, question: n }));
  }

  /** When a game was cracked, or undefined if it is as it came. */
  cracked(id: string): number | undefined {
    return this.state.cracked?.find(([c]) => c === id)?.[1];
  }

  setCracked(id: string, on: boolean): void {
    const date = this.now();
    this.persist((state) => {
      const rest = (state.cracked ?? []).filter(([c]) => c !== id);
      return { ...state, cracked: on ? [...rest, [id, date]] : rest };
    });
  }

  /** Told after every change (and once the stored record has arrived); returns the way to stop listening. */
  listen(l: () => void): () => void {
    this.listeners.add(l);
    void this.ready.then(() => {
      if (!this.listeners.has(l)) return;
      this.lastNotified = JSON.stringify(this.state);
      l();
    });
    return () => void this.listeners.delete(l);
  }

  /** Waits for queued changes and reports whether the last one reached disk. */
  saved(): Promise<boolean> {
    return this.saving;
  }

  private persist(change: Change): void {
    this.pending.push(change);
    this.saving = this.saving.then(async () => {
      await this.ready;
      try {
        if (this.loadFailed) {
          this.committed = change(this.committed); // no readable database: this visit only
          return false;
        }
        this.committed = await this.store.update((current) => change(current ?? {}));
        return true;
      } catch {
        return false;
      } finally {
        this.pending.shift();
        if (JSON.stringify(this.state) !== this.lastNotified) this.notify();
      }
    });
    this.notify();
  }

  private notify(): void {
    this.lastNotified = JSON.stringify(this.state);
    this.onChange?.();
    this.listeners.forEach((l) => l());
  }
}

let shared: PcExtras | undefined;

/** The desk PC's one record (made on first use). */
export const pcExtras = (): PcExtras => (shared ??= new PcExtras());
