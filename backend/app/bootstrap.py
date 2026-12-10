"""Apply the schema and seed the demo transactionally."""
import os
from pathlib import Path

from .database import transaction

SQL = Path(__file__).resolve().parents[1] / "sql"


def main():
    with transaction() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(837164202)")
        cursor.execute((SQL / "001_schema.sql").read_text(encoding="utf-8"))
        if os.getenv("ET_DEMO", "1") == "1":
            cursor.execute("SELECT singleton FROM demo_seed")
            if not cursor.fetchone():
                cursor.execute("SELECT EXISTS (SELECT 1 FROM work_orders) OR EXISTS (SELECT 1 FROM stock_items) AS active")
                if not cursor.fetchone()["active"]:
                    cursor.execute((SQL / "002_demo.sql").read_text(encoding="utf-8"))
                cursor.execute("INSERT INTO demo_seed VALUES (true)")
    print("EnterpriseTrack database is ready.")


if __name__ == "__main__":
    main()
