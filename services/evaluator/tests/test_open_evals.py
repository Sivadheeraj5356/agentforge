from pathlib import Path
import importlib.util
import random
import argparse
import pytest

ROOT = Path(__file__).resolve().parents[1]


def module(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / (name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_generated_reference_and_unchanged_controls():
    bench = module("freebench/run")
    score = module("freebench/reward").score
    for seed in [0, 51655710592365, 278953033166300, 2**48-1]:
        tasks = bench.instances(random.Random(seed))
        assert len({t[0] for t in tasks}) == 16
        for _, _, expression, reference in tasks:
            cases = [(x,y,reference(x,y)) for x in range(0,201,5) for y in (0,1,12,75,199,200)]
            assert score(bench.BASE.replace("None",expression), cases) == len(cases)
            assert score(bench.BASE, cases) == 0


def test_harbor_private_and_public_boundaries(tmp_path):
    worker = module("openbench/run")
    args = argparse.Namespace(private=tmp_path, output=tmp_path/"out", limit=0,
                              sample=False, model="qwen2.5-coder:7b", suite=None)
    with pytest.raises(ValueError):
        worker.command(args)
    (tmp_path/"task.toml").touch()
    cmd = worker.command(args)
    assert "-p" in cmd and "-d" not in cmd and "--upload" not in cmd and "-l" not in cmd
    assert "api_base=http://127.0.0.1:11434" in cmd
    for bad in ["hosted:cloud","https://example.com","x:7b --upload"]:
        args.model = bad
        with pytest.raises(ValueError):
            worker.command(args)
    args.private = args.model = None
    args.control = "oracle"
    args.sample = True
    for key, row in worker.SUITES.items():
        if row["sample"]:
            args.suite = key
            assert "*/"+row["sample"] in worker.command(args)

    args.shellcode = True
    with pytest.raises(ValueError):
        worker.command(args)
    args.private = tmp_path
    args.sample = False
    assert "file_agent:ShellcodeFileAgent" in worker.command(args)


def test_repair_statistics_reject_mismatched_grades():
    paired = module("freebench/paired").paired
    base = dict(oracle=1, nop=0, accepted=True, retries=1)
    report = dict(seed=42, mode="repair", results=[
        dict(base, task="a", first_passed=40, passed=100, byo=1),
        dict(base, task="b", first_passed=50, passed=30, byo=0)])
    summary = paired(report)
    assert summary["mean_change_pp"] == 20
    assert summary["changes"] == {"improved":1,"regressed":1}
    report["results"][0]["accepted"] = False
    with pytest.raises(ValueError):
        paired(report)


def test_arrow_examples_ignore_explanatory_quotes():
    parse = module("openbench/visible_examples").examples
    assert parse('- `"alpha"` -> `"beta"` -> `"gamma"` (starts with `"a"`)') == [("alpha", "gamma")]
    assert parse('text with "a" and "b"') == []


def test_public_example_composition_requires_independent_words():
    parse = module("openbench/visible_examples").examples
    examples = '- "a" -> "b"\n- "c" -> "d"\n- "e" -> "f"'
    assert len(parse(examples)) == 3
    assert parse("Transform each word\n"+examples)[-1] == ("e a e e","f b f f")
