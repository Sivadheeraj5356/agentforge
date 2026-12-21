"""Check generated oracles and the expression interpreter without a model."""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from freebench.reward import score
from freebench.run import BASE, instances


def test_generated_reference_and_nop():
    for seed in range(10):
        for _, _, expression, reference in instances(random.Random(seed)):
            cases = [(x, y, reference(x, y)) for x in (0, 1, 8, 25, 99, 170) for y in (0, 3, 50)]
            assert score(BASE, cases) == 0
            assert score(BASE.replace("None", expression), cases) == len(cases)


def test_unsupported_and_invalid_expressions_get_no_credit():
    for expression in ("x.__class__", "print(x)", "0/0", "x**y", "not valid!", "True", "1.0"):
        assert score(BASE.replace("None", expression), [(1, 1, 1)]) == 0
