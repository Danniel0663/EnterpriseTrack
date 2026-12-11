"""Export the fictional fixtures used by the local database bootstrap."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
sql = (ROOT / "backend/sql/002_demo.sql").read_text(encoding="utf-8")
orders_sql, stock_sql = sql.split("INSERT INTO stock_items", 1)
orders = re.findall(
    r"gen_random_uuid\(\),'([^']*)','([^']*)','([^']*)',current_date\s*([+-]\s*\d+)?,"
    r"'([^']*)','([^']*)',(\d+)\)",
    orders_sql,
)
stock = re.findall(r"\('([^']*)','([^']*)','([^']*)',(\d+),(\d+)\)", stock_sql)
if not orders or not stock:
    raise SystemExit("No fictional fixtures extracted.")
payload = {
    "orders": [
        {
            "id": 1001 + i, "title": title, "area": area, "assignee": assignee,
            "offset": int(offset.replace(" ", "") or 0), "priority": priority,
            "status": status, "progress": int(progress), "version": 1,
        }
        for i, (title, area, assignee, offset, priority, status, progress) in enumerate(orders)
    ],
    "stock": [
        {
            "id": i + 1, "sku": sku, "name": name, "unit": unit,
            "reorder_point": int(reorder), "on_hand": int(on_hand),
        }
        for i, (sku, name, unit, reorder, on_hand) in enumerate(stock)
    ],
}
out = ROOT / "_site"
out.mkdir(exist_ok=True)
(out / "seed.json").write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
