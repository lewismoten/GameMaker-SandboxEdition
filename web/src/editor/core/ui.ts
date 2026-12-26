// Small DOM helpers for the editor.
import { tickDuration, type TickDuration } from './duration';

type Child = Node | string | number | false | null | undefined | Child[];
type Attrs = Record<string, unknown> & { class?: string; style?: string; dataset?: Record<string, string> };

/** h('button', { class: 'x', onclick: fn }, 'Label') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    /* eslint-disable @typescript-eslint/no-base-to-string -- attribute values are strings, numbers or true */
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    /* eslint-enable @typescript-eslint/no-base-to-string */
  }
  append(el, children);
  return el;
}

function append(el: Node, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
}

/** On keydown, keep a held Enter from clicking a different button after focus moves. */
export function keepEnterOnButton({ key, repeat, code, location, target }: KeyboardEvent): void {
  if (key !== 'Enter' || repeat) return;
  const held = new AbortController();
  const options = { capture: true, signal: held.signal };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || (code ? e.code !== code : e.location !== location)) return;
    if (e.type === 'keyup' || !e.repeat) held.abort();
    else if (e.target instanceof HTMLButtonElement && e.target !== target) e.preventDefault();
  };
  window.addEventListener('keydown', onKey, options);
  window.addEventListener('keyup', onKey, options);
  // The matching keyup may happen in another window.
  window.addEventListener('blur', () => held.abort(), { signal: held.signal });
}

export function clear(el: Element, ...children: Child[]): void {
  el.replaceChildren();
  append(el, children);
}

