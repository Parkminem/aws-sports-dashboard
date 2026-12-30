import json
from pathlib import Path

from fastapi import FastAPI

app = FastAPI(title="Sports Dashboard API")

# Read the checked-in KBO snapshot once when the API process starts.
PARKS_FILE = Path(__file__).with_name("data") / "kbo-park-baselines.json"
PARKS = json.loads(PARKS_FILE.read_text(encoding="utf-8"))


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/parks")
def parks():
    return PARKS
