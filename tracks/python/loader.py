"""Loads the learner's exercise.py, or solution.py when SOLUTIONS=1.

Every lesson's test_lesson.py uses this so the same tests grade both files.
"""
import importlib.util
import os
import sys


def load(test_file):
    directory = os.path.dirname(os.path.abspath(test_file))
    name = "solution" if os.environ.get("SOLUTIONS") == "1" else "exercise"
    path = os.path.join(directory, name + ".py")
    spec = importlib.util.spec_from_file_location("lesson_" + name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module
