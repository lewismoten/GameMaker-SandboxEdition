// Keeps three text colors that failed axe's contrast check readable: each text color and the background
// it sits on are read from the stylesheets the page uses and measured (WCAG 2 ratio, 4.5:1).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function rgb(hex: string): number[] {
  const h = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
/** A filter's brightness(k), multiplied into each channel (sRGB, as browsers draw the shorthand). */
function dim(hex: string, k = 1): number[] {
  return rgb(hex).map((v) => Math.min(255, Math.round(v * k)));
}
function luminance([r, g, b]: number[]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function ratio(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

interface Rule {
  selectors: string[];
  /** The at-rules it sits in, outermost first ('' when unconditional). */
  at: string;
  decls: [string, string][];
}
const norm = (s: string): string => s.replace(/\s+/g, ' ').replace(/"/g, "'").trim();
/** Splits a selector list on its top-level commas (not those inside :is(...) or [attr='a,b']). */
function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (const c of list) {
    if (quote) quote = c === quote ? '' : quote;
    else if (c === "'" || c === '"') quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      out.push(norm(cur));
      cur = '';
      continue;
    }
    cur += c;
  }
  out.push(norm(cur));
  return out.filter(Boolean);
}
/** Every style rule in a stylesheet, in source order, with the at-rules around it. */
function parseRules(css: string): Rule[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  const open: string[] = [];
  let buf = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '{') {
      const prelude = norm(buf);
      buf = '';
      if (prelude.startsWith('@')) {
        open.push(prelude);
        continue;
      }
      const end = src.indexOf('}', i);
      const decls = src
        .slice(i + 1, end)
        .split(';')
        .map((d) => d.indexOf(':') > 0 && ([norm(d.slice(0, d.indexOf(':'))), norm(d.slice(d.indexOf(':') + 1))] as [string, string]))
        .filter((d): d is [string, string] => !!d);
      rules.push({ selectors: splitSelectors(prelude), at: open.join(' '), decls });
      i = end;
    } else if (c === '}') {
      open.pop();
      buf = '';
    } else buf += c;
  }
  return rules;
}
/**
 * The value `prop` gets from `selector` in a stylesheet: the last declaration wins, as in CSS. The
 * selector may share its rule with others (`.a, .b {`). `at` picks rules inside an at-rule such as
 * `@media (prefers-color-scheme: dark)`; by default only unconditional rules count.
 */
function cssValue(css: string, selector: string, prop: string, at = ''): string {
  let value: string | undefined;
  for (const rule of parseRules(css)) {
    if (rule.at !== norm(at) || !rule.selectors.includes(norm(selector))) continue;
    for (const [p, v] of rule.decls) if (p === prop) value = v;
  }
  if (value === undefined) throw new Error(`no ${prop} for ${selector}${at ? ` in ${at}` : ''}`);
  return value;
}
const read = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8');
/** A value's color: a hex as is, `var(--x)` looked up in `vars`, or the last hex of a layered background. */
function color(value: string, vars?: (name: string) => string): string {
  const v = /^var\((--[\w-]+)\)$/.exec(value);
  if (v && vars) return color(vars(v[1]), vars);
  const hexes = value.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi);
  if (!hexes) throw new Error(`no color in ${value}`);
  return hexes[hexes.length - 1];
}

const EDITOR = './editor/shell/editor.css';
const INTEGRATOR = './editor/editors/integrator/integrator.css';
const DISKS = './desk/disks/diskBox.css';
const RECORDING = './editor/editors/recording/recording.css';

