import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if not (ROOT / "data" / "masbay_dummy.sqlite").exists():  # database contoh dibuat otomatis
    subprocess.run([sys.executable, str(ROOT / "scripts" / "seed_sqlite_from_csv.py")], check=True)