/** Saves `data` as the file `name` (a Blob keeps its own type). */
export function download(name: string, data: Uint8Array | string | Blob, type = 'application/octet-stream'): void {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function pickFiles(opts: { multiple?: boolean; directory?: boolean; accept?: string } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', multiple: opts.multiple ?? true, accept: opts.accept });
    if (opts.directory) input.setAttribute('webkitdirectory', '');
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

/** How long a toast stays: long enough to read (about 15 characters a second), at most 30 s. */
export function toastMs(message: string, kind: 'info' | 'error' = 'info'): number {
  return Math.min(30000, Math.max(kind === 'error' ? 8000 : 4000, 2000 + message.length * 65));
}

// Each native modal owns its notices: body siblings are inert while showModal() is active.
const toastHosts = new WeakMap<Element, HTMLElement>();
const recentNotices = new WeakMap<HTMLElement, Map<string, { at: number; el: HTMLElement; close: () => void }>>();
function noticesIn(parent: Element): HTMLElement {
  let host = toastHosts.get(parent);
  if (!host) {
    host = parent.appendChild(h('div', { class: 'toasts' }));
    toastHosts.set(parent, host);
    recentNotices.set(host, new Map());
  }
  return host;
}
/**
 * Which transient toasts (oldest first) make way for the newest: all but the newest `keep`, except
 * that the newest error stays until its own time is up, so a following "Added 2 files." or "Saved."
 * can't wipe the reason something failed (a phone otherwise shows only one).
 */
export function crowdedOut(kinds: readonly ('info' | 'error')[], keep: number): number[] {
  const lastError = kinds.lastIndexOf('error');
  return kinds.map((_, i) => i).filter((i) => i < kinds.length - keep && i !== lastError);
}

/** Shows a message for a while. */
export function toast(message: string, kind: 'info' | 'error' = 'info', opts: { repeat?: boolean } = {}): void {
  // An action may close its dialog immediately after toast(); choose the surviving destination after that action.
  queueMicrotask(() => void notice(message, kind, opts));
}

/**
 * Like toast, and the returned function closes the message early. Rapid identical bursts coalesce for one second, not forever.
 * `page` keeps it on the page even while a dialog is open, so closing that dialog doesn't take the message with it.
 */
export function notice(message: string, kind: 'info' | 'error' = 'info', opts: { persistent?: boolean; repeat?: boolean; page?: boolean } = {}): () => void {
  const toastHost = noticesIn((!opts.page && [...document.querySelectorAll(':modal')].at(-1)) || document.body);
  const recent = recentNotices.get(toastHost)!;
  const key = `${kind}:${!!opts.persistent}:${message}`;
  const now = performance.now();
  const previous = recent.get(key);
  if (!opts.repeat && !opts.persistent && previous?.el.isConnected && now - previous.at < 1000) return previous.close;
  for (const [k, v] of recent) if (!v.el.isConnected || now - v.at >= 1000) recent.delete(k);
  const close = h('button', { class: 'toast-close', 'aria-label': 'Dismiss', title: 'Dismiss' }, '×');
  // Only the message is live, not the other toasts or their Dismiss controls. Populate after attachment.
  const spoken = h('span', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  const t = h(
    'div',
    { class: `toast ${kind}`, dataset: { persistent: String(!!opts.persistent) } },
    h('span', { 'aria-hidden': 'true' }, message),
    spoken,
    close,
  );
  toastHost.append(t);
  let timer = 0;
  const announced = window.setTimeout(() => {
    if (t.isConnected) spoken.textContent = message;
  }, 0);
  const stop = () => clearTimeout(timer);
  const remove = () => {
    stop();
    clearTimeout(announced);
    t.remove();
  };
  recent.set(key, { at: now, el: t, close: remove });
  // never a tall pile over the page: the newest three stay, on a phone only the newest (plus the newest error)
  const keep = window.matchMedia('(max-width: 430px)').matches ? 1 : 3;
  const transient = [...toastHost.querySelectorAll<HTMLElement>('.toast[data-persistent="false"]')];
  const kinds = transient.map((el) => (el.classList.contains('error') ? 'error' : 'info'));
  for (const old of crowdedOut(kinds, keep)) transient[old].remove();
  const start = () => {
    stop();
    if (!opts.persistent) timer = window.setTimeout(remove, toastMs(message, kind));
  };
  close.addEventListener('click', remove);
  t.addEventListener('pointerenter', stop);
  t.addEventListener('pointerleave', start);
  t.addEventListener('focusin', stop);
  t.addEventListener('focusout', start);
  start();
  return remove;
}

let modalHeadingId = 0;

/** A modal <dialog>. Resolves with the value passed to close(). */
export function modal<T>(title: string, build: (close: (v: T | undefined) => void) => Child, onDismiss?: () => void): Promise<T | undefined> {
  return new Promise((resolve) => {
    const headingId = `modal-heading-${++modalHeadingId}`;
    const dlg = h('dialog', { class: 'modal', 'aria-labelledby': headingId });
    const close = (v: T | undefined) => {
      dlg.close();
      dlg.remove();
      resolve(v);
    };
    const dismiss = onDismiss ?? (() => close(undefined));
    // Keep the native cancel action, but do not send Escape to the screen underneath.
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') e.stopPropagation();
    });
    // A button that closes the dialog returns focus to its opener: hold Enter there until release.
    dlg.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) keepEnterOnButton(e);
      },
      true,
    );
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      dismiss();
    });
    append(dlg, [
      h(
        'header',
        { class: 'modal-head' },
        h('h2', { id: headingId }, title),
        h('button', { class: 'modal-close', 'aria-label': 'Close', title: 'Close (Esc)', onclick: dismiss }, '×'),
      ),
      build(close),
    ]);
    document.body.append(dlg);
    focusableListAreas(dlg, title);
    dlg.showModal();
  });
}

/** A scrolling list area of a phone-sized dialog (data-list-area) takes the keyboard, so arrow keys can scroll it. */
function focusableListAreas(dlg: HTMLElement, title: string): void {
  for (const area of dlg.querySelectorAll<HTMLElement>('[data-list-area]')) {
    if (!area.hasAttribute('tabindex')) area.tabIndex = 0;
    if (area.tagName === 'DIV' && !area.hasAttribute('role') && !area.hasAttribute('aria-label')) {
      area.setAttribute('role', 'region');
      area.setAttribute('aria-label', title);
    }
  }
}

