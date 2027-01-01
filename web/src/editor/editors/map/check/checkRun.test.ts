// Keeping a partial walkthrough's heat must preserve the findings the map's Level check already established.
import { expect, it } from 'vitest';
import { GameFiles } from '../../../../project/files';
import { findingKey, splitAccepted } from '../../../check/accepted';
import type { Finding } from '../../../check/findings';
import { testGame } from '../../../check/testGame';
import { Project } from '../../../core/project';
import { uploadSummary } from '../../../widgets/uploadChecklist';
import { keepBotHeat, type Saved } from './checkRun';

it('keeps earlier findings across two partial walkthroughs and replaces only the walkthrough note', () => {
  const project = Project.fromFiles(new GameFiles(testGame(['#SE#']).files));
  const map = 'test.map';
  const read = () => project.extras<Saved | undefined>(map, 'levelCheck', undefined)!;
  const trap: Finding = { check: 'stuck', severity: 'error', title: 'Trapped in the pit', where: { scene: 2, map } };
  const taste: Finding = { ...trap, check: 'maze', severity: 'warning', title: 'Maze' };
  keepBotHeat(project, map, 2, new Uint32Array(10000), 'First attempt');
  expect(uploadSummary(project).checked).toBe(0);
  project.setExtras(map, 'levelCheck', { ...read(), budget: 60, steadyMs: 300, stuck: [27], findings: [trap, taste, ...read().findings] });
  for (const note of ['Second attempt', 'Third attempt']) {
    keepBotHeat(project, map, 2, new Uint32Array(10000), note);
    expect(uploadSummary(project).checked).toBe(1);
    const saved = read();
    expect(saved).toMatchObject({ budget: 60, steadyMs: 300, stuck: [27], walkthroughNote: note });
    expect(saved.findings.map((f) => f.title)).toEqual([trap.title, taste.title, note]);
    const split = splitAccepted(saved.findings, saved.findings.map(findingKey));
    expect(split.open).toEqual([trap]);
  }
});
