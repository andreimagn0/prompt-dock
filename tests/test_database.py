from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import ForeignKey, create_engine, inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    mapped_column,
    sessionmaker,
)

from app import main
from app.core import database
from app.core.database import Base, get_db


class ScratchBase(DeclarativeBase):
    """Test-only base so scratch tables stay out of the app metadata."""


class Parent(ScratchBase):
    __tablename__ = "test_parent"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]


class Child(ScratchBase):
    __tablename__ = "test_child"

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[int] = mapped_column(ForeignKey("test_parent.id"))


@pytest.fixture
def sqlite_engine(tmp_path) -> Generator[Engine, None, None]:
    """Explicit SQLite engine for tests; the runtime database is PostgreSQL."""

    temp_engine = create_engine(f"sqlite:///{tmp_path / 'test.db'}")
    yield temp_engine
    temp_engine.dispose()


@pytest.fixture
def temp_session(sqlite_engine: Engine) -> Generator[Session, None, None]:
    ScratchBase.metadata.create_all(sqlite_engine)

    session = sessionmaker(bind=sqlite_engine)()
    yield session

    session.close()


def test_get_db_yields_session_and_closes_it(
    monkeypatch: pytest.MonkeyPatch, sqlite_engine: Engine
) -> None:
    # Bind get_db to SQLite so the test does not need a PostgreSQL server.
    monkeypatch.setattr(
        database, "SessionLocal", sessionmaker(bind=sqlite_engine)
    )

    generator = get_db()
    db = next(generator)

    assert isinstance(db, Session)
    assert db.get_bind() is sqlite_engine

    db.connection()
    assert db.in_transaction()

    with pytest.raises(StopIteration):
        next(generator)

    assert not db.in_transaction()


def test_sqlite_foreign_keys_are_enabled(sqlite_engine: Engine) -> None:
    with sqlite_engine.connect() as connection:
        assert connection.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_startup_creates_tables(
    monkeypatch: pytest.MonkeyPatch, sqlite_engine: Engine
) -> None:
    # Tables are created by the app lifespan, not at import time.
    monkeypatch.setattr(main, "engine", sqlite_engine)
    assert inspect(sqlite_engine).get_table_names() == []

    with TestClient(main.app):
        pass

    assert set(Base.metadata.tables) <= set(
        inspect(sqlite_engine).get_table_names()
    )


def test_shared_base_has_no_test_tables() -> None:
    assert "test_parent" not in Base.metadata.tables
    assert "test_child" not in Base.metadata.tables


def test_base_models_round_trip(temp_session: Session) -> None:
    temp_session.add(Parent(id=1, name="parent"))
    temp_session.commit()

    parent = temp_session.scalars(select(Parent)).one()

    assert parent.name == "parent"


def test_foreign_key_violation_is_rejected(temp_session: Session) -> None:
    temp_session.add(Child(id=1, parent_id=999))

    with pytest.raises(IntegrityError):
        temp_session.commit()
