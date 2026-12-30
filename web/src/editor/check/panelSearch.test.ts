// Exercise the map panel's actual worker request on a corridor where a bounded search needs exit guidance.
// Stays slow: both searches run the real engine rather than mocking the explorer.
import { afterEach, expect, it, vi } from 'vitest';
import { GameFiles } from '../../project/files';
import { Project } from '../core/project';
import { checkRun } from '../editors/map/check/checkRun';
import { runChecks } from './report';
import { testGame } from './testGame';
import type { CheckMessage, CheckRequest } from './worker';

vi.mock('../../achievements', () => ({ unlockAchievement: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('sends guidance so the panel finds an exit that an unguided search misses', async () => {
  const files = new GameFiles(
    testGame(['#'.repeat(90), '#' + '.'.repeat(88) + '#', '#' + '.'.repeat(88) + '#', '#' + '.'.repeat(43) + 'S' + '.'.repeat(42) + 'E#', '#'.repeat(90)])
      .files,
  );
  const project = new Project('panel-search', 'Test', 'test.gam', files);
  const setExtras = vi.spyOn(project, 'setExtras').mockImplementation(() => undefined);
  const postMessage = vi.fn<(request: CheckRequest) => void>();
  const terminate = vi.fn();
  const workers: PanelWorker[] = [];
  class PanelWorker {
    onmessage?: (event: MessageEvent<CheckMessage>) => void;
    onerror?: (event: ErrorEvent) => void;
    postMessage = postMessage;
    terminate = terminate;
    constructor() {
      workers.push(this);
    }
  }
  vi.stubGlobal('Worker', PanelWorker);
  const panel = checkRun(
    { project, file: 'test.map', scene: 2 },
    {
      runBtn: {} as HTMLButtonElement,
      bar: { removeAttribute: vi.fn() } as unknown as HTMLProgressElement,
      status: { classList: { remove: vi.fn() } } as unknown as HTMLParagraphElement,
      progressLine: {} as HTMLParagraphElement,
      clearFocus: vi.fn(),
      showToggles: vi.fn(),
      hidden: () => false,
      paint: vi.fn(),
      render: vi.fn(),
    },
  );
  const running = panel.run();
  expect(postMessage).toHaveBeenCalledTimes(1);
  const request = postMessage.mock.calls[0][0];
  expect(request.options).toMatchObject({ scene: 2, play: true, budgetMs: 15_000 });
  // Replace only the time limit with a place limit so host speed cannot change the outcome.
  const options = { ...request.options, budgetMs: Infinity, maxNodes: 150 };
  const workerFiles = new GameFiles(request.files);
  const unguided = await runChecks(workerFiles, { ...options, towardExits: false });
  const report = await runChecks(workerFiles, options);
  workers[0].onmessage?.({ data: { kind: 'done', report } } as MessageEvent<CheckMessage>);
  await running;

  expect(unguided.runs[0].exits).toEqual([]);
  expect(report.runs[0].exits).toContainEqual(expect.objectContaining({ link: 0, toScene: 1 }));
  expect(setExtras).toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledTimes(1);
}, 30_000);
