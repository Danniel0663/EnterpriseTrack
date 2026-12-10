"""Use one bounded PostgreSQL transaction per operation."""
from contextlib import contextmanager
import os

import psycopg2
from psycopg2.extras import RealDictCursor, register_uuid

register_uuid()


@contextmanager
def transaction(*, readonly=False):
    connection = psycopg2.connect(
        host=os.getenv("ET_DB_HOST", "127.0.0.1"),
        port=os.getenv("ET_DB_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB", "enterprisetrack"),
        user=os.getenv("POSTGRES_USER", "enterprisetrack"),
        password=os.environ["POSTGRES_PASSWORD"],
        connect_timeout=5,
        cursor_factory=RealDictCursor,
        options="-c timezone=America/Bogota -c statement_timeout=8000",
    )
    try:
        connection.set_session(readonly=readonly, isolation_level="REPEATABLE READ" if readonly else "READ COMMITTED")
        with connection, connection.cursor() as cursor:
            yield cursor
    finally:
        connection.close()
