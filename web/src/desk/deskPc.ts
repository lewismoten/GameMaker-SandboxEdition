// The PC on the desk, switched on and off: its insides (DOS, Game-Maker, the BBS, the VGA) load
// when first needed, the power and turbo buttons and their lights, the tube warming up when it is
// switched on (with the fans and hard disk spinning up, pc/bootSounds.ts) and collapsing when it
// is switched off, the enlarged screen, and typing a command at the prompt.
import { touring } from '../tour/tourPages';
import { toast } from '../editor/core/ui';
import type { Computer } from '../retro/computer';
import type { MonitorMode } from '../retro/computer/setup';
import { installCrtWarp } from './pc/crtWarp';
import { captureStub } from './pc/captureStub';
import { crtWarmUp } from './pc/crtWarmUp';
import { tellDesk } from './buddy/deskPlay';
import type { BootSounds } from './pc/bootSounds';
import type { SpeedSetting } from '@lewismoten/gamemaker-sandbox-engine/engine/scene';
import { CPU_CHOICES, loadMachine, saveMachine, machineCosts, machineMHz } from './pc/machineSettings';
import type { viewState } from '../urlState';
import type { deskScene } from './deskScene';

type Scene = ReturnType<typeof deskScene>;

/** What the PC tells the desk (desk.ts). */
interface PcHooks {
  deskView: ReturnType<typeof viewState>;
  openModern(projectId?: string, file?: string): void;
  /** The disks changed (a disk formatted or a game saved); `insert` is one now in drive A:. */
  disksChanged(insert?: string): void;
  /** The PC is done with after switching off: drive A: is empty again. */
  switchedOff(): void;
}

