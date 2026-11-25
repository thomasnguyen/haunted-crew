"""In-gateway routes for The Haunted Crew page. Read-only: nothing here writes a file.

The page asks for three things: the projects with their lanes, one picture, one review. The project list is the
file ~/.haunted-crew/projects.json that `haunt.mjs init` keeps (HAUNTED_CREW_HOME moves it). A picture or a review is
served only when the project is on that list and the file really lives under that project's .crew/evidence/ or
.crew/zombie/, after symlinks and ".." are resolved. Anything else is a plain 404.
"""
import asyncio
import glob
import json
import os
import re
import shutil
from dataclasses import dataclass
from typing import Any, Callable

from aiohttp import web

STATUS_TIMEOUT_S = 20
MAX_PICTURE_BYTES = 25 * 1024 * 1024
MAX_REVIEW_BYTES = 256 * 1024
# The same shape bin/lib.mjs accepts as a lane name.
LANE_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{1,40}$")


@dataclass(frozen=True)
class Route:
    method: str
    path: str
    handler: Callable


def register_routes(ctx: Any):
    return [
        Route("GET", "/projects", list_projects),
        Route("GET", "/picture", get_picture),
        Route("GET", "/review", get_review),
    ]


# ---- projects.json and containment ------------------------------------------------------------------------------


def projects_file() -> str:
    home = os.environ.get("HAUNTED_CREW_HOME") or os.path.join(os.path.expanduser("~"), ".haunted-crew")
    return os.path.join(home, "projects.json")


