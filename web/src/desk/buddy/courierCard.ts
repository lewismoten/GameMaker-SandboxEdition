// Scoot's card's four sections, the easy web face of SCOOT.EXE: Mail (letters a BBS call brought,
// read and deleted here or on the PC), Postcards, Packages and Setup (the Quiet switch). Tabs
// along the top (←→, Home and End between them); Setup also sends Scoot on a trip and opens a trip file
// (courier/trips.ts). It reads and writes the courier store (courier/courierStore.ts) and redraws when either side changes it.
import './courierCard.css';
import { h } from '../../editor/core/ui';
import { COURIER_CHANGED, deleteLetter, loadCourier, markRead, type Stamp } from '../../courier/courierStore';
import { PALETTES, letterById } from '../../courier/tables';
import { stampSvg } from '../../courier/stampArt';
import { catalogTitles } from '../../courier/stamps';
import { callHome, receiveFile, sendScoot, sendVisitorHome, type Departure } from '../../courier/trips';
import { pickCapsuleFile, saveCapsuleFile } from '../../courier/capsuleFile';
import {
  CALL_HOME_WORDS,
  EMPTY,
  LOAD_WORDS,
  SECTIONS,
  SEND_WORDS,
  TRIP_UNSAVED_WORDS,
  VISITOR_HOME_WORDS,
  arrivalText,
  letterDate,
  postcardTitle,
  stampText,
  tripStatus,
  type Section,
} from '../../courier/courierText';

interface CourierCard {
  el: HTMLElement;
  /** Draws the open section again from the store. */
  refresh(): void;
  /** Stops listening. */
  dispose(): void;
}

