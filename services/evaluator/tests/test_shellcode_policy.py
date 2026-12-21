import json
import subprocess
import sys
from pathlib import Path


def test_sql_policy():
    planner = Path(__file__).parents[1] / "shellcode" / "plan.py"

    def plan(query):
        return json.loads(subprocess.check_output(
            [sys.executable, "-I", str(planner)], input=f"statement = {query!r}", text=True
        ))

    assert plan("select email from users offset 7") == [
        ["'select email from users offset 7'", "'select email from users'"]
    ]
    assert not plan("SELECT * FROM items LIMIT 3 OFFSET 1")
    assert not plan("DELETE FROM items")
    assert not plan("SELECT name FROM items")
    assert not plan("SELECT name FROM items WHERE label = 'OFFSET 2'")
