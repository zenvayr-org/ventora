"""Disposable embedded-PostgreSQL fixtures (pgserver). Real PG, no Docker."""
import os
import tempfile

import pgserver
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("VENTORA_ENVIRONMENT", "test")
os.environ.setdefault("VENTORA_SECRET_KEY", "test-secret-key-at-least-32-characters-long")
os.environ.setdefault("VENTORA_COOKIE_SECURE", "false")

API_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


@pytest.fixture(scope="session")
def pg_url():
    pg_dir = tempfile.mkdtemp(prefix="ventora-pg-")
    server = pgserver.get_server(pg_dir)
    uri = server.get_uri()  # postgresql://postgres:@/postgres?host=/tmp/...
    url = uri.replace("postgresql://", "postgresql+psycopg2://", 1)
    os.environ["VENTORA_DATABASE_URL"] = url
    yield url
    server.cleanup()
    import shutil
    shutil.rmtree(pg_dir, ignore_errors=True)


def alembic_cfg(url: str) -> Config:
    cfg = Config(os.path.join(API_DIR, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(API_DIR, "migrations"))
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    return cfg


@pytest.fixture(scope="session")
def migrated(pg_url):
    command.upgrade(alembic_cfg(pg_url), "head")
    return pg_url


@pytest.fixture(scope="session")
def engine(migrated):
    return create_engine(migrated, pool_pre_ping=True)


@pytest.fixture()
def db(engine):
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = Session()
    yield session
    session.rollback()
    session.close()
    with engine.begin() as conn:
        tables = conn.execute(text(
            "SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'alembic_version'"
        )).scalars().all()
        if tables:
            conn.execute(text("TRUNCATE " + ", ".join(f'"{t}"' for t in tables) + " CASCADE"))


@pytest.fixture()
def client(db, engine):
    from app.core import db as dbmod
    from app.main import create_app

    dbmod.engine = engine
    dbmod.SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with TestClient(create_app()) as c:
        yield c
