#!/usr/bin/env python3
"""Upload userscript + README via Contents API and attach to a GitHub Release.

Usage:
  python3 _gh_upload.py 3.6.22 "release notes..."

Requires: gh auth, push access to Elijah-Neverdie/zhihu-dark-grid
"""
from __future__ import annotations

import base64
import json
import subprocess
import sys
from pathlib import Path

REPO = "Elijah-Neverdie/zhihu-dark-grid"
ROOT = Path(__file__).resolve().parent
FILES = ["zhihu-dark-grid.user.js", "README.md"]


def gh_api(method: str, path: str, raw: bytes | None = None, fields: dict | None = None) -> dict | list | str:
    cmd = ["gh", "api", "-X", method, path]
    if fields:
        for k, v in fields.items():
            cmd.extend(["-f", f"{k}={v}"])
    if raw is not None:
        cmd.extend(["--input", "-"])
        out = subprocess.check_output(cmd, input=raw)
    else:
        out = subprocess.check_output(cmd)
    if not out:
        return {}
    try:
        return json.loads(out.decode())
    except Exception:
        return out.decode()


def put_contents(path: str, content: bytes, message: str) -> None:
    meta = gh_api("GET", f"repos/{REPO}/contents/{path}?ref=master")
    sha = meta.get("sha") if isinstance(meta, dict) else None
    body = {
        "message": message,
        "content": base64.b64encode(content).decode(),
        "branch": "master",
    }
    if sha:
        body["sha"] = sha
    gh_api("PUT", f"repos/{REPO}/contents/{path}", raw=json.dumps(body).encode())


def ensure_release(tag: str, notes: str) -> dict:
    try:
        return gh_api("GET", f"repos/{REPO}/releases/tags/{tag}")  # type: ignore
    except subprocess.CalledProcessError:
        pass
    return gh_api(
        "POST",
        f"repos/{REPO}/releases",
        raw=json.dumps(
            {
                "tag_name": tag,
                "name": tag,
                "body": notes,
                "draft": False,
                "prerelease": False,
            }
        ).encode(),
    )  # type: ignore


def upload_asset(upload_url: str, file_path: Path) -> None:
    # upload_url like https://uploads.github.com/.../assets{?name,label}
    url = upload_url.split("{", 1)[0]
    subprocess.check_call(
        [
            "gh",
            "api",
            "--method",
            "POST",
            "-H",
            "Content-Type: application/octet-stream",
            f"{url}?name={file_path.name}",
            "--input",
            str(file_path),
        ]
    )


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: _gh_upload.py <version> <notes>", file=sys.stderr)
        return 2
    version = sys.argv[1].lstrip("v")
    notes = sys.argv[2]
    tag = f"v{version}"
    msg = f"Release {version}: {notes}"
    for name in FILES:
        put_contents(name, (ROOT / name).read_bytes(), msg)
        print(f"updated contents: {name}")
    rel = ensure_release(tag, notes)
    upload_url = rel.get("upload_url") if isinstance(rel, dict) else None
    if not upload_url:
        print("no upload_url", rel, file=sys.stderr)
        return 1
    # delete existing assets with same names
    for asset in rel.get("assets") or []:
        if asset.get("name") in FILES:
            gh_api("DELETE", f"repos/{REPO}/releases/assets/{asset['id']}")
    for name in FILES:
        upload_asset(upload_url, ROOT / name)
        print(f"uploaded asset: {name}")
    print(rel.get("html_url") or tag)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