export function deskPc(scene: Scene, hooks: PcHooks) {
  const { desk, crt, floppy, cd, hdd, powerLed, turboLed, mhz, machineBtn, powerBtn, turboBtn, keyCard, wheelSpot, spk, modem } = scene;
  const { deskView } = hooks;
  // the PC starts in turbo every visit; the button slows it down until you leave
  let turbo = true;
  try {
    localStorage.removeItem('gm-turbo'); // the setting earlier versions kept
  } catch {
    /* private mode */
  }
  let machine = loadMachine();
  const speed: SpeedSetting = { slowPc: machineCosts(machine, turbo) };
  // the dialog's code: fetched when the desk is idle and when the pointer or focus comes to the lights
  const machineCode = () => import('./pc/machineDialog');
  const preloadMachine = () => void machineCode().catch(() => {});
  machineBtn.addEventListener('pointerenter', preloadMachine, { once: true });
  machineBtn.addEventListener('focus', preloadMachine, { once: true });
  machineBtn.addEventListener('click', () => {
    void machineCode().then(({ openMachineDialog }) =>
      openMachineDialog(
        machine,
        (value) => {
          machine = value;
          saveMachine(value);
          setTurbo(turbo);
        },
        machineBtn,
      ),
    );
  });

  let enlarged = false; // the user pressed the enlarge button
  // The PC's insides (DOS, Game-Maker, the BBS, the VGA): loaded when the PC is first needed
  // (switched on, a disk put in, the shareware catalog opened), and fetched ahead when the
  // desk is idle or the pointer comes to the power button, so switching on stays instant.
  let computer: Computer | undefined;
  let pcLoad: Promise<Computer> | undefined;
  let removeWarp = () => {};
  /** The boot's fans and drives (pc/bootSounds.ts), until DOS is at its prompt. */
  let whir: BootSounds | undefined;
  const pcCode = () => import('../retro/computer');
  const loadPc = (): Promise<Computer> =>
    (pcLoad ??= pcCode().then(({ Computer }) => {
      computer = new Computer(crt, {
        speed,
        onNotice: (message) => toast(message, 'error', { repeat: true }),
        turbo: () => turbo,
        cpuName: () => {
          const cpu = CPU_CHOICES.find((c) => c.id === machine.cpu)!;
          return 'postName' in cpu ? cpu.postName : cpu.name;
        },
        openModern: (projectId, file) => hooks.openModern(projectId, file),
        // The designers take the whole window; afterwards, go back to how the user had it.
        // vga stays in the monitor like the real thing.
        onModeChange: (mode: MonitorMode) => computer?.powered && setZoom(mode === 'gfx' ? 'gfx' : enlarged ? 'manual' : false),
        onDisksChanged: (insert) => hooks.disksChanged(insert),
        onGame: (game) => {
          tellDesk(game ? { title: game.title } : { stop: true }); // the desk buddy follows the game (buddy/)
          keyCard.show(game);
          wheelSpot.game(game?.saveId); // its code wheel, on its puzzles' scenes (onScene)
        },
        onScene: (n, demo) => {
          wheelSpot.scene(n);
          tellDesk({ scene: n, demo: !!demo });
        },
        // what the PC runs: a game (play), Game-Maker from a disk (design) or the hard disk / CD (gm), the BBS
        // (a PC switched off says nothing more)
        onProgram: (p) => {
          desk.toggleAttribute('data-pc-busy', !!p);
          if (computer?.powered)
            deskView.set({
              run: !p ? 'dos' : p.kind === 'game' ? 'play' : p.kind === 'gm' ? (p.drive === 'A' ? 'design' : 'gm') : p.kind === 'terminal' ? 'bbs' : 'dos',
            });
        },
        // the drive lights (even an empty drive lights up while DOS tries it; C:'s is the case's HDD
        // light), and while the PC starts, the drives' sounds
        onDriveAccess: (drive, ms) => {
          if (drive === 'A') floppy.busy(ms ?? 700);
          else if (drive === 'D') cd.busy(ms ?? 900);
          else if (drive === 'C') hdd.busy(ms);
          if (whir) whir.access(drive, ms);
          // after the boot, the floppy's and CD-ROM's own read sounds (the hard disk's knocks are the boot's)
          else if (drive === 'A' || drive === 'D')
            void import('./pc/driveSounds').then((m) => m.driveSound(drive === 'A' ? 'floppy-read' : 'cd-read', ms ?? (drive === 'A' ? 700 : 900)));
        },
      });
      removeWarp = installCrtWarp(crt.querySelector<HTMLElement>('.crt-picture')!);
      return computer;
    }));
  // the fans and the hard disk spinning up, loaded with the PC's insides
  const bootCode = () => import('./pc/bootSounds');
  const fetchAhead = () => void Promise.all([pcCode(), bootCode()]);
  powerBtn.addEventListener('pointerenter', fetchAhead, { once: true });
  powerBtn.addEventListener('focus', fetchAhead, { once: true });
  // the tube warming up at each switch-on (pc/crtWarmUp.ts), done when its fade ends
  let stopWarmUp = () => {};
  crt.addEventListener('animationend', (e) => e.animationName.startsWith('crt-warm') && stopWarmUp());
  // the screenshot and record buttons: the capture tool loads on the first press
  let capture: { el: HTMLElement; dispose(): void } | undefined;
  const captureCode = () => import('./pc/capture');
  const captureButtons = captureStub(async () => {
    const [pc, { deskCapture }] = await Promise.all([loadPc(), captureCode()]);
    capture ??= deskCapture(pc);
    return capture.el;
  });
  desk.querySelector('.monitor .screen-bezel')?.before(captureButtons); // before the screen, for Tab
  crt.addEventListener('click', () => void power(true));

  /** 'gfx': the designers need the whole window; 'manual': the user enlarged the screen. */
  function setZoom(zoom: 'gfx' | 'manual' | false): void {
    if (zoom !== 'gfx') enlarged = zoom === 'manual';
    desk.dataset.zoom = zoom || 'false';
    computer?.focus(); // undefined until the PC is first needed
  }

  function setTurbo(on: boolean): void {
    turbo = on;
    speed.slowPc = machineCosts(machine, on);
    turboBtn.setAttribute('aria-pressed', String(on));
    turboLed.classList.toggle('on', on && !!computer?.powered);
    mhz.show(computer?.powered ? String(machineMHz(machine, on)) : '');
    machineBtn.setAttribute('aria-label', `Machine settings, ${machineMHz(machine, on)} MHz${computer?.powered ? '' : ', power off'}`);
  }

  let poweringOn: Promise<void> | undefined;
  let switchingOff = false;
  // a boot under way (power-on or reset): the reset button waits for the prompt
  let booting = false;
  async function power(onlyOn = false, fromTour = touring()): Promise<void> {
    // a desk already left (a click, a key or restore() arriving late) never switches its PC on
    if (!desk.isConnected) return;
    // the tube still collapsing from switching off: the switch is waiting to be pressed again
    if (switchingOff) return;
    // still loading the PC's insides from the first press: that press switches it on
    if (poweringOn && !computer?.powered) return poweringOn;
    if (computer?.powered) {
      if (!onlyOn) switchOff();
      else computer.focus();
      return;
    }
    desk.dataset.power = 'on';
    powerBtn.setAttribute('aria-pressed', 'true');
    powerLed.classList.add('on');
    modem.power(true);
    spk.power(true);
    setTurbo(turbo);
    stopWarmUp = crtWarmUp(crt);
    cd.busy(2000); // the CD-ROM drive resets as the power comes on: its light, and no sound
    poweringOn = Promise.all([loadPc(), bootCode()]).then(([pc, { bootSounds }]) => {
      const boot = (whir = bootSounds());
      // at the prompt (or switched off while booting) the fans and the drives fade away
      return pc.powerOn(fromTour).finally(() => {
        boot?.settle();
        if (whir === boot) whir = undefined;
      });
    });
    booting = true;
    try {
      await poweringOn;
    } finally {
      booting = false;
    }
    if (!computer?.powered) return; // switched off again while it booted
    setTurbo(turbo);
    if (!deskView.get('run')) deskView.set({ run: 'dos' });
  }

  /**
   * The power switch, off. Every sound stops at once and whatever was running stops where it
   * is (Computer.powerOff); the tube collapses to a line, then a dot; then the PC is done
   * with (its screen, keyboard, timers) and the desk is as it was before it was first
   * switched on: no disk in A:, the CD back in its box, the lights out, the address
   * forgetting the disk and the program. Switching on again cold-boots a new PC.
   */
  function switchOff(): void {
    const pc = computer;
    if (!pc) return;
    switchingOff = true;
    pc.powerOff();
    powerLed.classList.remove('on');
    hdd.off();
    powerBtn.setAttribute('aria-pressed', 'false');
    spk.power(false);
    modem.power(false);
    deskView.set({ disk: undefined, run: undefined, open: undefined });
    stopWarmUp();
    crt.classList.add('switching-off');
    setTimeout(() => {
      crt.classList.remove('switching-off');
      removeWarp();
      removeWarp = () => {};
      capture?.dispose();
      capture = undefined;
      pc.dispose();
      computer = undefined;
      pcLoad = undefined;
      poweringOn = undefined;
      keyCard.show(undefined);
      wheelSpot.game(undefined);
      hooks.switchedOff();
      cd.setDisc(undefined);
      desk.querySelector('.gm-box')?.classList.remove('cd-in');
      enlarged = false;
      desk.dataset.zoom = 'false';
      desk.dataset.power = 'off';
      setTurbo(turbo);
      switchingOff = false;
    }, 1700);
  }

  /** The reset button: a PC that is on (and done booting) starts again; the tube stays lit. */
  async function reset(): Promise<void> {
    const pc = computer;
    if (!pc?.powered || switchingOff || booting) return;
    booting = true;
    keyCard.show(undefined);
    wheelSpot.game(undefined);
    setZoom(false);
    try {
      await pc.reset();
    } finally {
      booting = false;
    }
    if (computer?.powered) deskView.set({ run: 'dos' });
  }

  /** Types a command at the prompt (booting first if needed). */
  async function command(cmd: string, fromTour = false): Promise<void> {
    // booting takes seconds: focus goes to the screen only if it is where it was (or nowhere), not if the person has moved on
    const asked = document.activeElement;
    await power(true, fromTour);
    const now = document.activeElement;
    const moved = !!now && now !== document.body && now !== asked && !now.matches('canvas.crt-text');
    if (!(await loadPc()).typeCommand(cmd, !moved, fromTour)) toast('Quit the program that is running first (Esc usually does it).');
  }

  return {
    /** The PC, once its insides are loaded (undefined until it is first needed, and after switching off). */
    get computer() {
      return computer;
    },
    load: loadPc,
    power,
    reset,
    command,
    setZoom,
    setTurbo,
    toggleTurbo: () => setTurbo(!turbo),
    /** Shows the lights and turbo as they are. */
    showTurbo: () => setTurbo(turbo),
    /** What to fetch ahead while the desk is idle. */
    pcCode,
    captureCode,
    machineCode,
    /** The desk is left: the PC goes with it. */
    dispose(): void {
      removeWarp();
      capture?.dispose();
      // the PC goes with the desk: whatever it runs stops, and its sound with it (a game, the
      // BBS's modem, a beep), its timers and keys too. Coming back makes a new desk with the PC
      // off, as before; one switching off already is disposed of by switchOff's own timer.
      if (computer && !switchingOff) shutDown(computer);
      else if (!computer) void pcLoad?.then(shutDown); // still loading: switched off once it is
    },
  };
}

/** A desk's PC when the desk is left: switched off (every sound cut) and disposed of. */
function shutDown(pc: Computer): void {
  pc.powerOff();
  pc.dispose();
}
