// Select the release manifest and lockfile scope for npm sbom.
// Packages carry their manifest version; site releases never bump web/package.json, so the site's
// component takes the requested release version (or `next` when none is given).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TARGETS } from './git';

export function sbomTarget(id: string, root: string, requested?: string) {
  if (!Object.hasOwn(TARGETS, id)) return undefined;
  const { manifest } = TARGETS[id];
  const pkg = manifest ? (JSON.parse(readFileSync(join(root, manifest), 'utf8')) as { name: string; version: string }) : undefined;
  const name = pkg ? pkg.name : 'gamemaker-sandbox-edition';
  const version = pkg ? pkg.version : (requested ?? 'next');
  const args = ['sbom', '--sbom-format', 'cyclonedx', '--package-lock-only', '--omit=dev'];
  if (manifest) args.push('-w', name);
  return {
    args,
    fileVersion: version,
    component: { type: manifest ? 'library' : 'application', name, version, purl: `pkg:npm/${name.replace(/^@/, '%40')}@${encodeURIComponent(version)}` },
  };
}
