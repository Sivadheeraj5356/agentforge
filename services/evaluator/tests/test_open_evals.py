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
