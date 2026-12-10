"""HTTP interface for work orders, inventory and operational alerts."""
from typing import Annotated

from fastapi import APIRouter, FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from psycopg2 import Error
from psycopg2.errors import UniqueViolation

from .database import transaction
from .domain import Area, Conflict, Status, compute_balance, validate_progress
from .schemas import (
    Alert, MoveCreate, Movement, Order, OrderCreate, OrderDetail, OrderUpdate,
    Overview, Stock, StockCreate, StockDetail,
)

app = FastAPI(title="EnterpriseTrack", version="1.0.0", docs_url="/api/docs",
              openapi_url="/api/openapi.json", redoc_url=None)
api = APIRouter(prefix="/api/v1")
ORDER_FIELDS = "id,title,area,assignee,due_on,priority,status,progress,version,created_at,updated_at"
MOVEMENT_FIELDS = "id,item_id,order_id,kind,quantity,balance_after,note,created_at"
STOCK_FIELDS = "id,sku,name,unit,reorder_point,on_hand"
ALERT_ORDER = "ORDER BY (severity = 'critical') DESC, kind, entity_id"
ORDER_SORT = "ORDER BY (status = 'completed'), due_on, id"


@app.exception_handler(Conflict)
def conflict_response(request: Request, exception: Conflict):
    return JSONResponse(status_code=409, content={"detail": str(exception)})


@app.exception_handler(UniqueViolation)
def duplicate_response(request: Request, exception: UniqueViolation):
    return JSONResponse(status_code=409, content={"detail": "El identificador de esta operación ya está en uso."})


@app.exception_handler(Error)
def database_response(request: Request, exception: Error):
    return JSONResponse(status_code=503, content={"detail": "La base de operaciones no está disponible."})


def required(row, label):
    if row is None:
        raise HTTPException(404, f"{label} no existe.")
    return row


@app.get("/api/health", tags=["Estado"])
def health():
    with transaction(readonly=True) as cursor:
        cursor.execute("SELECT 1 FROM work_orders LIMIT 1")
    return {"status": "ready"}


@api.get("/overview", response_model=Overview, tags=["Tablero"])
def overview():
    with transaction(readonly=True) as cursor:
        cursor.execute("""
            SELECT current_date AS today, count(*) AS total,
                   count(*) FILTER (WHERE status = 'in_progress') AS active,
                   count(*) FILTER (WHERE status = 'completed') AS completed,
                   (SELECT count(*) FROM operation_alerts) AS alerts
            FROM work_orders
        """)
        result = dict(cursor.fetchone())
        cursor.execute("SELECT area,count(*) AS total,round(avg(progress))::int AS progress FROM work_orders GROUP BY area")
        result["areas"] = cursor.fetchall()
        cursor.execute(f"SELECT {ORDER_FIELDS} FROM work_orders {ORDER_SORT} LIMIT 5")
        result["recent_orders"] = cursor.fetchall()
        cursor.execute(f"SELECT * FROM operation_alerts {ALERT_ORDER} LIMIT 4")
        result["recent_alerts"] = cursor.fetchall()
    return result


