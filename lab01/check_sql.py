"""После analysis.R запустите python check_sql.py из папки lab01."""
import csv
import math
import sqlite3
from pathlib import Path

db = sqlite3.connect("shop.sqlite")
with db, open("events.csv", encoding="utf-8") as f:
    db.execute("CREATE TABLE IF NOT EXISTS events(id TEXT, sec INTEGER, page TEXT, book INTEGER)")
    db.execute("DELETE FROM events")
    rows = csv.reader(f)
    next(rows)
    db.executemany("INSERT INTO events VALUES(?,?,?,?)",
                   ((uid, int(float(sec)), page, int(book) if book else None)
                    for uid, sec, page, book in rows))
    db.execute("CREATE INDEX IF NOT EXISTS by_id ON events(id)")
queries = [s for s in Path("queries.sql").read_text(encoding="utf-8").split(";") if s.strip()]
for sql, name in zip(queries, ["summary.csv", "rules.csv"], strict=True):
    result = db.execute(sql)
    keys = [col[0] for col in result.description]
    with open(name, encoding="utf-8") as f:
        for actual, expected in zip(result, csv.DictReader(f), strict=True):
            for key, value in zip(keys, actual):
                if not (value == expected[key] if key == "rule" else
                        math.isclose(value, float(expected[key]), rel_tol=1e-10)):
                    raise ValueError((key, value, expected[key]))
            print(actual)
    print("OK", name)
db.close()
