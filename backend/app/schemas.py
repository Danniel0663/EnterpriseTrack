"""Typed web API request and response contracts."""
from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from .domain import Area, MovementKind, Priority, Status

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=100)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid")


class OrderCreate(Payload):
    request_id: UUID
    title: Title
    area: Area
    assignee: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    due_on: date
    priority: Priority


class OrderUpdate(Payload):
    version: Annotated[int, Field(gt=0)]
    status: Status
    progress: Annotated[int, Field(ge=0, le=100)]
    note: Note = ""


class Order(BaseModel):
    id: int
    title: str
    area: Area
    assignee: str
    due_on: date
    priority: Priority
    status: Status
    progress: int
    version: int
    created_at: datetime
    updated_at: datetime


class Event(BaseModel):
    id: int
    status: Status
    progress: int
    note: str
    created_at: datetime


class Movement(BaseModel):
    id: int
    item_id: int
    order_id: int | None
    kind: MovementKind
    quantity: int
    balance_after: int
    note: str
    created_at: datetime


class OrderMovement(Movement):
    item_name: str
    unit: str


class OrderDetail(Order):
    events: list[Event]
    movements: list[OrderMovement]


class StockCreate(Payload):
    sku: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Z0-9][A-Z0-9-]{1,29}$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    unit: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]
    reorder_point: Annotated[int, Field(ge=0, le=1_000_000_000)]


class Stock(BaseModel):
    id: int
    sku: str
    name: str
    unit: str
    reorder_point: int
    on_hand: int


class StockDetail(Stock):
    movements: list[Movement]


class MoveCreate(Payload):
    request_id: UUID
    kind: MovementKind
    quantity: Annotated[int, Field(gt=0, le=1_000_000_000)]
    order_id: Annotated[int, Field(gt=0)] | None = None
    note: Note = ""

    @model_validator(mode="after")
    def validate_order(self):
        if (self.kind == "issue") != (self.order_id is not None):
            raise ValueError("Las salidas requieren una orden y las entradas no están asociadas a una.")
        return self


class Alert(BaseModel):
    kind: Literal["low_stock", "blocked_order", "overdue_order"]
    entity: Literal["item", "order"]
    entity_id: int
    title: str
    severity: Literal["critical", "warning"]
    detail: str


class AreaProgress(BaseModel):
    area: Area
    total: int
    progress: int


class Overview(BaseModel):
    today: date
    total: int
    active: int
    completed: int
    alerts: int
    areas: list[AreaProgress]
    recent_orders: list[Order]
    recent_alerts: list[Alert]
