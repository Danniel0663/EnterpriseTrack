from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.domain import Conflict, compute_balance, validate_progress
from app.main import app


@pytest.mark.parametrize("start,end,old,new,note", [
    ("planned", "in_progress", 0, 10, ""),
    ("in_progress", "blocked", 15, 15, "Material pendiente"),
    ("blocked", "in_progress", 20, 25, ""),
    ("in_progress", "completed", 85, 100, ""),
])
def test_valid_transitions(start, end, old, new, note):
    validate_progress(start, old, end, new, note)


@pytest.mark.parametrize("start,end,old,new,note", [
    ("planned", "completed", 0, 100, ""),
    ("in_progress", "in_progress", 55, 50, ""),
    ("in_progress", "completed", 55, 99, ""),
    ("in_progress", "in_progress", 55, 100, ""),
    ("in_progress", "blocked", 55, 60, "Pendiente"),
    ("in_progress", "blocked", 55, 55, ""),
    ("in_progress", "in_progress", 55, 55, ""),
    ("completed", "in_progress", 100, 100, ""),
])
def test_invalid_transitions(start, end, old, new, note):
    with pytest.raises(Conflict):
        validate_progress(start, old, end, new, note)


def test_stock_balance_limits():
    assert compute_balance(2, "receipt", 4) == 6
    assert compute_balance(8, "issue", 8) == 0
    with pytest.raises(Conflict, match="insuficiente"):
        compute_balance(8, "issue", 9)
    with pytest.raises(Conflict, match="capacidad"):
        compute_balance(1_000_000_000, "receipt", 1)


def test_request_rejects_issue_without_order():
    with TestClient(app) as client:
        result = client.post("/api/v1/inventory/1/movements", json={
            "request_id": str(uuid4()), "kind": "issue", "quantity": 7,
        })
        assert result.status_code == 422
