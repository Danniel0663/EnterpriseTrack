"""Use only against a disposable Compose environment."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import os
from uuid import uuid4

import httpx2
import pytest

BASE = os.getenv("ET_TEST_URL")
pytestmark = pytest.mark.skipif(not BASE, reason="Requires disposable Compose stack")


@pytest.fixture
def client():
    with httpx2.Client(base_url=BASE, timeout=10, trust_env=False) as connection:
        yield connection


def make_order(client, *, overdue=False):
    today = date.fromisoformat(client.get("/api/v1/overview").json()["today"])
    payload = {
        "request_id": str(uuid4()), "title": "Prueba de ajuste en línea", "area": "assembly",
        "assignee": "Equipo de prueba", "due_on": str(today + timedelta(days=-2 if overdue else 2)),
        "priority": "high",
    }
    response = client.post("/api/v1/orders", json=payload)
    assert response.status_code == 201, response.text
    return payload, response.json()


def make_material(client):
    response = client.post("/api/v1/inventory", json={
        "sku": "CHK-" + uuid4().hex[:8].upper(), "name": "Material de prueba", "unit": "unid.", "reorder_point": 3,
    })
    assert response.status_code == 201, response.text
    return response.json()["id"]


def patch(client, order, status, progress, note=""):
    return client.patch(f"/api/v1/orders/{order['id']}", json={
        "version": order["version"], "status": status, "progress": progress, "note": note,
    })


def movement(client, item_id, kind, quantity, order_id=None, request_id=None):
    return client.post(f"/api/v1/inventory/{item_id}/movements", json={
        "request_id": request_id or str(uuid4()), "kind": kind, "quantity": quantity, "order_id": order_id,
    })


def test_proxy_serves_dashboard_and_api(client):
    assert "EnterpriseTrack" in client.get("/").text
    assert client.get("/api/health").json() == {"status": "ready"}
    assert client.get("/api/openapi.json").json()["info"]["title"] == "EnterpriseTrack"
    overview = client.get("/api/v1/overview").json()
    assert overview["total"] >= 12
    assert sum(area["total"] for area in overview["areas"]) == overview["total"]


def test_order_idempotency_and_optimistic_version(client):
    payload, order = make_order(client)
    assert client.post("/api/v1/orders", json=payload).json()["id"] == order["id"]
    assert client.post("/api/v1/orders", json={**payload, "title": "Otro título"}).status_code == 409
    started = patch(client, order, "in_progress", 45)
    assert started.status_code == 200
    assert patch(client, order, "in_progress", 51).status_code == 409
    completed = patch(client, started.json(), "completed", 100)
    assert completed.status_code == 200
    assert patch(client, completed.json(), "in_progress", 100).status_code == 409
    detail = client.get(f"/api/v1/orders/{order['id']}").json()
    assert [entry["status"] for entry in detail["events"]] == ["completed", "in_progress", "planned"]


def test_receipt_replay_and_invalid_issue_are_atomic(client):
    _, order = make_order(client)
    item = make_material(client)
    action = str(uuid4())
    first = movement(client, item, "receipt", 10, request_id=action)
    replay = movement(client, item, "receipt", 10, request_id=action)
    assert first.status_code == replay.status_code == 201
    assert first.json()["id"] == replay.json()["id"]
    assert movement(client, item, "receipt", 11, request_id=action).status_code == 409
    assert movement(client, item, "issue", 2, order["id"]).status_code == 409
    assert client.get(f"/api/v1/inventory/{item}").json()["on_hand"] == 10


def test_concurrent_issues_never_overdraw_stock(client):
    _, order = make_order(client)
    assert patch(client, order, "in_progress", 10).status_code == 200
    item = make_material(client)
    assert movement(client, item, "receipt", 10).status_code == 201

    def consume(_):
        with httpx2.Client(base_url=BASE, timeout=10, trust_env=False) as isolated:
            return movement(isolated, item, "issue", 7, order["id"]).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(consume, range(2))) == [201, 409]
    assert client.get(f"/api/v1/inventory/{item}").json()["on_hand"] == 3
    detail = client.get(f"/api/v1/orders/{order['id']}").json()
    assert [record["quantity"] for record in detail["movements"]] == [7]
    assert any(a["kind"] == "low_stock" and a["entity_id"] == item for a in client.get("/api/v1/alerts").json())


def test_alerts_are_resolved_when_underlying_values_change(client):
    _, order = make_order(client, overdue=True)

    def order_alerts():
        return [record for record in client.get("/api/v1/alerts", params={"limit": 100}).json()
                if record["entity"] == "order" and record["entity_id"] == order["id"]]

    assert [record["kind"] for record in order_alerts()] == ["overdue_order"]
    started = patch(client, order, "in_progress", 10).json()
    blocked = patch(client, started, "blocked", 10, "Repuesto pendiente").json()
    assert {record["kind"] for record in order_alerts()} == {"overdue_order", "blocked_order"}
    resumed = patch(client, blocked, "in_progress", 75)
    assert resumed.status_code == 200
    assert patch(client, resumed.json(), "completed", 100).status_code == 200
    assert order_alerts() == []
