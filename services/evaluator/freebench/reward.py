"""Trusted hidden grader. Interpret a bounded expression without executing submitted code."""
import ast
import json
import operator as op
from pathlib import Path

OPS = {ast.Add: op.add, ast.Sub: op.sub, ast.Mult: op.mul, ast.FloorDiv: op.floordiv,
       ast.Mod: op.mod, ast.Div: op.truediv, ast.Eq: op.eq, ast.NotEq: op.ne,
       ast.Lt: op.lt, ast.LtE: op.le, ast.Gt: op.gt, ast.GtE: op.ge}


def value(node, env):
    if isinstance(node, ast.Name):
        return env[node.id]
    if isinstance(node, ast.Constant) and type(node.value) is int and abs(node.value) <= 1000000:
        return node.value
    if isinstance(node, ast.BinOp):
        return OPS[type(node.op)](value(node.left, env), value(node.right, env))
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        return -value(node.operand, env)
    if isinstance(node, ast.Compare) and len(node.ops) == 1:
        return OPS[type(node.ops[0])](value(node.left, env), value(node.comparators[0], env))
    if isinstance(node, ast.IfExp):
        return value(node.body if value(node.test, env) else node.orelse, env)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        return {"min": min, "max": max, "abs": abs}[node.func.id](*(value(a, env) for a in node.args))
    raise ValueError("unsupported expression")


def score(source, cases):
    try:
        tree = ast.parse(source)
        fn, = tree.body
        stmt, = fn.body
        assert isinstance(fn, ast.FunctionDef) and fn.name == "solve"
        assert isinstance(stmt, ast.Return) and len(list(ast.walk(tree))) <= 96
        values = [value(stmt.value, {"x": x, "y": y}) for x, y, _ in cases]
        return sum(type(v) is int and v == row[2] for v, row in zip(values, cases))
    except (ValueError, SyntaxError, ArithmeticError, TypeError, KeyError, AttributeError, AssertionError):
        return 0


if __name__ == "__main__":
    rows = json.loads(Path(__file__).with_name("cases.json").read_text())
    passed = score(Path("/workspace/solution.py").read_text(), rows)
    print(json.dumps({"critical_tests": passed / len(rows), "cases_passed": passed}))
