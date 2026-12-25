"""Vercel serverless entrypoint for SpeakPrep.

Vercel's Python runtime loads the top-level ASGI `app` from this file;
vercel.json rewrites every path here so the FastAPI app serves the UI,
/static assets and /api/* routes as one function. The real application
lives in ../app.py so local `uvicorn app:app` and the Docker image keep
working unchanged.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app  # noqa: E402,F401
