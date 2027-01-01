"""Picks the nightly runner the nightly test suites exercise.

NIGHTLY_TEST_SOURCE names an alternate candidate runner file; without it the suites load the
sibling nightly.py. Both suites and their child-process workers load through this module so
one invocation never tests two different runners.
"""
import importlib.util
import os
from pathlib import Path

SOURCE_ENV = 'NIGHTLY_TEST_SOURCE'
HERE = Path(__file__).resolve().parent


def runner_path():
    """The runner file selected for this test run, read from the environment on each call."""
    return Path(os.environ.get(SOURCE_ENV) or HERE / 'nightly.py')


def load_runner(path=None):
    """Load a fresh copy of the selected runner (or of `path`) as the module `nightly`."""
    spec = importlib.util.spec_from_file_location('nightly', path or runner_path())
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def child_loader_source():
    """Python source a child worker runs first; it binds `m` to the runner this process selects."""
    return (f'import sys; sys.path.insert(0, {str(HERE)!r})\n'
            'from nightly_test_support import load_runner\n'
            'm = load_runner()\n')
