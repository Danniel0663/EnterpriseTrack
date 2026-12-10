"""Business rules shared by the HTTP endpoints and tests."""
from typing import Literal

Status = Literal["planned", "in_progress", "blocked", "completed"]
Area = Literal["production", "assembly", "quality", "maintenance"]
Priority = Literal["normal", "high", "critical"]
MovementKind = Literal["receipt", "issue"]
MAX_STOCK = 1_000_000_000
TRANSITIONS = {
    "planned": {"in_progress"},
    "in_progress": {"in_progress", "blocked", "completed"},
    "blocked": {"blocked", "in_progress"},
    "completed": set(),
}


class Conflict(ValueError):
    """A request conflicts with the current operational state."""


def validate_progress(old_status: Status, old_progress: int, status: Status, progress: int, note: str):
    if status not in TRANSITIONS[old_status]:
        raise Conflict("La transición de estado no está permitida.")
    if progress < old_progress:
        raise Conflict("El avance no puede retroceder.")
    if (status == "completed") != (progress == 100):
        raise Conflict("Una orden completada debe quedar al 100 % de avance.")
    if status == "blocked" and (progress != old_progress or not note):
        raise Conflict("Indica el bloqueo y conserva el avance anterior.")
    if status == old_status and progress == old_progress and not note:
        raise Conflict("Registra un cambio de estado, avance o nota.")


def compute_balance(on_hand: int, kind: MovementKind, quantity: int) -> int:
    balance = on_hand + quantity if kind == "receipt" else on_hand - quantity
    if balance < 0:
        raise Conflict("Inventario insuficiente para registrar la salida.")
    if balance > MAX_STOCK:
        raise Conflict("La cantidad supera la capacidad de registro.")
    return balance