export async function promptText(title: string, label: string, value = '', pattern?: string): Promise<string | undefined> {
  return modal<string>(title, (close) => {
    const input = h('input', { type: 'text', value, required: true, pattern, autofocus: true, onfocus: (e: Event) => (e.target as HTMLInputElement).select() });
    // Chrome may focus the dialog's input before it is shown (opened from the keyboard), losing the
    // selection, so typing would add to the name: select it again once the dialog is open.
    requestAnimationFrame(() => {
      if (!input.isConnected) return;
      input.focus();
      input.setSelectionRange(0, input.value.length);
    });
    const form = h(
      'form',
      {
        method: 'dialog',
        onsubmit: (e: Event) => {
          e.preventDefault();
          if (input.reportValidity()) close(input.value.trim());
        },
      },
      h('label', null, label, input),
      h(
        'div',
        { class: 'buttons' },
        h('button', { type: 'button', onclick: () => close(undefined) }, 'Cancel'),
        h('button', { type: 'submit', class: 'primary' }, 'OK'),
      ),
    );
    return form;
  });
}

export async function confirmDialog(title: string, message: string, ok = 'OK'): Promise<boolean> {
  const r = await modal<boolean>(title, (close) => [
    h('p', null, message),
    h('div', { class: 'buttons' }, h('button', { onclick: () => close(false) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(true) }, ok)),
  ]);
  return !!r;
}

/** A confirmation naming many things: one line each in a list that scrolls by itself, so the title and buttons stay in view. */
export async function confirmList(title: string, message: string, items: readonly string[], ok = 'OK'): Promise<boolean> {
  const r = await modal<boolean>(title, (close) => [
    h('p', null, message),
    h('ul', { class: 'confirm-list', 'aria-label': title, 'data-list-area': '' }, ...items.map((item) => h('li', null, item))),
    h('div', { class: 'buttons' }, h('button', { onclick: () => close(false) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(true) }, ok)),
  ]);
  return !!r;
}

let durationFieldId = 0;

/** Labeled number input bound to get/set, with optional live timer conversion. */
export function numberField(
  label: string,
  get: () => number,
  set: (v: number) => void,
  opts: { min?: number; max?: number; step?: number; title?: string; time?: TickDuration } = {},
): HTMLLabelElement {
  const input = h('input', {
    type: 'number',
    value: String(get()),
    min: opts.min,
    max: opts.max,
    step: opts.step ?? 1,
    'aria-label': opts.time ? label || opts.title : label ? undefined : opts.title,
  });
  const hint = opts.time ? h('small', { class: 'field-duration', id: `field-duration-${++durationFieldId}` }) : undefined;
  const updateDuration = () => {
    if (!hint || !opts.time) return;
    const value = Number(input.value);
    hint.textContent = tickDuration(value, opts.time);
    hint.title = tickDuration(value, opts.time, true);
    input.title = [opts.title, hint.title].filter(Boolean).join('\n');
  };
  if (hint) {
    input.setAttribute('aria-describedby', hint.id);
    input.addEventListener('input', updateDuration);
    updateDuration();
  }
  input.addEventListener('change', () => {
    let v = Math.round(Number(input.value) || 0);
    if (opts.min !== undefined) v = Math.max(opts.min, v);
    if (opts.max !== undefined) v = Math.min(opts.max, v);
    input.value = String(v);
    set(v);
    updateDuration();
  });
  return h('label', { class: 'field', title: opts.title }, h('span', null, label), input, hint);
}

export function checkField(label: string, get: () => boolean, set: (v: boolean) => void, title?: string): HTMLLabelElement {
  const input = h('input', { type: 'checkbox', checked: get() });
  input.addEventListener('change', () => set(input.checked));
  return h('label', { class: 'check', title }, input, h('span', null, label));
}

export function selectField<T extends string | number>(
  label: string,
  options: [T, string][],
  get: () => T,
  set: (v: T) => void,
  title?: string,
): HTMLLabelElement {
  const sel = h(
    'select',
    { 'aria-label': label ? undefined : title },
    ...options.map(([v, text]) => h('option', { value: String(v), selected: v === get() }, text)),
  );
  sel.addEventListener('change', () => {
    const opt = options.find(([v]) => String(v) === sel.value);
    if (opt) set(opt[0]);
  });
  return h('label', { class: 'field', title }, h('span', null, label), sel);
}

export function textField(label: string, get: () => string, set: (v: string) => void, opts: { maxLength?: number; title?: string } = {}): HTMLLabelElement {
  const input = h('input', { type: 'text', value: get(), maxLength: opts.maxLength });
  input.addEventListener('change', () => set(input.value));
  return h('label', { class: 'field', title: opts.title }, h('span', null, label), input);
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number): (...a: A) => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return (...a: A) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}
