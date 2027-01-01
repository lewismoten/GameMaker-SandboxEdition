"""Controlled fixtures for the local nightly runner; no network or game assets."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import contextlib
import io
import os
import json

SPEC = importlib.util.spec_from_file_location('nightly', os.environ.get(
    'NIGHTLY_TEST_SOURCE', str(Path(__file__).with_name('nightly.py'))))
assert SPEC is not None


def load_module():
    assert SPEC is not None and SPEC.loader is not None
    module = importlib.util.module_from_spec(SPEC)
    SPEC.loader.exec_module(module)
    return module


class RetentionTests(unittest.TestCase):
    def test_keeps_two_newest_timestamp_directories_not_mtime(self):
        module = load_module()
        self.assertTrue(hasattr(module, 'prune_runs'), 'run retention missing')
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            runs = reports / 'runs'
            runs.mkdir()
            names = [f'202611{day:02d}T083000Z-abcdef12' for day in range(10, 15)]
            for name in reversed(names):
                (runs / name).mkdir()
                (runs / name / 'log').write_text('fixture')
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, runs / names[-1])
            self.assertEqual(sorted(p.name for p in runs.iterdir()), names[-2:])


    def test_empty_missing_invalid_names_and_protected_content(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            protected = {'2026-11-01.md': b'dated report', 'state.json': b'state',
                         'completed/record.json': b'immutable completion'}
            for name, content in protected.items():
                path = reports / name
                path.parent.mkdir(exist_ok=True)
                path.write_bytes(content)
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, reports / 'runs/active')
                runs = reports / 'runs'
                runs.mkdir()
                module.prune_runs(reports, fd, runs / 'active')
                invalid = ['notes', '20260230T083000Z-abcdef12', '20261114T256000Z-abcdef12',
                           '20261114T083000Z-nothex12', '20261114T083000Z-abcdef12-extra']
                for name in invalid:
                    (runs / name).mkdir()
                    (runs / name / 'keep').write_bytes(b'untouched')
                for day in (12, 13, 14):
                    (runs / f'202611{day}T083000Z-abcdef12').mkdir()
                module.prune_runs(reports, fd, runs / '20261114T083000Z-abcdef12')
            self.assertEqual(sorted(p.name for p in runs.iterdir()), sorted(invalid + [
                '20261113T083000Z-abcdef12', '20261114T083000Z-abcdef12']))
            for name in invalid:
                self.assertEqual((runs / name / 'keep').read_bytes(), b'untouched')
            for name, content in protected.items():
                self.assertEqual((reports / name).read_bytes(), content)

    def test_symlinks_never_followed_at_runs_or_entry_or_nested(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            reports, outside = root / 'reports', root / 'outside'
            reports.mkdir()
            outside.mkdir()
            (outside / 'keep').write_bytes(b'outside')
            runs = reports / 'runs'
            runs.symlink_to(outside, target_is_directory=True)
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                with self.assertRaises(OSError):
                    module.prune_runs(reports, fd, runs / 'active')
                runs.unlink()
                runs.mkdir()
                (runs / '20261101T083000Z-abcdef12').symlink_to(outside, target_is_directory=True)
                for day in (10, 11, 12):
                    (runs / f'202611{day}T083000Z-abcdef12').mkdir()
                (runs / '20261110T083000Z-abcdef12/link').symlink_to(outside, target_is_directory=True)
                module.prune_runs(reports, fd, runs / '20261112T083000Z-abcdef12')
            self.assertEqual((outside / 'keep').read_bytes(), b'outside')
            self.assertTrue((runs / '20261101T083000Z-abcdef12').is_symlink())
            self.assertFalse((runs / '20261110T083000Z-abcdef12').exists())

    def test_refuses_missing_wrong_and_released_lock(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            runs = reports / 'runs'
            runs.mkdir()
            for day in (10, 11, 12):
                (runs / f'202611{day}T083000Z-abcdef12').mkdir()
            with self.assertRaises(RuntimeError):
                module.prune_runs(reports, None, runs / 'active')
            with module.nightly_lock(reports / 'wrong.lock') as fd:
                with self.assertRaises(RuntimeError):
                    module.prune_runs(reports, fd, runs / 'active')
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                pass
            with self.assertRaises(RuntimeError):
                module.prune_runs(reports, fd, runs / 'active')
            self.assertEqual(len(list(runs.iterdir())), 3)

    def test_changed_lock_inode_and_reports_symlink_refuse_deletion(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            reports.mkdir()
            lock = reports / '.nightly.lock'
            with module.nightly_lock(lock) as fd:
                lock.rename(reports / 'old.lock')
                lock.touch()
                with self.assertRaisesRegex(RuntimeError, 'inode changed'):
                    module.prune_runs(reports, fd, reports / 'runs/active')
            alias = Path(tmp) / 'alias'
            alias.symlink_to(reports, target_is_directory=True)
            with module.nightly_lock(lock) as fd:
                with self.assertRaises(OSError):
                    module.prune_runs(alias, fd, alias / 'runs/active')

    def test_entry_replaced_by_symlink_cannot_delete_outside(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports, outside = Path(tmp) / 'reports', Path(tmp) / 'outside'
            reports.mkdir()
            outside.mkdir()
            (outside / 'keep').write_bytes(b'outside')
            runs = reports / 'runs'
            runs.mkdir()
            for day in (10, 11, 12):
                (runs / f'202611{day}T083000Z-abcdef12').mkdir()
            (runs / '20261101T083000Z-abcdef12').write_bytes(b'regular file')
            original = module.shutil.rmtree
            def swap(name, **kwargs):
                victim = runs / name
                victim.rmdir()
                victim.symlink_to(outside, target_is_directory=True)
                return original(name, **kwargs)
            errors = io.StringIO()
            with module.nightly_lock(reports / '.nightly.lock') as fd, \
                 mock.patch.object(module.shutil, 'rmtree', side_effect=swap) as removal, \
                 contextlib.redirect_stderr(errors):
                removal.avoids_symlink_attacks = True
                module.prune_runs(reports, fd, runs / '20261112T083000Z-abcdef12')
            self.assertIn('retention failed', errors.getvalue())
            self.assertEqual((outside / 'keep').read_bytes(), b'outside')
            self.assertEqual((runs / '20261101T083000Z-abcdef12').read_bytes(), b'regular file')

    def test_active_run_is_protected_even_after_clock_rollback(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            runs = reports / 'runs'
            runs.mkdir()
            for day in (10, 11, 12, 13):
                (runs / f'202611{day}T083000Z-abcdef12').mkdir()
            active = runs / '20261110T083000Z-abcdef12'
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, active)
            self.assertEqual(sorted(p.name for p in runs.iterdir()), [active.name,
                '20261113T083000Z-abcdef12'])


class MainRetentionTests(unittest.TestCase):
    def seed(self, reports):
        runs = reports / 'runs'
        runs.mkdir(parents=True)
        for day in (10, 11, 12):
            (runs / f'200011{day}T083000Z-abcdef12').mkdir()
        (reports / '2000-11-01.md').write_bytes(b'old dated report')

    def assert_retained(self, reports):
        self.assertEqual(len(list((reports / 'runs').iterdir())), 2)
        self.assertEqual((reports / '2000-11-01.md').read_bytes(), b'old dated report')

    def test_failed_fetch_prunes_in_finally_under_same_lock(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            self.seed(reports)
            original = module.shutil.rmtree
            def checked_remove(*args, **kwargs):
                self.assertIsNotNone(module.LOCK_FD)
                with self.assertRaises(BlockingIOError):
                    with module.nightly_lock(reports / '.nightly.lock', blocking=False):
                        pass
                return original(*args, **kwargs)
            def execute(cmd, cwd, log, env):
                log.write_text('fixture fetch failure')
                return 1
            with mock.patch.object(module.shutil, 'rmtree', side_effect=checked_remove) as removal:
                removal.avoids_symlink_attacks = True
                self.assertEqual(module.main(['--reports', str(reports)], execute=execute), 1)
            self.assert_retained(reports)
            self.assertIsNone(module.LOCK_FD)
            self.assertFalse(module.HELD_LOCKS)

    def test_final_report_failure_still_prunes_and_preserves_exception(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            self.seed(reports)
            with mock.patch.object(module, 'append_report', side_effect=OSError('fixture report failure')):
                with self.assertRaisesRegex(OSError, 'fixture report failure'):
                    module.main(['--reports', str(reports)], execute=lambda *a: 1)
            self.assert_retained(reports)
            self.assertIsNone(module.LOCK_FD)

    def test_pass_fail_interrupt_and_coalesced_cleanup_errors_preserve_exit(self):
        # Only orchestration is real here: no npm, network, clones or game validation.
        for outcome, expected in [('PASS', 0), ('FAIL', 1), ('interrupt', 1)]:
            with self.subTest(outcome=outcome), tempfile.TemporaryDirectory() as tmp:
                module = load_module()
                reports = Path(tmp) / 'reports'
                self.seed(reports)
                def validate(run, *args):
                    if outcome == 'interrupt':
                        raise KeyboardInterrupt('fixture interruption')
                    run.steps.append({'name': 'fixture', 'status': outcome})
                    run.complete = True
                errors = io.StringIO()
                with mock.patch.object(module, 'git_text', return_value='fixture'), \
                     mock.patch.object(module.subprocess, 'check_output', side_effect=lambda cmd, **kw: 'fixture version' if kw.get('text') else b''), \
                     mock.patch.object(module.Validation, 'validate', validate), \
                     mock.patch.object(module.shutil, 'rmtree', side_effect=OSError('fixture cleanup denied')) as removal, \
                     contextlib.redirect_stderr(errors):
                    removal.avoids_symlink_attacks = True
                    args = ['--reports', str(reports)]
                    self.assertEqual(module.main(args, execute=lambda *a: 0), expected)
                    self.assertIn('retention failed', errors.getvalue())
                    self.assertIn('fixture cleanup denied', errors.getvalue())
                    self.assertEqual(removal.call_count, 2, 'one bad directory must not hide another cleanup')
                    if outcome != 'interrupt':
                        state = (reports / 'state.json').read_bytes()
                        records = {p.name: p.read_bytes() for p in (reports / 'completed').iterdir()}
                        with mock.patch.object(module.Validation, 'validate', side_effect=AssertionError('coalesced validation reran')):
                            self.assertEqual(module.main(args, execute=lambda *a: 0), expected)
                        self.assertEqual((reports / 'state.json').read_bytes(), state)
                        self.assertEqual({p.name: p.read_bytes() for p in (reports / 'completed').iterdir()}, records)


class DanglingDiagnosticsTests(unittest.TestCase):
    def test_records_of_pruned_runs_are_flagged_and_keep_their_path(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            outcomes = iter(['PASS', 'FAIL', 'FAIL'])
            # main resolves the baseline, then the tested revision, once per run.
            answers = iter(['base', 'rev1', 'base', 'rev2', 'base', 'rev3'])
            def validate(run, *args):
                run.steps.append({'name': 'fixture', 'status': next(outcomes)})
                run.complete = True
            def git_text(repo, *args):
                return next(answers)
            # Sequential ids keep run order stable when all three start in the same second.
            ids = iter(module.uuid.UUID(int=i << 96) for i in range(1, 4))
            with mock.patch.object(module, 'git_text', side_effect=git_text), \
                 mock.patch.object(module.subprocess, 'check_output', side_effect=lambda cmd, **kw: 'fixture version' if kw.get('text') else b''), \
                 mock.patch.object(module.Validation, 'validate', validate), \
                 mock.patch.object(module.uuid, 'uuid4', side_effect=lambda: next(ids)), \
                 contextlib.redirect_stdout(io.StringIO()):
                for _ in range(3):
                    module.main(['--reports', str(reports)], execute=lambda *a: 0)
            records = {}
            for path in (reports / 'completed').iterdir():
                record = json.loads(path.read_text())
                records[record['revision']] = record
            self.assertEqual(len(list((reports / 'runs').iterdir())), 2)
            first, origin = records['rev1'], json.loads((reports / 'nightly-origin.json').read_text())
            self.assertFalse(Path(first['diagnostics']).exists())
            self.assertTrue(first['diagnostics'].startswith(str(reports.resolve() / 'runs')))
            self.assertIs(first.get('diagnostics_pruned'), True)
            self.assertEqual((origin['revision'], origin['diagnostics']), ('base', first['diagnostics']))
            self.assertIs(origin.get('diagnostics_pruned'), True)
            for revision in ('rev2', 'rev3'):
                self.assertTrue(Path(records[revision]['diagnostics']).exists())
                self.assertNotIn('diagnostics_pruned', records[revision])
            state = json.loads((reports / 'state.json').read_text())
            self.assertEqual(state['revision'], 'rev3')
            self.assertNotIn('diagnostics_pruned', state)
            answers = iter(['base', 'rev1'])
            printed = io.StringIO()
            with mock.patch.object(module, 'git_text', side_effect=lambda *a: next(answers)), \
                 contextlib.redirect_stdout(printed):
                self.assertEqual(module.main(['--reports', str(reports)], execute=lambda *a: 0), 0)
            self.assertIn(f"`{first['diagnostics']}` (removed by retention)", printed.getvalue())


class ComparisonTests(unittest.TestCase):
    def test_actual_bytes_and_missing_files_fail(self):
        self.assertTrue(SPEC.origin and Path(SPEC.origin).exists(), 'nightly implementation missing')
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


class OrchestrationTests(unittest.TestCase):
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
            args = ['--repo', str(repo), '--reports', str(root / 'reports')]
            self.assertEqual(module.main(args, execute=execute), 1)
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
            self.assertEqual(len(list((root / 'reports/runs').iterdir())), 2,
                             'failed and coalesced invocations both count toward the two retained folders')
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
            script.write_text('''import importlib.util, pathlib, sys
spec = importlib.util.spec_from_file_location('nightly', sys.argv[1])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
root = pathlib.Path(sys.argv[2])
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
            args = [sys.executable, str(script), str(SPEC.origin), str(root)]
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


if __name__ == '__main__':
    unittest.main()