def read_projects() -> list:
    try:
        with open(projects_file(), encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        return []
    if not isinstance(data, list):
        return []
    return [p for p in data if isinstance(p, str) and os.path.isabs(p)]


def listed_project(candidate: str):
    """The real path of `candidate` if projects.json lists it, else None."""
    if not candidate or "\x00" in candidate or not os.path.isabs(candidate):
        return None
    real = os.path.realpath(candidate)
    for project in read_projects():
        if os.path.realpath(project) == real:
            return real
    return None


def inside(root: str, path: str) -> bool:
    root = os.path.realpath(root)
    path = os.path.realpath(path)
    return path != root and path.startswith(root + os.sep)


def safe_evidence_file(project: str, file: str, suffix: str, roots=("evidence", "zombie")):
    """The real path of `file` when it is a regular file of the right type under the project's crew folders."""
    if not file or "\x00" in file or not os.path.isabs(file):
        return None
    real = os.path.realpath(file)
    if not real.endswith(suffix) or not os.path.isfile(real):
        return None
    for name in roots:
        if inside(os.path.join(project, ".crew", name), real):
            return real
    return None


def not_found() -> web.Response:
    return web.Response(status=404, text="not found", content_type="text/plain")


# ---- node and the status subprocess ----------------------------------------------------------------------------


def version_key(path: str):
    match = re.search(r"/v(\d+)\.(\d+)\.(\d+)/", path)
    return tuple(int(n) for n in match.groups()) if match else (0, 0, 0)


def find_node():
    """The gateway may start from the Dock with a short PATH, so look in the usual places too."""
    found = shutil.which("node")
    if found:
        return found
    for candidate in ("/opt/homebrew/bin/node", "/usr/local/bin/node"):
        if os.access(candidate, os.X_OK):
            return candidate
    nvm = sorted(glob.glob(os.path.expanduser("~/.nvm/versions/node/*/bin/node")), key=version_key, reverse=True)
    return nvm[0] if nvm else None


def child_env(node: str) -> dict:
    # haunt.mjs runs git, which a short PATH may not reach.
    env = dict(os.environ)
    extra = [os.path.dirname(node), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"]
    env["PATH"] = os.pathsep.join(extra + [p for p in env.get("PATH", "").split(os.pathsep) if p])
    return env


def mtime_ms(path: str) -> int:
    try:
        return int(os.stat(path).st_mtime * 1000)
    except OSError:
        return 0


def newest_activity(project: str, lane: dict) -> int:
    """When the lane last changed: its brief, its review or any compare picture. Used to put the newest first."""
    name = lane.get("name", "")
    stamps = []
    if isinstance(name, str) and LANE_NAME.match(name):
        stamps.append(mtime_ms(os.path.join(project, ".crew", "briefs", name + ".md")))
        stamps.append(mtime_ms(os.path.join(project, ".crew", "evidence", name, "review.md")))
        stamps.append(mtime_ms(os.path.join(project, ".crew", "evidence", name, "line.log")))
    for picture in lane.get("compares") or []:
        if isinstance(picture, str):
            stamps.append(mtime_ms(picture))
    return max(stamps or [0])


def read_lanes(project: str, payload: dict) -> list:
    lanes = [lane for lane in payload.get("lanes", []) if isinstance(lane, dict)]
    for lane in lanes:
        lane["updated"] = newest_activity(project, lane)
    return sorted(lanes, key=lambda lane: (lane["updated"], str(lane.get("name", ""))), reverse=True)


async def project_entry(project: str) -> dict:
    name = os.path.basename(project.rstrip(os.sep)) or project
    script = os.path.join(project, ".crew", "bin", "haunt.mjs")
    if not os.path.isfile(script):
        return {"path": project, "name": name, "error": "No .crew/bin/haunt.mjs here. Run haunt.mjs init for this project."}
    node = find_node()
    if not node:
        return {"path": project, "name": name, "error": "Node.js was not found on this machine."}
    try:
        proc = await asyncio.create_subprocess_exec(
            node, script, "status", "--json",
            cwd=project, env=child_env(node),
            stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
    except OSError as error:
        return {"path": project, "name": name, "error": f"Could not start node: {error}"}
    try:
        out, err = await asyncio.wait_for(proc.communicate(), timeout=STATUS_TIMEOUT_S)
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        return {"path": project, "name": name, "error": f"haunt.mjs status took longer than {STATUS_TIMEOUT_S} seconds."}
    if proc.returncode != 0:
        detail = err.decode("utf-8", "replace").strip()[:400] or f"exit code {proc.returncode}"
        return {"path": project, "name": name, "error": detail}
    try:
        payload = json.loads(out.decode("utf-8", "replace"))
    except ValueError:
        return {"path": project, "name": name, "error": "haunt.mjs status did not print JSON."}
    if not isinstance(payload, dict):
        return {"path": project, "name": name, "error": "haunt.mjs status printed an unexpected shape."}
    lanes = await asyncio.to_thread(read_lanes, project, payload)
    return {"path": project, "name": name, "lanes": lanes}


# ---- handlers ---------------------------------------------------------------------------------------------------


async def list_projects(request: web.Request, ctx: Any) -> web.Response:
    seen = []
    for project in read_projects():
        if project not in seen and os.path.isdir(project):
            seen.append(project)
    entries = await asyncio.gather(*(project_entry(project) for project in seen))
    return web.json_response({"projects": list(entries)})


async def get_picture(request: web.Request, ctx: Any) -> web.Response:
    project = listed_project(request.query.get("project", ""))
    if not project:
        return not_found()
    path = safe_evidence_file(project, request.query.get("file", ""), ".png")
    if not path:
        return not_found()

    def read() -> bytes:
        with open(path, "rb") as handle:
            return handle.read(MAX_PICTURE_BYTES + 1)

    try:
        body = await asyncio.to_thread(read)
    except OSError:
        return not_found()
    if len(body) > MAX_PICTURE_BYTES:
        return not_found()
    return web.Response(
        body=body,
        content_type="image/png",
        headers={"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"},
    )


async def get_review(request: web.Request, ctx: Any) -> web.Response:
    project = listed_project(request.query.get("project", ""))
    lane = request.query.get("lane", "")
    if not project or not LANE_NAME.match(lane):
        return not_found()
    expected = os.path.join(project, ".crew", "evidence", lane, "review.md")
    path = safe_evidence_file(project, expected, ".md", roots=("evidence",))
    if not path or os.path.basename(path) != "review.md":
        return not_found()

    def read() -> str:
        with open(path, "rb") as handle:
            return handle.read(MAX_REVIEW_BYTES).decode("utf-8", "replace")

    try:
        text = await asyncio.to_thread(read)
    except OSError:
        return not_found()
    return web.json_response({"text": text})
