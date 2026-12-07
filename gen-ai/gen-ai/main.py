"""Entry point root untuk FastAPI di Vercel (zero-config) maupun uvicorn lokal: uvicorn main:app."""
from service.app.main import app  # noqa: F401
