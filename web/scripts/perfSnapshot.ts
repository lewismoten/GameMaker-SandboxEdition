// What perfMemory.ts reads from a V8 heap snapshot: {name: [count, bytes]} for the objects in it, and how
// many DOM nodes are detached (off the page but still held). Chromium marks those with the node field
// `detachedness` (2 = detached); older versions named them "Detached <tag>" instead.

export interface HeapSnapshot {
  snapshot: { meta: { node_fields: string[] } };
  nodes: number[];
  strings: string[];
}

const SYNTHETIC = 9;
const DETACHED = 2;

export function summarizeSnapshot(snap: HeapSnapshot): { by: Map<string, [number, number]>; detached: number } {
  const f = snap.snapshot.meta.node_fields;
  const [iType, iName, iSize, iDetached] = [f.indexOf('type'), f.indexOf('name'), f.indexOf('self_size'), f.indexOf('detachedness')];
  const by = new Map<string, [number, number]>();
  let detached = 0;
  for (let i = 0; i < snap.nodes.length; i += f.length) {
    const name = snap.strings[snap.nodes[i + iName]];
    if (snap.nodes[i + iType] === SYNTHETIC) continue;
    if (iDetached >= 0 ? snap.nodes[i + iDetached] === DETACHED : name.startsWith('Detached ')) detached++;
    const e = by.get(name) ?? [0, 0];
    e[0]++;
    e[1] += snap.nodes[i + iSize];
    by.set(name, e);
  }
  return { by, detached };
}