describe('text colors that once failed contrast', () => {
  it('keeps the Save first file name and field border readable on the dialog paper', () => {
    const css = read('./retro/saveFirst.css');
    const field = '.save-first .sf-name';
    const box = '.save-first .sf-box';
    expect(cssValue(css, field, 'color')).toBe('inherit');
    const fill = rgb(color(cssValue(css, field, 'background')));
    const border = rgb(color(cssValue(css, field, 'border')));
    const ink = color(cssValue(css, box, 'color'), (name) => cssValue(css, box, name));
    expect(ratio(rgb(ink), fill)).toBeGreaterThanOrEqual(4.5);
    for (const adjacent of [fill, rgb(color(cssValue(css, box, 'background')))]) {
      expect(ratio(border, adjacent)).toBeGreaterThanOrEqual(3);
    }
  });

  it('Integrator help text sits on the board navy in both themes', () => {
    const css = read(INTEGRATOR);
    // .grator-tips sits inside .grator-board-wrap (integrator.ts), whose navy no theme changes
    const ink = color(cssValue(css, '.grator-tips', 'color'));
    const navy = color(cssValue(css, '.grator-board-wrap', 'background'));
    expect(ratio(rgb(ink), rgb(navy))).toBeGreaterThanOrEqual(4.5);
  });

  it('the blank disk label reads on its paper, dimmed as the disk rows dim it', () => {
    const css = read(DISKS);
    const ink = color(cssValue(css, ".floppy[data-kind='blank'] .label", 'color'));
    // the label's base layer, under its printed band and 1px ruled lines
    const paper = color(cssValue(css, '.floppy .label', 'background'));
    for (const sel of ['.disk-row .floppy', '.disk-row .floppy.spare']) {
      // brightness() darkens the ink and the paper together
      const k = Number(/brightness\(([\d.]+)\)/.exec(cssValue(css, sel, 'filter'))?.[1]);
      expect(k, sel).toBeGreaterThan(0);
      expect(ratio(dim(ink, k), dim(paper, k)), sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  // the timeline sits in the editor page and in dialogs, so the clock must read on each surface
  const surfaces = ['--bg', '--panel', '--panel-2'];
  it('the demo play clock reads on the light panels', () => {
    const editor = read(EDITOR);
    const ink = color(cssValue(read(RECORDING), '.rec-tl-clock', 'color'));
    for (const s of surfaces) expect(ratio(rgb(ink), rgb(color(cssValue(editor, ':root', s)))), s).toBeGreaterThanOrEqual(4.5);
  });

  it('the demo play clock reads on the dark panels, chosen or following the system', () => {
    const editor = read(EDITOR);
    const rec = read(RECORDING);
    const dark = '@media (prefers-color-scheme: dark)';
    const cases = [
      { ink: cssValue(rec, ":root[data-theme='dark'] .rec-tl-clock", 'color'), vars: (s: string) => cssValue(editor, ":root[data-theme='dark']", s) },
      {
        ink: cssValue(rec, ":root[data-theme='auto'] .rec-tl-clock", 'color', dark),
        vars: (s: string) => cssValue(editor, ":root[data-theme='auto']", s, dark),
      },
    ];
    for (const { ink, vars } of cases) for (const s of surfaces) expect(ratio(rgb(color(ink)), rgb(color(vars(s)))), s).toBeGreaterThanOrEqual(4.5);
  });
});

describe('focus rings that once failed contrast', () => {
  it('the stacks label ring keeps a dark band each side over the shelf wood, in every theme', () => {
    const room = read('./library/libraryRoom.css');
    const lib = read('./library/library.css');
    const sel = '.lib-o-stacks:focus-visible .lib-tag';
    const at = '@media (width > 700px)';
    const px = (v: string) => Number(/(\d+(?:\.\d+)?)px/.exec(v)?.[1]);
    const ring = px(cssValue(room, sel, 'outline', at)) + px(cssValue(room, sel, 'outline-offset', at));
    const shadow = cssValue(room, sel, 'box-shadow', at);
    // the shadow's spread (its fourth length) reaches past the ring, so the ring never touches the wood
    expect(px(shadow.split(' ')[3])).toBeGreaterThan(ring);
    const focus = color(cssValue(read(EDITOR), ':root', '--focus'));
    const themes = [
      ['main.library', ''],
      [":root[data-theme='dark'] main.library", ''],
      [":root[data-theme='auto'] main.library", '@media (prefers-color-scheme: dark)'],
    ];
    for (const [scope, media] of themes) {
      const band = color(/var\(--[\w-]+\)/.exec(shadow)?.[0] ?? shadow, (name) => cssValue(lib, scope, name, media));
      expect(ratio(rgb(focus), rgb(band)), scope).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('focus rings that once failed contrast on the Save first paper', () => {
  it('keeps a dark band each side of the ring, on the desk and the DOS page', () => {
    const css = read('./retro/saveFirst.css');
    const sel = '.save-first :focus-visible';
    const box = '.save-first .sf-box';
    const px = (v: string) => Number(/(\d+(?:\.\d+)?)px/.exec(v)?.[1]);
    const ring = px(cssValue(css, sel, 'outline')) + px(cssValue(css, sel, 'outline-offset'));
    const shadow = cssValue(css, sel, 'box-shadow');
    expect(px(shadow.split(' ')[3])).toBeGreaterThan(ring);
    const vars = (name: string) => cssValue(css, box, name);
    const band = rgb(color(/var\(--[\w-]+\)/.exec(shadow)?.[0] ?? shadow, vars));
    const paper = rgb(color(cssValue(css, box, 'background')));
    // the desk's ring is the editor's --focus; the DOS page, which has none, gets the fallback
    const fallback = color(/var\(--focus, (#[0-9a-f]+)\)/i.exec(cssValue(css, sel, 'outline'))?.[1] ?? '');
    for (const focus of [color(cssValue(read(EDITOR), ':root', '--focus')), fallback]) {
      expect(ratio(rgb(focus), band)).toBeGreaterThanOrEqual(3);
    }
    expect(ratio(band, paper)).toBeGreaterThanOrEqual(3);
  });
});

describe('cssValue', () => {
  it('finds a selector grouped with others, on one line or split across lines', () => {
    const css = '.a, .b { color: #111111; }\n.c,\n.d[data-x="1,2"] {\n  color: #222222;\n}\n.e:is(.f, .g) { color: #333 }';
    expect(cssValue(css, '.b', 'color')).toBe('#111111');
    expect(cssValue(css, ".d[data-x='1,2']", 'color')).toBe('#222222');
    expect(cssValue(css, '.e:is(.f, .g)', 'color')).toBe('#333');
    expect(() => cssValue(css, '.f', 'color')).toThrow('no color for .f');
  });

  it('lets the last rule win, and keeps rules inside at-rules apart', () => {
    const css =
      '/* .a { color: #000000 } */\n.a { color: #111111; }\n@media (prefers-color-scheme: dark) {\n  .a { color: #222222; }\n}\n.b, .a { color: #333333; }';
    expect(cssValue(css, '.a', 'color')).toBe('#333333');
    expect(cssValue(css, '.a', 'color', '@media (prefers-color-scheme: dark)')).toBe('#222222');
  });
});