@api.get("/orders", response_model=list[Order], tags=["Órdenes"])
def orders(
    status: Status | None = None, area: Area | None = None,
    q: Annotated[str, Query(max_length=100)] = "",
    offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    with transaction(readonly=True) as cursor:
        cursor.execute(f"""
            SELECT {ORDER_FIELDS} FROM work_orders
            WHERE (%s::text IS NULL OR status = %s) AND (%s::text IS NULL OR area = %s)
              AND strpos(lower(title || ' ' || assignee || ' OT-' || id), lower(%s)) > 0
            {ORDER_SORT} LIMIT %s OFFSET %s
        """, (status, status, area, area, q.strip(), limit, offset))
        return cursor.fetchall()


@api.post("/orders", response_model=Order, status_code=201, tags=["Órdenes"])
def create_order(value: OrderCreate):
    fields = (value.title, value.area, value.assignee, value.due_on, value.priority)
    with transaction() as cursor:
        cursor.execute(f"""
            INSERT INTO work_orders (request_id,title,area,assignee,due_on,priority)
            VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (request_id) DO NOTHING RETURNING {ORDER_FIELDS}
        """, (value.request_id, *fields))
        row = cursor.fetchone()
        if row:
            cursor.execute("""
                INSERT INTO order_events (order_id,status,progress,note) VALUES (%s,'planned',0,'Orden creada.')
            """, (row["id"],))
        else:
            cursor.execute(f"SELECT {ORDER_FIELDS} FROM work_orders WHERE request_id = %s", (value.request_id,))
            row = cursor.fetchone()
            if tuple(row[key] for key in ("title", "area", "assignee", "due_on", "priority")) != fields:
                raise Conflict("La solicitud ya está asociada a otra orden.")
        return row


@api.get("/orders/{order_id}", response_model=OrderDetail, tags=["Órdenes"])
def order_detail(order_id: int):
    with transaction(readonly=True) as cursor:
        cursor.execute(f"SELECT {ORDER_FIELDS} FROM work_orders WHERE id = %s", (order_id,))
        result = dict(required(cursor.fetchone(), "La orden"))
        cursor.execute("""
            SELECT id,status,progress,note,created_at FROM order_events
            WHERE order_id = %s ORDER BY id DESC LIMIT 50
        """, (order_id,))
        result["events"] = cursor.fetchall()
        cursor.execute("""
            SELECT m.id,m.item_id,m.order_id,m.kind,m.quantity,m.balance_after,m.note,m.created_at,
                   i.name AS item_name,i.unit
            FROM stock_movements AS m JOIN stock_items AS i ON i.id = m.item_id
            WHERE m.order_id = %s ORDER BY m.id DESC LIMIT 50
        """, (order_id,))
        result["movements"] = cursor.fetchall()
    return result


@api.patch("/orders/{order_id}", response_model=Order, tags=["Órdenes"])
def update_order(order_id: int, value: OrderUpdate):
    with transaction() as cursor:
        cursor.execute("SELECT status,progress,version FROM work_orders WHERE id = %s FOR UPDATE", (order_id,))
        old = required(cursor.fetchone(), "La orden")
        if old["version"] != value.version:
            raise Conflict("La orden cambió. Actualiza la vista antes de guardar.")
        validate_progress(old["status"], old["progress"], value.status, value.progress, value.note)
        cursor.execute(f"""
            UPDATE work_orders SET status = %s, progress = %s, updated_at = now(), version = version + 1
            WHERE id = %s RETURNING {ORDER_FIELDS}
        """, (value.status, value.progress, order_id))
        row = cursor.fetchone()
        cursor.execute("""
            INSERT INTO order_events (order_id,status,progress,note) VALUES (%s,%s,%s,%s)
        """, (order_id, value.status, value.progress, value.note))
        return row


@api.get("/inventory", response_model=list[Stock], tags=["Inventario"])
def inventory(
    q: Annotated[str, Query(max_length=100)] = "", low_only: bool = False,
    offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    with transaction(readonly=True) as cursor:
        cursor.execute(f"""
            SELECT {STOCK_FIELDS} FROM stock_items
            WHERE (NOT %s OR on_hand <= reorder_point)
              AND strpos(lower(sku || ' ' || name), lower(%s)) > 0
            ORDER BY sku LIMIT %s OFFSET %s
        """, (low_only, q.strip(), limit, offset))
        return cursor.fetchall()


@api.post("/inventory", response_model=Stock, status_code=201, tags=["Inventario"])
def create_stock(value: StockCreate):
    with transaction() as cursor:
        cursor.execute(f"""
            INSERT INTO stock_items (sku,name,unit,reorder_point) VALUES (%s,%s,%s,%s)
            ON CONFLICT (sku) DO NOTHING RETURNING {STOCK_FIELDS}
        """, (value.sku, value.name, value.unit, value.reorder_point))
        row = cursor.fetchone()
        if not row:
            raise Conflict("Ya existe un material con ese código.")
        return row


@api.get("/inventory/{item_id}", response_model=StockDetail, tags=["Inventario"])
def stock_detail(item_id: int):
    with transaction(readonly=True) as cursor:
        cursor.execute(f"SELECT {STOCK_FIELDS} FROM stock_items WHERE id = %s", (item_id,))
        result = dict(required(cursor.fetchone(), "El material"))
        cursor.execute(f"SELECT {MOVEMENT_FIELDS} FROM stock_movements WHERE item_id = %s ORDER BY id DESC LIMIT 50", (item_id,))
        result["movements"] = cursor.fetchall()
        return result


@api.post("/inventory/{item_id}/movements", response_model=Movement, status_code=201, tags=["Inventario"])
def create_movement(item_id: int, value: MoveCreate):
    with transaction() as cursor:
        cursor.execute("SELECT on_hand FROM stock_items WHERE id = %s FOR UPDATE", (item_id,))
        stock = required(cursor.fetchone(), "El material")
        cursor.execute(f"SELECT {MOVEMENT_FIELDS} FROM stock_movements WHERE request_id = %s", (value.request_id,))
        previous = cursor.fetchone()
        if previous:
            expected = (item_id, value.order_id, value.kind, value.quantity, value.note)
            if tuple(previous[key] for key in ("item_id", "order_id", "kind", "quantity", "note")) != expected:
                raise Conflict("La solicitud ya está asociada a otro movimiento.")
            return previous
        if value.order_id is not None:
            cursor.execute("SELECT status FROM work_orders WHERE id = %s FOR UPDATE", (value.order_id,))
            if required(cursor.fetchone(), "La orden")["status"] != "in_progress":
                raise Conflict("Solo se pueden asignar salidas a órdenes en ejecución.")
        updated = compute_balance(stock["on_hand"], value.kind, value.quantity)
        cursor.execute("UPDATE stock_items SET on_hand = %s WHERE id = %s", (updated, item_id))
        cursor.execute(f"""
            INSERT INTO stock_movements (request_id,item_id,order_id,kind,quantity,balance_after,note)
            VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING {MOVEMENT_FIELDS}
        """, (value.request_id, item_id, value.order_id, value.kind, value.quantity, updated, value.note))
        return cursor.fetchone()


@api.get("/alerts", response_model=list[Alert], tags=["Alertas"])
def alerts(offset: Annotated[int, Query(ge=0)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 50):
    with transaction(readonly=True) as cursor:
        cursor.execute(f"SELECT * FROM operation_alerts {ALERT_ORDER} LIMIT %s OFFSET %s", (limit, offset))
        return cursor.fetchall()


app.include_router(api)
