from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import SQLAlchemyError

from app.config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=5,
    pool_recycle=1800,
    connect_args={
        "connect_timeout": 5,
        "application_name": "enterprisex-reporting",
    },
)


def get_db() -> Generator[Connection, None, None]:
    """
    Provide a read-only PostgreSQL transaction.

    Every reporting and retrieval request receives a read-only
    transaction. The service cannot modify ERP records through
    this connection.
    """
    with engine.connect() as connection:
        transaction = connection.begin()
        try:
            connection.execute(text("SET TRANSACTION READ ONLY"))
            yield connection
        finally:
            if transaction.is_active:
                transaction.rollback()


def check_database() -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError:
        return False
