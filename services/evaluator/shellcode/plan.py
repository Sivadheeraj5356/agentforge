import ast
import json
import re
import sqlite3
import sys

# Parse source as data. Never import task code or run its queries.
source = sys.stdin.read()
tree = ast.parse(source)
db = sqlite3.connect(":memory:")


def diagnostic(sql):
    try:
        db.execute("EXPLAIN " + sql)
    except sqlite3.Error as exc:
        return str(exc)
    return ""


edits = []
for node in ast.walk(tree):
    if not isinstance(node, ast.Constant) or not isinstance(node.value, str):
        continue
    sql = node.value
    if not re.fullmatch(r"SELECT\s+[\w., *]+\s+FROM\s+\w+\s+OFFSET\s+\d+", sql, re.I):
        continue
    proposed = re.sub(r"\s+OFFSET\s+\d+$", "", sql, flags=re.I)
    if "syntax error" not in diagnostic(sql) or not diagnostic(proposed).startswith("no such table:"):
        continue
    literal = ast.get_source_segment(source, node)
    if literal and literal.count(sql) == 1 and source.count(literal) == 1:
        edits.append([literal, literal.replace(sql, proposed)])
print(json.dumps(edits))
