import os
import re
import json
import sqlite3
from pathlib import Path
from datetime import datetime
from contextlib import contextmanager
from typing import List, Optional

from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from google import genai
from google.genai import types

BASE_DIR = Path(__file__).resolve().parent
# Load backend/.env no matter which folder uvicorn is started from.
load_dotenv(BASE_DIR / ".env")

app = FastAPI(title="AI Shop Manager Pro API", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # "*" origins + credentials is rejected by browsers
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = os.getenv("SHOP_DB_PATH", str(BASE_DIR / "shop_manager.db"))

# --------------------------------------------------------------------------- #
# AI helpers
# ------