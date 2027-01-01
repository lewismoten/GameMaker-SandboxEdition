"""Controlled fixtures for the local nightly runner; no network or game assets."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest import mock

from nightly_test_support import SOURCE_ENV, child_loader_source, load_runner as load_module, runner_path


class ComparisonTests(unittest.TestCase):
    def test_actual_bytes_and_missing_files_fail(self):
        self.assertTrue(runner_path().exists(), 'nightly implementation missing')
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            a, b = Path(tmp) / 'a', Path(tmp) / 'b'
            a.mkdir()
            b.mkdir()
            (a / 'GAME.GAM').write_bytes(b'abcd')
            (b / 'GAME.GAM').write_bytes(b'abXd')
            result = module.compare_disks(a, b)
            self.assertEqual(result['status'], 'FAIL')
            self.assertEqual(result['differences'][0]['first_byte'], 2)
            self.assertNotEqual(result['a']['GAME.GAM']['sha256'], result['b']['GAME.GAM']['sha256'])
            (b / 'GAME.GAM').unlink()
            self.assertEqual(module.compare_disks(a, b)['status'], 'FAIL')
            (b / 'GAME.GAM').write_bytes(b'abcd')
            self.assertEqual(module.compare_disks(a, b)['status'], 'PASS')

    def test_selected_candidate_runner_reaches_cases_and_child_workers(self):
        marker = 'scratch candidate runner selected'
        with tempfile.TemporaryDirectory() as tmp:
            scratch = Path(tmp) / 'candidate.py'
            scratch.write_text(runner_path().read_text()
                               + f'\n\ndef compare_disks(a, b):\n    raise AssertionError({marker!r})\n')
            with mock.patch.dict(os.environ, {SOURCE_ENV: str(scratch)}):
                result = unittest.TestResult()
                ComparisonTests('test_actual_bytes_and_missing_files_fail').run(result)
                child = subprocess.run([sys.executable, '-c', child_loader_source() + 'm.compare_disks(None, None)\n'],
                                       capture_output=True, text=True, timeout=30)
        self.assertEqual(len(result.failures), 1, result.errors)
        self.assertIn(marker, result.failures[0][1])
        self.assertNotEqual(child.returncode, 0)
        self.assertIn(marker, child.stderr)
        with mock.patch.dict(os.environ):
            os.environ.pop(SOURCE_ENV, None)
            self.assertEqual(runner_path(), Path(__file__).resolve().with_name('nightly.py'))


class OrchestrationTests(unittest.TestCase):
    def test_passing_full_vitest_report_keeps_a_bounded_summary(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            log = root / 'vitest.log'
            content = b'x' * (4 * 1024 * 1024) + b'\nTests 12 passed | 2 skipped\n'
            log.write_bytes(content)
            validation = module.Validation(root, 'tested', 'base')
            validation.steps.append({'name': 'full-vitest', 'status': 'PASS', 'log': str(log)})
            report = validation.report()
            self.assertIn('Tests 12 passed | 2 skipped', report)
            self.assertIn('[log truncated]', report)
            self.assertLess(len(report), 11000)
            self.assertEqual(log.read_bytes(), content)

    def test_failed_log_excerpt_keeps_a_bounded_tail(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            log = root / 'failure.log'
            validation = module.Validation(root, 'tested', 'base')
            validation.steps.append({'name': 'fixture', 'status': 'FAIL', 'log': str(log)})
            for content, expected in [
                (b'x' * (4 * 1024 * 1024) + b'END', 'x' * (8192 - 3) + 'END'),
                (b'first\n' + b'last\n' * 40, '\n'.join(['last'] * 40)),
            ]:
                log.write_bytes(content)
                excerpt = validation.report().split('```text\n')[1].split('\n```')[0]
                self.assertEqual(len(excerpt), len('[log truncated]\n') + len(expected))
                self.assertEqual(excerpt, '[log truncated]\n' + expected)
                self.assertEqual(log.read_bytes(), content)

    def test_partial_success_never_reports_overall_pass(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def execute(cmd, cwd, log, env):
                log.write_text('fixture')
                return 0
            validation = module.Validation(root, 'tested', 'base', execute=execute)
            validation.step('installation-only', ['true'], root)
            self.assertEqual(validation.status(), 'RUNNING')
            self.assertNotIn('Overall: **PASS**', validation.report())

    def test_report_continues_after_failure_and_never_hides_skips(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'Validation'), 'validation orchestration missing')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            a, b = root / 'a', root / 'b'
            for source in (a, b):
                (source / 'games/demo/disk').mkdir(parents=True)
                (source / 'games/demo/walkthrough.json').write_text('{}')
                (source / 'games/demo/disk/GAME.GAM').write_bytes(b'game')
            commands = []
            def execute(cmd, cwd, log, env):
                commands.append((cmd, cwd))
                log.write_text('fixture diagnostics')
                return 1 if 'vitest' in ' '.join(cmd) else 0
            validation = module.Validation(root / 'results', 'tested', 'base', execute=execute)
            validation.validate(a, b, ['demo'], ['demo'])
            self.assertEqual(validation.status(), 'FAIL')
            report = validation.report()
            self.assertIn('tested', report)
            self.assertIn('base', report)
            self.assertIn('fixture diagnostics', report)
            self.assertIn('replay-demo', report)
            self.assertIn('changed-clip-demo', report)
            self.assertTrue(any('vitest' in ' '.join(cmd) for cmd, _ in commands))
            self.assertEqual(len(validation.comparisons), 1)
            self.assertEqual(validation.comparisons['demo']['status'], 'PASS')


class ControlTests(unittest.TestCase):
    def test_kernel_lock_serializes_processes_and_releases_after_kill(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'nightly_lock'), 'kernel coalescing lock missing')
        import subprocess
        import sys
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'lock'
            script = "import fcntl,sys; f=open(sys.argv[1], 'a'); fcntl.flock(f, fcntl.LOCK_EX); print('locked', flush=True); sys.stdin.read()"
            child = subprocess.Popen([sys.executable, '-c', script, str(path)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            assert child.stdout is not None and child.stdin is not None
            try:
                self.assertEqual(child.stdout.readline().strip(), 'locked')
                with self.assertRaises(BlockingIOError):
                    with module.nightly_lock(path, blocking=False):
                        pass
                child.kill()
                child.wait()
                with module.nightly_lock(path, blocking=False):
                    pass
            finally:
                if child.poll() is None:
                    child.kill()
                child.wait()
                child.stdin.close()
                child.stdout.close()

    def test_duplicate_failed_revision_preserves_failure_and_force_retries(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'coalesced'), 'duplicate result detection missing')
        state = {'revision': 'a', 'baseline': 'b', 'status': 'FAIL', 'validator': 'v'}
        self.assertTrue(module.coalesced(state, 'a', 'b', 'v', False))
        self.assertFalse(module.coalesced(state, 'a', 'b', 'v', True))
        self.assertFalse(module.coalesced(state, 'c', 'b', 'v', False))
        self.assertFalse(module.coalesced(state, 'a', 'b', 'new', False))

    def test_main_coalesces_same_revision_and_failed_result(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'main'), 'nightly CLI missing')
        import subprocess
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = root / 'repo'
            repo.mkdir()
            def git(*args):
                return subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()
            git('init', '-b', 'develop')
            git('config', 'user.name', 'Fixture')
            git('config', 'user.email', 'fixture@example.invalid')
            git('config', 'commit.gpgsign', 'false')
            (repo / 'games/demo').mkdir(parents=True)
            (repo / 'games/demo/build.ts').write_text('// fixture')
            (repo / 'games/demo/walkthrough.json').write_text('{}')
            git('add', '.')
            git('commit', '-m', 'fixture')
            git('remote', 'add', 'origin', str(repo))
            calls = []
            def execute(cmd, cwd, log, env):
                if cmd[0] == 'git':
                    return module.execute_command(cmd, cwd, log, env)
                calls.append(cmd)
                if 'scripts/build-games.mjs' in cmd:
                    disk = Path(cwd) / 'games/demo/disk'
                    disk.mkdir(parents=True)
                    (disk / 'GAME.GAM').write_bytes(b'fixture')
                log.write_text('fixture execution, not real game validation')
                return 1 if 'vitest' in cmd else 0
            # Same-second run names otherwise sort by random suffix; number them in start order.
            serial = iter(range(1, 100))
            module.uuid = SimpleNamespace(uuid4=lambda: SimpleNamespace(hex=f'{next(serial):08x}'))
            def run_numbers():
                return sorted(int(path.name[-8:], 16) for path in (root / 'reports/runs').iterdir())
            args = ['--repo', str(repo), '--reports', str(root / 'reports')]
            self.assertEqual(module.main(args, execute=execute), 1)
            first_state = json.loads((root / 'reports/state.json').read_text())
            first_result = json.loads((Path(first_state['diagnostics']) / 'result.json').read_text())
            self.assertEqual(first_result['selection']['changed_clip_games'], ['demo'])
            self.assertFalse((root / 'reports/nightly-origin.json').exists())
            before = len(calls)
            self.assertEqual(module.main(args, execute=execute), 1)
            self.assertEqual(len(calls), before, 'same failed revision must not execute twice')
            self.assertEqual(module.main(args + ['--force'], execute=execute), 1)
            self.assertGreater(len(calls), before)
            original = git('rev-parse', 'HEAD')
            git('commit', '--allow-empty', '-m', 'new develop')
            self.assertEqual(module.main(args, execute=execute), 1)
            self.assertEqual(module.main(args + ['--revision', original], execute=execute), 1)
            after_interleaved = len(calls)
            self.assertEqual(module.main(args, execute=execute), 1)
            self.assertEqual(len(calls), after_interleaved, 'an interleaved manual candidate must not erase develop deduplication')
            self.assertEqual(module.main(args, execute=execute), 1)
            self.assertEqual(len(calls), after_interleaved)
            # Runs 1, 3, 4 and 5 cloned; 2, 6 and 7 coalesced. Retention keeps the two newest
            # clone attempts (develop run 4, manual run 5, also the FAIL state's diagnostics)
            # and the active run 7. Coalesced run 6 and the older failures must be gone.
            self.assertEqual(run_numbers(), [4, 5, 7], 'a coalesced invocation must still apply retention')
            reports = list((root / 'reports').glob('????-??-??.md'))
            self.assertEqual(len(reports), 1)
            self.assertIn('Coalesced', reports[0].read_text())
            self.assertEqual(json.loads((root / 'reports/state.json').read_text())['status'], 'FAIL')

    def test_overlapping_requests_execute_validation_once(self):
        import subprocess
        import sys
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            repo = root / 'repo'
            repo.mkdir()
            for args in [('init', '-b', 'develop'), ('config', 'user.name', 'Fixture'),
                         ('config', 'user.email', 'fixture@example.invalid'), ('config', 'commit.gpgsign', 'false')]:
                subprocess.run(['git', '-C', str(repo), *args], check=True, capture_output=True)
            (repo / 'games/demo').mkdir(parents=True)
            (repo / 'games/demo/build.ts').write_text('// fixture')
            (repo / 'games/demo/walkthrough.json').write_text('{}')
            for args in [('add', '.'), ('commit', '-m', 'fixture'), ('remote', 'add', 'origin', str(repo))]:
                subprocess.run(['git', '-C', str(repo), *args], check=True, capture_output=True)
            script = root / 'worker.py'
            script.write_text(child_loader_source() + '''import pathlib
root = pathlib.Path(sys.argv[1])
def execute(cmd, cwd, log, env):
    if cmd[0] == 'git': return m.execute_command(cmd, cwd, log, env)
    if cmd[:2] == ['npm', 'ci']:
        with (root / 'install-count').open('a') as f: f.write('install\\n')
        if not (root / 'released').exists():
            print('READY', flush=True)
            sys.stdin.readline()
            (root / 'released').touch()
    if 'scripts/build-games.mjs' in cmd:
        disk = pathlib.Path(cwd) / 'games/demo/disk'
        disk.mkdir(parents=True); (disk / 'GAME.GAM').write_bytes(b'fixture')
    log.write_text('fixture execution')
    return 0
raise SystemExit(m.main(['--repo', str(root / 'repo'), '--reports', str(root / 'reports')], execute=execute))
''')
            args = [sys.executable, str(script), str(root)]
            first = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            second = None
            try:
                assert first.stdout and first.stdin
                while True:
                    line = first.stdout.readline()
                    self.assertTrue(line, 'first fixture exited before readiness')
                    if line.strip() == 'READY':
                        break
                second = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                first.stdin.write('continue\n')
                first.stdin.flush()
                out1, err1 = first.communicate(timeout=30)
                out2, err2 = second.communicate(timeout=30)
                self.assertEqual((first.returncode, second.returncode), (0, 0), (out1, err1, out2, err2))
                self.assertEqual((root / 'install-count').read_text().splitlines(), ['install', 'install'])
                self.assertIn('Coalesced', out2)
            finally:
                for child in (first, second):
                    if child and child.poll() is None:
                        child.kill()
                        child.communicate()

    def test_atomic_report_preserves_existing_reference(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'append_report'), 'coordinated report publication missing')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / '2026-11-06.md'
            path.write_text('existing reference\n')
            module.append_report(path, 'new report\n')
            self.assertEqual(path.read_text(), 'existing reference\n\n---\n\nnew report\n')


class ClipWindowTests(unittest.TestCase):
    """Run the real CLI orchestration against local Git and injected costly checks."""

    def setUp(self):
        self.module = load_module()
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.repo, self.reports = self.root / 'repo', self.root / 'reports'
        self.repo.mkdir()
        self.git('init', '-b', 'develop')
        self.git('config', 'user.name', 'Fixture')
        self.git('config', 'user.email', 'fixture@example.invalid')
        self.git('config', 'commit.gpgsign', 'false')
        for game in ('demo', 'other'):
            source = self.repo / 'games' / game
            source.mkdir(parents=True)
            (source / 'build.ts').write_text('// fixture')
            (source / 'walkthrough.json').write_text('{}')
        self.commit('initial fixture')
        self.git('remote', 'add', 'origin', str(self.repo))
        self.failure = None
        self.calls = []

    def git(self, *args):
        return subprocess.check_output(['git', '-C', str(self.repo), *args], text=True).strip()

    def commit(self, message):
        self.git('add', '-A')
        self.git('commit', '-m', message)
        return self.git('rev-parse', 'HEAD')

    def execute(self, cmd, cwd, log, env):
        if cmd[0] == 'git':
            return self.module.execute_command(cmd, cwd, log, env)
        self.calls.append(cmd)
        if 'scripts/build-games.mjs' in cmd:
            for build in (Path(cwd) / 'games').glob('*/build.ts'):
                disk = build.parent / 'disk'
                disk.mkdir()
                (disk / 'GAME.GAM').write_bytes(b'fixture')
        log.write_text('Controlled fixture execution; no real npm/game validation\n')
        return 1 if self.failure is not None and self.failure in cmd else 0

    def run_nightly(self, *extra, expected=0):
        from contextlib import redirect_stdout
        from io import StringIO
        from types import SimpleNamespace
        from unittest.mock import patch
        args = ['--repo', str(self.repo), '--reports', str(self.reports), *extra]
        before = set((self.reports / 'runs').glob('*'))
        # The tiny fixture builds need no 15-GiB preflight capacity.
        with patch.object(self.module.shutil, 'disk_usage', return_value=SimpleNamespace(free=20 * 1024**3)):
            with redirect_stdout(StringIO()):
                self.assertEqual(self.module.main(args, execute=self.execute), expected)
        created, = set((self.reports / 'runs').glob('*')) - before
        return json.loads((created / 'result.json').read_text())

    def origin(self):
        return json.loads((self.reports / 'nightly-origin.json').read_text())['revision']

    def check_failed_evidence_after_two_requests(self, fetch_fails):
        from unittest.mock import patch
        from uuid import UUID
        # Keep the three names chronological even when the fixtures finish in one second.
        self.enterContext(patch.object(self.module.uuid, 'uuid4', side_effect=[UUID(d * 32) for d in '123']))
        self.failure = 'vitest'
        self.run_nightly(expected=1)
        state_file = self.reports / 'state.json'
        state = json.loads(state_file.read_text())
        self.assertEqual(state['status'], 'FAIL')
        failed = Path(state['diagnostics'])
        evidence = {path: (failed / path).read_bytes() for path in (
            'result.json', 'report.md', 'full-vitest.log',
            'a/games/demo/disk/GAME.GAM', 'b/games/demo/disk/GAME.GAM')}
        if fetch_fails:
            self.git('remote', 'set-url', 'origin', str(self.root / 'missing-origin'))
        calls = len(self.calls)
        for _ in range(2):
            result = self.run_nightly(expected=1)
            self.assertEqual(result['status'], 'FAIL' if fetch_fails else 'COALESCED')
            self.assertEqual(result['steps'][0]['status'], 'FAIL' if fetch_fails else 'PASS')
            self.assertEqual(len(self.calls), calls)
            self.assertEqual(json.loads(state_file.read_text()), state)
            for path, contents in evidence.items():
                self.assertEqual((failed / path).read_bytes(), contents, path)

    def test_failed_evidence_survives_two_coalesced_requests(self):
        self.check_failed_evidence_after_two_requests(fetch_fails=False)

    def test_failed_evidence_survives_two_failed_fetches(self):
        self.check_failed_evidence_after_two_requests(fetch_fails=True)

    def test_first_run_checks_all_and_unchanged_later_run_is_empty(self):
        first = self.git('rev-parse', 'HEAD')
        result = self.run_nightly()
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])
        self.assertTrue(result['selection']['first_nightly_all_clips'])
        self.assertIsNone(result['selection']['clip_window_origin_develop'])
        self.assertEqual(result['selection']['clip_window_end'], first)
        self.assertEqual(self.origin(), first)
        self.assertEqual([s['name'] for s in result['steps'] if s['name'].startswith('changed-clip-')],
                         ['changed-clip-demo', 'changed-clip-other'])
        calls = len(self.calls)
        self.run_nightly()
        self.assertEqual(len(self.calls), calls, 'a passing default run must still coalesce')
        result = self.run_nightly('--force')
        self.assertEqual(result['selection']['changed_clip_games'], [])
        self.assertFalse(result['selection']['first_nightly_all_clips'])
        self.assertEqual(result['selection']['clip_window_origin_develop'], first)
        self.assertIn({'name': 'changed-clips', 'status': 'NOT_APPLICABLE',
                       'reason': 'No changed games in the recorded clip window; full walkthrough replay still checks clips'}, result['steps'])

    def test_failed_first_run_does_not_establish_baseline(self):
        self.failure = 'vitest'
        result = self.run_nightly(expected=1)
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])
        self.assertFalse((self.reports / 'nightly-origin.json').exists())
        self.failure = None
        result = self.run_nightly('--force')
        self.assertTrue(result['selection']['first_nightly_all_clips'])
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])
        self.assertEqual(self.origin(), self.git('rev-parse', 'HEAD'))

    def test_later_run_selects_changes_since_last_pass_not_last_failure(self):
        self.run_nightly()
        first = self.origin()
        pointer = (self.reports / 'nightly-origin.json').read_bytes()
        (self.repo / 'games/demo/build.ts').write_text('// changed demo')
        self.commit('change demo')
        self.failure = 'demo'
        result = self.run_nightly(expected=1)
        self.assertEqual(result['selection']['changed_clip_games'], ['demo'])
        self.assertEqual(result['selection']['changed_files'], ['games/demo/build.ts'])
        self.assertEqual(result['selection']['clip_window_origin_develop'], first)
        self.assertEqual((self.reports / 'nightly-origin.json').read_bytes(), pointer)
        (self.repo / 'games/other/build.ts').write_text('// changed other')
        latest = self.commit('change other after failure')
        self.failure = None
        result = self.run_nightly()
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])
        self.assertEqual(result['selection']['clip_window_origin_develop'], first)
        self.assertEqual(self.origin(), latest)

    def test_later_pass_checks_only_the_changed_game(self):
        self.run_nightly()
        first = self.origin()
        (self.repo / 'games/demo/build.ts').write_text('// changed demo')
        latest = self.commit('change one game')
        result = self.run_nightly()
        self.assertEqual(result['selection']['changed_clip_games'], ['demo'])
        self.assertEqual(result['selection']['changed_files'], ['games/demo/build.ts'])
        self.assertEqual(result['selection']['clip_window_origin_develop'], first)
        self.assertEqual(result['selection']['clip_window_end'], latest)
        self.assertEqual(self.origin(), latest)

    def test_manual_same_commit_cannot_replace_first_default_nightly(self):
        result = self.run_nightly('--revision', 'HEAD')
        self.assertEqual(result['selection']['changed_clip_games'], [])
        self.assertFalse((self.reports / 'nightly-origin.json').exists())
        result = self.run_nightly()
        self.assertTrue(result['selection']['first_nightly_all_clips'])
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])

    def test_manual_pass_cannot_advance_pointer_or_erase_failed_nightly(self):
        self.run_nightly()
        first = self.origin()
        (self.repo / 'games/demo/build.ts').write_text('// changed demo')
        latest = self.commit('change demo')
        self.failure = 'vitest'
        self.run_nightly(expected=1)
        self.failure = None
        self.run_nightly('--revision', 'HEAD')
        self.assertEqual(self.origin(), first)
        calls = len(self.calls)
        self.run_nightly(expected=1)
        self.assertEqual(len(self.calls), calls)
        self.run_nightly('--force')
        self.assertEqual(self.origin(), latest)

    def test_shared_change_checks_all_clips(self):
        self.run_nightly()
        (self.repo / 'shared.ts').write_text('// shared fixture')
        self.commit('change shared input')
        result = self.run_nightly()
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])

    def test_rename_selects_both_games_and_preserves_newlines(self):
        before = self.git('rev-parse', 'HEAD')
        old = self.repo / 'games/demo/old\nname'
        old.write_text('fixture')
        self.commit('add path fixture')
        self.run_nightly()
        old.rename(self.repo / 'games/other/new\nname\n')
        after = self.commit('move path fixture')
        result = self.run_nightly()
        self.assertEqual(result['selection']['changed_clip_games'], ['demo', 'other'])
        self.assertEqual(result['selection']['changed_files'], ['games/demo/old\nname', 'games/other/new\nname\n'])
        self.assertEqual(self.module.diff_paths(self.repo, before, after), ['games/other/new\nname\n'])

    def test_incomplete_run_does_not_advance_pointer(self):
        self.run_nightly()
        pointer = (self.reports / 'nightly-origin.json').read_bytes()
        (self.repo / 'games/demo/build.ts').write_text('// changed demo')
        self.commit('change demo')
        def interrupted(*args):
            raise KeyboardInterrupt('fixture interruption')
        self.module.Validation.validate = interrupted
        result = self.run_nightly(expected=1)
        self.assertEqual(result['status'], 'FAIL')
        self.assertTrue(any(s['name'] == 'orchestration' for s in result['steps']))
        self.assertEqual((self.reports / 'nightly-origin.json').read_bytes(), pointer)

    def test_unavailable_previous_revision_fails_without_advancing_pointer(self):
        self.run_nightly()
        origin_file = self.reports / 'nightly-origin.json'
        pointer = json.dumps({'revision': '0' * 40})
        origin_file.write_text(pointer)
        (self.repo / 'games/demo/build.ts').write_text('// changed demo')
        self.commit('change demo')
        result = self.run_nightly(expected=1)
        self.assertEqual(result['status'], 'FAIL')
        self.assertTrue(any(s['name'] == 'orchestration' for s in result['steps']))
        self.assertEqual(origin_file.read_text(), pointer)


if __name__ == '__main__':
    unittest.main()
