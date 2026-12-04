// lastPlace: a guided tour's demo pages are not remembered, so ending a tour on the Overview
// leaves the visitor on the view they had, not on the kind of file the tour showed last.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../core/project';
import { noteLastPlace, resumeLastPlace } from './lastPlace';

const classes = new Set<string>();
const store = new Map<string, string>();
const loc = { hash: '', pathname: '/', search: '' };

beforeEach(() => {
  classes.clear();
  store.clear();
  vi.stubGlobal('location', loc);
  vi.stubGlobal('history', { replaceState: (_s: unknown, _t: string, url: string) => (loc.hash = url.slice(url.indexOf('#'))) });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => classes.has(c) } } });
});
afterEach(() => vi.unstubAllGlobals());

const mine = { id: 'mine', files: new Map([['mygame.map', {}]]) } as unknown as Project;

describe('last place', () => {
  it('remembers a file opened outside a tour', () => {
    loc.hash = '#/p/look:logic/kitchen.map';
    noteLastPlace();
    loc.hash = '#/p/mine';
    resumeLastPlace(mine);
    expect(loc.hash).toBe('#/p/mine?assets=map');
  });

  it('does not remember the pages a tour shows', () => {
    loc.hash = '#/p/mine';
    noteLastPlace();
    classes.add('tour-on');
    loc.hash = '#/p/look:logic/kitchen.map';
    noteLastPlace();
    classes.delete('tour-on');
    loc.hash = '#/p/mine';
    expect(resumeLastPlace(mine)).toBeUndefined();
    expect(loc.hash).toBe('#/p/mine');
  });
});
