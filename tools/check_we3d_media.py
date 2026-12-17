"""Run from the clean Wolfepstein checkout. Require clearance for new or replaced media."""
import json
from pathlib import Path

live = Path("../site/public/play/wolfepstein-3d/game")
ledger = {entry["path"]: entry.get("commercial_ok") is True
          for entry in json.loads(Path("assets/LICENSES.json").read_text())["assets"]}
blocked = []
for file in Path("dist").rglob("*"):
    if file.is_symlink():
        raise SystemExit(f"Symlink in release: {file}")
    if not file.is_file():
        continue
    rel = file.relative_to("dist").as_posix()
    if rel in ledger:
        if not ledger[rel]:
            blocked.append(rel)
    elif file.suffix.lower() in {".mp3", ".ogg", ".wav", ".mp4", ".webm", ".png", ".jpg", ".jpeg", ".gif", ".webp"}:
        old = live / rel
        if not old.is_file() or old.read_bytes() != file.read_bytes():
            blocked.append(rel)
if blocked:
    raise SystemExit(f"Missing commercial approval: {blocked}")
