import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

sys.path.insert(0, os.path.dirname(__file__))
from subject import correct, mutants


class Probe(unittest.TestCase):
    """A TestCase used only as an assertion helper inside check()."""

    def runTest(self):
        pass


class MutationTest(unittest.TestCase):
    def test_check_passes_against_the_correct_implementation(self):
        lesson.check(correct, Probe())

    def test_check_catches_every_mutant(self):
        survivors = []
        for name, impl in mutants.items():
            try:
                lesson.check(impl, Probe())
                survivors.append(name)
            except Exception:
                pass
        self.assertEqual(survivors, [], "Surviving mutants (write a check that fails for each):\n  - " + "\n  - ".join(survivors))


if __name__ == "__main__":
    unittest.main()
