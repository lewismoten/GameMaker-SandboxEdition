// The Before You Upload checklist mirrors Appendix B line for line, and judges a line from its checks.
import { describe, expect, it } from 'vitest';
import { UPLOAD } from '../../manual/ultimate/chaptersCraft';
import { GameFiles } from '../../project/files';
import { findingKey } from '../check/accepted';
import type { Finding } from '../check/findings';
import { testGame } from '../check/testGame';
import { Project } from '../core/project';
import { APPENDIX_B, itemState, uploadSummary } from './uploadChecklist';

describe('the Before You Upload checklist', () => {
  it('drops a reviewed suggestion from the overview count and keeps a previously accepted trap', () => {
    const project = Project.fromFiles(new GameFiles(testGame(['#SE#']).files));
    const findings: Finding[] = [
      { check: 'steady', severity: 'warning', title: 'Slower hands', where: { scene: 2 } },
      { check: 'stuck', severity: 'error', title: 'Trapped in the pit', where: { scene: 2 } },
    ];
    project.setExtras('test.map', 'levelCheck', { findings });
    expect(uploadSummary(project).problems).toBe(2);
    project.setExtras(project.gam, 'acceptedFindings', findings.map(findingKey));
    expect(uploadSummary(project).problems).toBe(1);
  });

  it('has every line of Appendix B, in order', () => {
    const rows = [...UPLOAD.html.matchAll(/<tr><td>☐<\/td><td>(.*?)<\/td><\/tr>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
    expect(APPENDIX_B.map((i) => i.text)).toEqual(rows);
  });

  it('ticks the help and screens lines from their checks', () => {
    const help = APPENDIX_B.find((i) => i.checks.includes('help-keys'))!;
    expect(itemState(help, [{ check: 'help-keys', severity: 'warning', title: '', where: {} }], true).kind).toBe('problems');
    const readable = APPENDIX_B.find((i) => i.checks.includes('text-contrast'))!;
    expect(itemState(readable, [], false).kind).toBe('clear');
  });

  it('ticks a line only when its checks found nothing, and leaves play lines for the playtest', () => {
    const stuck = APPENDIX_B.find((i) => i.text.startsWith('Nowhere to get stuck'))!;
    expect(itemState(stuck, [{ check: 'stuck', severity: 'error', title: '', where: {} }], true)).toEqual({ kind: 'problems', count: 1 });
    expect(itemState(stuck, [], true).kind).toBe('clear');
    expect(itemState(stuck, [], false).kind).toBe('unchecked');
    expect(
      itemState(
        APPENDIX_B.find((i) => i.text.startsWith('The demo plays'))!,
        [],
        true,
      ).kind,
    ).toBe('manual');
  });
});
