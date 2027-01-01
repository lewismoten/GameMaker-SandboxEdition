"""Controlled fixtures for the local nightly runner; no network or game assets."""
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import contextlib
import io
import json
import os
from types import SimpleNamespace

from nightly_test_support import SOURCE_ENV, load_runner as load_module, runner_path


def seed_clone_run(root):
    root.mkdir()
    (root / 'result.json').write_text(json.dumps({'steps': [{'name': 'clone-a', 'status': 'PASS'}]}))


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
                seed_clone_run(runs / name)
                (runs / name / 'log').write_text('fixture')
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, runs / names[-1])
            self.assertEqual(sorted(p.name for p in runs.iterdir()), names[-2:])

    def test_selected_candidate_runner_reaches_retention_cases(self):
        marker = 'scratch candidate retention selected'
        with tempfile.TemporaryDirectory() as tmp:
            scratch = Path(tmp) / 'candidate.py'
            scratch.write_text(runner_path().read_text()
                               + f'\n\ndef prune_runs(*args, **kwargs):\n    raise AssertionError({marker!r})\n')
            with mock.patch.dict(os.environ, {SOURCE_ENV: str(scratch)}):
                result = unittest.TestResult()
                RetentionTests('test_keeps_two_newest_timestamp_directories_not_mtime').run(result)
        self.assertEqual(len(result.failures), 1, result.errors)
        self.assertIn(marker, result.failures[0][1])

    def test_empty_missing_invalid_names_and_protected_content(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            protected = {'2026-11-01.md': b'dated report', 'state.json': b'{"status":"PASS"}',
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
                    seed_clone_run(runs / f'202611{day}T083000Z-abcdef12')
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

    def test_symlinked_retention_metadata_stops_pruning(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            runs = reports / 'runs'
            runs.mkdir()
            roots = [runs / f'202611{day}T083000Z-abcdef12' for day in (10, 11, 12)]
            for root in roots:
                seed_clone_run(root)
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                for path in (reports / 'state.json', roots[-1] / 'result.json'):
                    path.unlink(missing_ok=True)
                    path.symlink_to(roots[0] / 'result.json')
                    with self.assertRaises(OSError):
                        module.prune_runs(reports, fd, roots[-1])
                    self.assertEqual(set(runs.iterdir()), set(roots))
                    path.unlink()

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
                seed_clone_run(runs / f'202611{day}T083000Z-abcdef12')
            active = runs / '20261110T083000Z-abcdef12'
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, active)
            self.assertEqual(sorted(p.name for p in runs.iterdir()), [active.name,
                '20261113T083000Z-abcdef12'])

    def test_failed_state_keeps_diagnostics_outside_two_clone_runs(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp)
            runs = reports / 'runs'
            runs.mkdir()
            roots = [runs / f'202611{day}T083000Z-abcdef12' for day in (10, 11, 12, 13)]
            for root in roots:
                seed_clone_run(root)
            state = reports / 'state.json'
            state.write_text(json.dumps({'status': 'FAIL', 'diagnostics': str(roots[0])}))
            with module.nightly_lock(reports / '.nightly.lock') as fd:
                module.prune_runs(reports, fd, roots[-1])
                self.assertEqual(set(runs.iterdir()), {roots[0], *roots[-2:]})
                state.write_text(json.dumps({'status': 'PASS', 'diagnostics': str(roots[-1])}))
                module.prune_runs(reports, fd, roots[-1])
                self.assertEqual(set(runs.iterdir()), set(roots[-2:]))


class MainRetentionTests(unittest.TestCase):
    def seed(self, reports):
        runs = reports / 'runs'
        runs.mkdir(parents=True)
        for day in (10, 11, 12):
            seed_clone_run(runs / f'200011{day}T083000Z-abcdef12')
        (reports / '2000-11-01.md').write_bytes(b'old dated report')

    def assert_retained(self, reports):
        roots = sorted((reports / 'runs').iterdir())
        self.assertEqual([p.name for p in roots[:-1]],
                         ['20001111T083000Z-abcdef12', '20001112T083000Z-abcdef12'])
        self.assertEqual(len(roots), 3)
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
                     mock.patch.object(module.shutil, 'disk_usage', return_value=SimpleNamespace(free=20 * 1024**3)), \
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


class ScanFlagTests(unittest.TestCase):
    """mark_pruned flags by what is missing on disk now, not by what one prune call removed."""
    name = '20261101T000000Z-00000001'

    def record(self, path, diagnostics, **extra):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({'revision': 'r', 'status': 'PASS', 'diagnostics': str(diagnostics), **extra}))

    def prune(self, module, reports, active):
        with module.nightly_lock(reports / '.nightly.lock') as fd, contextlib.redirect_stdout(io.StringIO()):
            module.prune_runs(reports, fd, active)

    def test_preexisting_dangling_records_are_flagged_without_a_removal(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            runs = reports / 'runs'
            runs.mkdir(parents=True)
            live = runs / '20261102T000000Z-00000002'
            seed_clone_run(live)
            gone = runs / self.name
            self.record(reports / 'completed/old.json', gone)
            self.record(reports / 'nightly-origin.json', gone)
            self.record(reports / 'state.json', gone)
            self.record(reports / 'completed/live.json', live)
            kept = (reports / 'completed/live.json').read_bytes()
            self.prune(module, reports, live)
            self.assertEqual(list(runs.iterdir()), [live], 'nothing was removed by this prune')
            for path in ('completed/old.json', 'nightly-origin.json', 'state.json'):
                record = json.loads((reports / path).read_text())
                self.assertIs(record.get('diagnostics_pruned'), True, path)
                self.assertEqual(record['diagnostics'], str(gone))
            self.assertEqual((reports / 'completed/live.json').read_bytes(), kept)
            flagged = {p.name: p.read_bytes() for p in (reports / 'completed').iterdir()}
            self.prune(module, reports, live)
            self.assertEqual({p.name: p.read_bytes() for p in (reports / 'completed').iterdir()}, flagged,
                             'a second scan rewrites nothing')

    def test_missing_runs_directory_flags_records(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            reports.mkdir()
            self.record(reports / 'completed/old.json', reports / 'runs' / self.name)
            self.prune(module, reports, reports / 'runs/active')
            self.assertIs(json.loads((reports / 'completed/old.json').read_text()).get('diagnostics_pruned'), True)

    def test_moved_reports_root_flags_only_runs_missing_under_the_new_root(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            old, reports = Path(tmp) / 'old-reports', Path(tmp) / 'reports'
            runs = old / 'runs'
            runs.mkdir(parents=True)
            names = [f'202611{day}T000000Z-0000000{day - 9}' for day in (10, 11, 12)]
            for name in names:
                seed_clone_run(runs / name)
                self.record(old / f'completed/{name}.json', runs / name)
            old.rename(reports)
            present = {name: (reports / f'completed/{name}.json').read_bytes() for name in names[1:]}
            self.prune(module, reports, reports / 'runs' / names[-1])
            self.assertEqual(sorted(p.name for p in (reports / 'runs').iterdir()), names[1:])
            first = json.loads((reports / f'completed/{names[0]}.json').read_text())
            self.assertEqual(first['diagnostics'], str(runs / names[0]), 'the old path stays')
            self.assertIs(first.get('diagnostics_pruned'), True)
            for name, content in present.items():
                self.assertEqual((reports / f'completed/{name}.json').read_bytes(), content,
                                 'a run still under the new root is not flagged')

    def test_record_missed_by_a_failed_flag_write_heals_on_the_next_prune(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            runs = reports / 'runs'
            runs.mkdir(parents=True)
            roots = [runs / f'202611{day}T000000Z-0000000{day - 9}' for day in (10, 11, 12)]
            for root in roots:
                seed_clone_run(root)
            self.record(reports / 'completed/rec.json', roots[0])
            errors = io.StringIO()
            with mock.patch.object(module, 'atomic_text', side_effect=OSError(28, 'No space left on device')), \
                 contextlib.redirect_stderr(errors):
                self.prune(module, reports, roots[-1])
            self.assertFalse(roots[0].exists())
            self.assertIn('could not flag rec.json', errors.getvalue())
            self.assertNotIn('diagnostics_pruned', json.loads((reports / 'completed/rec.json').read_text()))
            self.prune(module, reports, roots[-1])
            self.assertIs(json.loads((reports / 'completed/rec.json').read_text()).get('diagnostics_pruned'), True)

    def test_malformed_and_symlinked_records_do_not_stop_the_scan(self):
        module = load_module()
        with tempfile.TemporaryDirectory() as tmp:
            reports = Path(tmp) / 'reports'
            runs = reports / 'runs'
            runs.mkdir(parents=True)
            live = runs / '20261102T000000Z-00000002'
            seed_clone_run(live)
            completed = reports / 'completed'
            completed.mkdir()
            odd = {'aaa.json': b'{"diagnostics": ["x"]}', 'aab.json': b'not json',
                   'aac.json': json.dumps({'diagnostics': '/elsewhere/notes'}).encode()}
            for name, content in odd.items():
                (completed / name).write_bytes(content)
            outside = Path(tmp) / 'outside.json'
            self.record(outside, runs / self.name)
            outside_bytes = outside.read_bytes()
            (completed / 'aad.json').symlink_to(outside)
            self.record(completed / 'bbb.json', runs / self.name)
            with contextlib.redirect_stderr(io.StringIO()):
                self.prune(module, reports, live)
            self.assertIs(json.loads((completed / 'bbb.json').read_text()).get('diagnostics_pruned'), True)
            for name, content in odd.items():
                self.assertEqual((completed / name).read_bytes(), content, name)
            self.assertEqual(outside.read_bytes(), outside_bytes, 'a symlinked record is never followed')


if __name__ == '__main__':
    unittest.main()
