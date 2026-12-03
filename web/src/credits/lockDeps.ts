// Reads package-lock.json for the Credits page: every package, its version and license, and
// which of web/package.json's own packages pull it in. Pure, so scripts/credits.ts writes
// deps.json with it and deps.test.ts checks deps.json against the lockfile with it.

interface LockPackage {
  resolved?: string;
  link?: boolean;
  devDependencies?: Record<string, string>;
  version?: string;
  license?: string;
  dev?: boolean;
  optional?: boolean;
  os?: string[];
  cpu?: string[];
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

export interface Lockfile {
  packages: Record<string, LockPackage>;
}

/** One package on the page. */
export interface Dep {
  name: string;
  version: string;
  license: string;
  /** Shipped in the site or the downloads (web/package.json "dependencies"), or only used to build and test. */
  runtime: boolean;
  /** One of web/package.json's own packages. */
  direct: boolean;
  /** The direct packages that pull it in (empty for a direct one). */
  usedBy: string[];
  author?: string;
  repo?: string;
}

export interface DepsFile {
  note: string;
  deps: Dep[];
  /** Prebuilt binaries for one OS and CPU each (esbuild, Rollup…): npm installs only the one that fits. */
  platformBuilds: { name: string; version: string; license: string }[];
}

export const nameOf = (path: string) => path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);

/** Where Node would find `dep` required from the package at `from` (a lockfile path). */
function resolveIn(lock: Lockfile, from: string, dep: string): string | undefined {
  let base = from;
  for (;;) {
    const at = `${base ? `${base}/` : ''}node_modules/${dep}`;
    if (lock.packages[at]) return at;
    if (!base) return undefined;
    const cut = base.lastIndexOf('/');
    base = cut < 0 ? '' : base.slice(0, cut);
  }
}

const isPlatformBuild = (p: LockPackage) => !!p.optional && !!(p.os || p.cpu);

/** The package list from the lockfile alone: names, versions, licenses and who uses what. */
export function depsFromLock(lock: Lockfile): { deps: Dep[]; platformBuilds: DepsFile['platformBuilds'] } {
  const workspace = lock.packages.web ? 'web' : '';
  const root = lock.packages[workspace];
  // the repository root holds the dev-only tools, the app its build tools and the SDK workspaces
  const top = workspace && lock.packages[''] ? lock.packages[''] : undefined;
  const direct = [...new Set([...[root, top].flatMap((p) => [...Object.keys(p?.dependencies ?? {}), ...Object.keys(p?.devDependencies ?? {})])])];
  // what ships is the SDK workspaces and what they depend on; the app's build tools are tools
  const sdkQueue = Object.keys(root.dependencies ?? {})
    .map((d) => resolveIn(lock, workspace, d))
    .filter((at): at is string => !!at && !!lock.packages[at].link);
  const shipped = new Set(sdkQueue);
  for (const seen = new Set(sdkQueue); sdkQueue.length;) {
    const installed = lock.packages[sdkQueue.shift()!];
    const source = installed.link && installed.resolved ? installed.resolved : undefined;
    const p = source ? lock.packages[source] : installed;
    for (const d of Object.keys({ ...p.dependencies, ...p.optionalDependencies })) {
      const at = resolveIn(lock, source ?? '', d);
      if (!at || seen.has(at)) continue;
      seen.add(at);
      sdkQueue.push(at);
      shipped.add(at);
    }
  }
  const usedBy = new Map<string, Set<string>>();
  for (const name of direct) {
    const start = resolveIn(lock, workspace, name);
    const queue = start ? [start] : [];
    const seen = new Set(queue);
    while (queue.length) {
      const path = queue.shift()!;
      const installed = lock.packages[path];
      const source = installed.link && installed.resolved ? installed.resolved : path;
      const p = lock.packages[source];
      for (const d of Object.keys({ ...p.dependencies, ...p.optionalDependencies })) {
        const at = resolveIn(lock, source, d);
        if (!at || seen.has(at)) continue;
        seen.add(at);
        queue.push(at);
        if (!usedBy.has(at)) usedBy.set(at, new Set());
        usedBy.get(at)!.add(name);
      }
    }
  }
  // one row per name and version: npm nests a copy under each parent it can't hoist for
  const byKey = new Map<string, Dep>();
  const platformBuilds = new Map<string, DepsFile['platformBuilds'][number]>();
  for (const [path, installed] of Object.entries(lock.packages)) {
    if (!path.includes('node_modules/')) continue;
    if (installed.link && installed.resolved === workspace) continue;
    const p = installed.link && installed.resolved ? lock.packages[installed.resolved] : installed;
    const name = nameOf(path);
    const license = p.license ?? 'not stated';
    const version = p.version ?? '';
    const key = `${name}@${version}`;
    if (isPlatformBuild(p)) {
      if (!platformBuilds.has(key)) platformBuilds.set(key, { name, version, license });
      continue;
    }
    const isDirect = path === `node_modules/${name}` && direct.includes(name);
    const users = isDirect ? [] : [...(usedBy.get(path) ?? [])];
    const copy = byKey.get(key);
    if (copy) {
      copy.runtime ||= shipped.has(path);
      copy.direct ||= isDirect;
      copy.usedBy = copy.direct ? [] : [...new Set([...copy.usedBy, ...users])].sort();
      continue;
    }
    byKey.set(key, { name, version, license, runtime: shipped.has(path), direct: isDirect, usedBy: users.sort() });
  }
  const deps = [...byKey.values()];
  const order = (a: { name: string; version: string }, b: { name: string; version: string }) =>
    a.name.localeCompare(b.name) || a.version.localeCompare(b.version);
  return { deps: deps.sort(order), platformBuilds: [...platformBuilds.values()].sort(order) };
}