/** The sections, with `setup` (the Quiet switch) placed in Setup. */
export function courierCard(setup: HTMLElement): CourierCard {
  let open: Section = 'Mail';
  let reading: string | undefined;
  let asking = false;

  const tabs = SECTIONS.map((name) =>
    h('button', { class: 'courier-tab', role: 'tab', id: `courier-tab-${name}`, 'aria-controls': 'courier-panel', type: 'button' }, name),
  );
  const tablist = h('div', { class: 'courier-tabs', role: 'tablist', 'aria-label': 'Scoot’s satchel' }, ...tabs);
  const panel = h('div', { class: 'courier-panel', id: 'courier-panel', role: 'tabpanel', tabindex: '0' });
  const spoken = h('p', { class: 'sr-only', role: 'status' });
  const el = h('div', { class: 'courier-sections' }, tablist, panel, spoken);

  const emptyNote = (text: string) => h('p', { class: 'courier-empty' }, text);

  const mail = () => {
    const c = loadCourier();
    const item = reading ? c.mail.find((m) => m.id === reading) : undefined;
    const letter = reading ? letterById(reading) : undefined;
    if (item && letter) {
      const back = h('button', { class: 'courier-btn', type: 'button' }, 'Back to mail');
      back.addEventListener('click', () => {
        const was = reading;
        reading = undefined;
        asking = false;
        draw();
        panel.querySelector<HTMLElement>(`[data-letter="${was}"]`)?.focus();
      });
      const actions = h('div', { class: 'courier-actions' }, back);
      if (asking) {
        const yes = h('button', { class: 'courier-btn', type: 'button' }, 'Yes, delete it');
        const no = h('button', { class: 'courier-btn', type: 'button' }, 'Keep it');
        yes.addEventListener('click', () => {
          deleteLetter(letter.id);
          reading = undefined;
          asking = false;
          draw();
          tabs[0].focus();
        });
        no.addEventListener('click', () => {
          asking = false;
          draw();
          panel.querySelector<HTMLElement>('.courier-delete')?.focus();
        });
        actions.append(h('span', { class: 'courier-ask' }, 'Delete this letter for good?'), yes, no);
      } else {
        const del = h('button', { class: 'courier-btn courier-delete', type: 'button' }, 'Delete');
        del.addEventListener('click', () => {
          asking = true;
          draw();
          panel.querySelector<HTMLElement>('.courier-actions button:nth-of-type(2)')?.focus();
        });
        actions.append(del);
      }
      return [
        h(
          'article',
          { class: 'courier-letter', 'aria-label': letter.subject },
          h('h3', null, letter.subject),
          h('p', { class: 'courier-from' }, `From ${letter.from}`, h('span', null, letterDate(item.day))),
          ...letter.body.map((p) => h('p', null, p)),
        ),
        actions,
      ];
    }
    reading = undefined;
    if (!c.mail.length) return [emptyNote(EMPTY.Mail)];
    return [
      h(
        'ul',
        { class: 'courier-mail' },
        ...c.mail.map((m) => {
          const l = letterById(m.id)!;
          const b = h(
            'button',
            { class: `courier-item${m.read ? '' : ' courier-new'}`, type: 'button', 'data-letter': m.id },
            h('span', { class: 'courier-subject' }, m.read ? '' : h('span', { class: 'courier-badge' }, 'New'), l.subject),
            h('span', { class: 'courier-meta' }, `${l.from} · ${letterDate(m.day)}`),
          );
          b.addEventListener('click', () => {
            reading = m.id;
            markRead(m.id);
            draw();
            panel.focus();
          });
          return h('li', null, b);
        }),
      ),
    ];
  };

  // catalog games' titles for their stamps, looked up once the Postcards section first shows
  let title: (id: string) => string | undefined = () => undefined;
  let titles: Promise<void> | undefined;
  const loadTitles = () =>
    (titles ??= catalogTitles()
      .then((t) => {
        title = t;
        if (open === 'Postcards' && el.isConnected) draw();
      })
      .catch(() => undefined));

  const stamp = (s: Stamp) => {
    const art = h('span', { class: 'courier-stamp-art' });
    art.innerHTML = stampSvg(s.kind); // the stamps' own art (courier/stampArt.ts), no outside text
    return h('li', { class: 'courier-stamp' }, art, h('span', { class: 'courier-stamp-words' }, stampText(s, title)));
  };

  const postcards = () => {
    const c = loadCourier();
    if (!c.postcards.length) return [emptyNote(EMPTY.Postcards)];
    void loadTitles();
    return [
      h(
        'ul',
        { class: 'courier-cards' },
        ...c.postcards.map((p) => {
          const look = PALETTES[p.world % PALETTES.length];
          return h(
            'li',
            { class: 'courier-postcard' },
            h('strong', { class: 'courier-postcard-name', style: `background:${look.sky};color:${look.ink}` }, postcardTitle(p)),
            p.stamps.length > 0 && h('ul', { class: 'courier-stamps', 'aria-label': 'Stamps' }, ...p.stamps.map(stamp)),
          );
        }),
      ),
    ];
  };

  const packages = () => {
    const c = loadCourier();
    if (!c.packages.length) return [emptyNote(EMPTY.Packages)];
    return [h('ul', { class: 'courier-cards' }, ...c.packages.map((p) => h('li', null, p)))];
  };

  // Setup's trips: a trip file saved or opened, and what happened, said aloud
  let said = '';
  const trips = () => {
    const c = loadCourier();
    const button = (words: string, act: () => void) => {
      const b = h('button', { class: 'courier-btn', type: 'button' }, words);
      b.addEventListener('click', act);
      return b;
    };
    const run = async (act: () => Promise<string | undefined> | string | undefined) => {
      const words = await act();
      if (words === undefined) return;
      said = words;
      draw();
      panel.querySelector<HTMLElement>('.courier-trips button')?.focus();
      spoken.textContent = words;
    };
    const load = () =>
      void run(async () => {
        const bytes = await pickCapsuleFile();
        return bytes ? arrivalText(await receiveFile(bytes)) : undefined;
      });
    const save = (make: () => Departure, words: string) => () =>
      void run(() => {
        const bytes = make();
        if (bytes === 'storage') return TRIP_UNSAVED_WORDS;
        if (!bytes) return undefined;
        saveCapsuleFile(bytes);
        return words;
      });
    const actions = h(
      'div',
      { class: 'courier-actions' },
      !c.out && button(SEND_WORDS, save(sendScoot, 'Scoot packed its satchel. Its trip file, SCOOT.SCT, is saved.')),
      button(LOAD_WORDS, load),
      c.visitor && button(VISITOR_HOME_WORDS, save(sendVisitorHome, 'The visitor is on its way home with its trip file, SCOOT.SCT.')),
      c.out &&
        button(
          CALL_HOME_WORDS,
          () => void run(() => (callHome() ? 'Scoot is home. A trip file from that trip still brings its postcards.' : TRIP_UNSAVED_WORDS)),
        ),
    );
    // what just happened comes first, so it shows without scrolling the panel
    return h('div', { class: 'courier-trips' }, h('p', { class: 'courier-said' }, said), ...tripStatus(c).map((t) => h('p', null, t)), actions);
  };

  const draw = () => {
    tabs.forEach((t, i) => {
      const on = SECTIONS[i] === open;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', `courier-tab-${open}`);
    if (open === 'Setup') {
      panel.replaceChildren(setup, trips());
      return;
    }
    panel.replaceChildren(...(open === 'Mail' ? mail() : open === 'Postcards' ? postcards() : packages()));
  };

  tabs.forEach((t, i) =>
    t.addEventListener('click', () => {
      open = SECTIONS[i];
      reading = undefined;
      asking = false;
      said = '';
      draw();
    }),
  );
  tablist.addEventListener('keydown', (e) => {
    const at = SECTIONS.indexOf(open);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: SECTIONS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = (to + SECTIONS.length) % SECTIONS.length;
    open = SECTIONS[i];
    reading = undefined;
    asking = false;
    draw();
    tabs[i].focus();
  });

  const onChange = () => {
    // a letter deleted on the PC while it is open here
    if (reading && !loadCourier().mail.some((m) => m.id === reading)) reading = undefined;
    if (el.isConnected && !asking) {
      const had = document.activeElement;
      draw();
      if (had instanceof HTMLElement && !had.isConnected) panel.focus();
    }
  };
  addEventListener(COURIER_CHANGED, onChange);
  draw();
  return {
    el,
    refresh: draw,
    dispose: () => removeEventListener(COURIER_CHANGED, onChange),
  };
}
