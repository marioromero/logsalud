"""LogSalud synthetic frontend preview only. No cPanel build, SSH or DB access."""
import argparse
import ftplib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys
import urllib.parse
import urllib.request
import uuid

REPO = "marioromero/logsalud"
SITE = "https://logsalud.cl"
URL = SITE + "/preview"
MARKER = ".logsalud-preview.json"
STABLE = ("app.css", "app.js")
MAX_FILE = 32 * 1024 * 1024
MAX_TOTAL = 128 * 1024 * 1024
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"[0-9a-f]{64}")
ASSET = re.compile(r"assets/[A-Za-z0-9][A-Za-z0-9_.-]*")
RUNTIME_PREFIX = ("app/", "bootstrap/", "config/", "database/", "routes/",
                  "resources/views/", "public/")
RUNTIME_FILES = {"artisan", "composer.json", "composer.lock"}
CONTROL_PREFIX = ("docs/", ".harness/", ".github/", "harness/", "tools/", "tests/")
CONTROL_FILES = {"AGENTS.md", "START-HERE.md", "MANUAL-SERVIDOR.md"}


class Block(Exception):
    pass


def require(ok, message):
    if not ok:
        raise Block(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args],
                                   stderr=subprocess.DEVNULL, timeout=60)


def runtime_fingerprint(root):
    entries = git(root, "ls-tree", "-r", "-z", "HEAD").split(b"\0")
    keep = []
    for record in entries:
        if not record:
            continue
        name = record.split(b"\t", 1)[1].decode("utf-8")
        if name in RUNTIME_FILES or (name.startswith(RUNTIME_PREFIX) and
                                    not name.startswith("public/build/")):
            keep.append(record)
    require(keep, "No tracked preview runtime found")
    return digest(b"\0".join(keep) + b"\0")


def api(path):
    token = os.environ.get("GH_TOKEN", "")
    require(bool(token), "GitHub read token unavailable")
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + path,
        headers={"Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
                 "User-Agent": "LogSalud-preview-verifier"})
    with urllib.request.urlopen(request, timeout=30) as result:
        return json.load(result)


def required_runs(sha, event, branch):
    rows = api("/actions/runs?" + urllib.parse.urlencode(
        {"head_sha": sha, "event": event, "per_page": 100}))["workflow_runs"]
    results = {}
    needed = {"project-ci.yml": ("Full project gates", ("Execute full project gate plan",)),
              "harness.yml": ("Validate project contracts", ("Validate project contracts", "Validate candidate scope"))}
    for workflow, (job_name, step_names) in needed.items():
        selected = [row for row in rows if row.get("head_sha") == sha
                    and row.get("head_branch") == branch and row.get("event") == event
                    and row.get("path", "").split("@")[0] == ".github/workflows/" + workflow]
        require(selected, "Exact required CI run unavailable: " + workflow)
        row = max(selected, key=lambda x: (x["run_number"], x["run_attempt"], x["id"]))
        require(row["status"] == "completed" and row["conclusion"] == "success",
                "Required CI not successful: " + workflow)
        jobs = api("/actions/runs/" + str(row["id"]) + "/jobs?per_page=100")["jobs"]
        matches = [job for job in jobs if job.get("name") == job_name and job.get("conclusion") == "success"]
        require(len(matches) == 1, "Expected successful job unavailable")
        steps = {s["name"]: s["conclusion"] for s in matches[0].get("steps", [])}
        require(all(steps.get(name) == "success" for name in step_names),
                "Full executed gate evidence unavailable (control-only or reused is not enough)")
        results[workflow] = row["id"]
    return results


def live_main(root, target):
    git(root, "fetch", "--no-tags", "origin", "main")
    main = git(root, "rev-parse", "FETCH_HEAD").decode().strip()
    require(main == api("/branches/main")["commit"]["sha"], "Main moved during verification")
    subprocess.check_call(["git", "-C", str(root), "merge-base", "--is-ancestor", target, main],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
    names = git(root, "diff", "--name-only", "-z", target, main).decode().split("\0")
    require(all(not n or n.startswith(CONTROL_PREFIX) or n in CONTROL_FILES for n in names),
            "A newer product version exists; never deploy a stale candidate")
    return main


def qualify(root, target, automatic):
    require(bool(SHA.fullmatch(target)), "Expected full target SHA")
    require(git(root, "rev-parse", "HEAD").decode().strip() == target, "Wrong product checkout")
    require(not git(root, "status", "--porcelain", "--untracked-files=all"), "Dirty product checkout")
    state = json.loads((root / ".harness/state.json").read_text(encoding="utf-8"))
    parents = git(root, "rev-list", "--parents", "-n", "1", target).decode().split()
    active = state.get("active_packet")
    if state.get("phase") != "FRONTEND" or not active or len(parents) != 3:
        if automatic:
            return None
        raise Block("Not an integrated FRONTEND correction")
    prs = api("/commits/" + target + "/pulls?per_page=100")
    matches = [p for p in prs if p.get("merge_commit_sha") == target and p.get("merged_at")
               and p["base"]["ref"] == "main" and p["base"]["repo"]["full_name"] == REPO
               and p["head"]["repo"]["full_name"] == REPO
               and p["head"]["ref"] == "hh/" + active.lower() and p["head"]["sha"] == parents[2]]
    if not matches and automatic:
        return None
    require(len(matches) == 1, "No exact authorized product PR association")
    pr = matches[0]
    require(git(root, "rev-parse", target + "^{tree}") == git(root, "rev-parse", parents[2] + "^{tree}"),
            "Merged tree differs from exact tested candidate")
    main = live_main(root, target)
    candidate = required_runs(parents[2], "pull_request", pr["head"]["ref"])
    integration = required_runs(target, "push", "main")
    return dict(target=target, main=main, pr=pr["number"], candidate=candidate, integration=integration)


def asset_name(name):
    return name in STABLE or (bool(ASSET.fullmatch(name)) and ".." not in name)


def assets(folder):
    out = {}
    for item in sorted(folder.rglob("*")):
        require(not item.is_symlink(), "Symlink in build output")
        if item.is_dir():
            continue
        name = item.relative_to(folder).as_posix()
        require(item.is_file() and asset_name(name), "Unexpected build artifact path")
        require(0 < item.stat().st_size <= MAX_FILE, "Build file size outside approved bounds")
        out[name] = item.read_bytes()
    require(set(STABLE) <= set(out) and sum(map(len, out.values())) <= MAX_TOTAL,
            "Missing stable build files or oversized bundle")
    return out


def bundle(root, artifact, target):
    require(git(root, "rev-parse", "HEAD").decode().strip() == target, "Build target changed")
    contents = assets(root / "public/build")
    artifact.mkdir(parents=True, exist_ok=False)
    for name, data in contents.items():
        path = artifact / "build" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    manifest = {"schema": 1, "repository": REPO, "target": target,
                "runtime": runtime_fingerprint(root), "assets": {k: digest(v) for k, v in contents.items()}}
    (artifact / "manifest.json").write_bytes(canonical(manifest))
    return manifest


def read_bundle(artifact, target):
    m = json.loads((artifact / "manifest.json").read_text(encoding="utf-8"))
    data = assets(artifact / "build")
    require(m.get("schema") == 1 and m.get("repository") == REPO and m.get("target") == target
            and isinstance(m.get("runtime"), str) and DIGEST.fullmatch(m["runtime"])
            and m.get("assets") == {k: digest(v) for k, v in data.items()}, "Invalid artifact manifest")
    return m, data


def https(path, limit=MAX_FILE):
    require(path.startswith("/") and not path.startswith("//"), "Invalid preview path")
    sep = "&" if "?" in path else "?"
    req = urllib.request.Request(SITE + path + sep + "lsprobe=" + uuid.uuid4().hex,
        headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache",
                 "User-Agent": "LogSalud-preview-verifier"})
    with urllib.request.urlopen(req, timeout=30, context=ssl.create_default_context()) as res:
        final = urllib.parse.urlsplit(res.geturl())
        require(final.scheme == "https" and final.netloc == "logsalud.cl"
                and final.path == urllib.parse.urlsplit(path).path and res.status == 200
                and res.headers.get("Content-Encoding", "identity") == "identity",
                "Unexpected preview HTTPS response")
        data = res.read(limit + 1)
    require(len(data) <= limit, "Oversized HTTPS response")
    return data


def online(hashes, fetch=https, all_assets=False):
    version = digest((hashes["app.css"] + "|" + hashes["app.js"]).encode())
    html = fetch("/preview", 2 * 1024 * 1024).decode("utf-8")
    require(all("/build/" + name + "?v=" + version in html for name in STABLE),
            "Preview HTML does not reference the exact asset version")
    selected = hashes if all_assets else {k: hashes[k] for k in STABLE}
    for name, expected in selected.items():
        require(digest(fetch("/build/" + name + "?v=" + version)) == expected,
                "HTTPS served asset digest mismatch")
    fetch("/preview?qa=tools", 2 * 1024 * 1024)
    return version


class Remote:
    def __init__(self, ftp):
        self.ftp = ftp

    def read(self, name):
        result = io.BytesIO()
        def append(chunk):
            require(result.tell() + len(chunk) <= MAX_FILE, "Remote file exceeds bound")
            result.write(chunk)
        self.ftp.retrbinary("RETR " + name, append)
        return result.getvalue()

    def exists(self, name):
        parent, _, leaf = name.rpartition("/")
        return any(n == leaf for n, _ in self.ftp.mlsd(parent or "."))

    def write_new(self, name, data):
        if self.exists(name):
            require(self.read(name) == data, "Remote publication staging conflict")
        else:
            self.ftp.storbinary("STOR " + name, io.BytesIO(data))
        require(self.read(name) == data, "FTPS upload verification failed")

    def replace(self, source, dest):
        self.ftp.rename(source, dest)

    def probe_replace(self):
        first = ".ls-probe-" + uuid.uuid4().hex
        second = first + "-target"
        self.write_new(first, b"LogSalud preview rename probe")
        self.write_new(second, b"old")
        self.replace(first, second)
        require(self.read(second) == b"LogSalud preview rename probe", "FTPS atomic file rename unavailable")
        self.ftp.delete(second)


def publish(remote, m, data, fetch=https):
    previous_raw = remote.read(MARKER)
    previous = json.loads(previous_raw)
    require(previous.get("schema") == 1 and previous.get("repository") == REPO
            and previous.get("environment") == "synthetic-frontend"
            and previous.get("url") == URL and previous.get("runtime") == m["runtime"]
            and isinstance(previous.get("deployed_sha"), str) and SHA.fullmatch(previous["deployed_sha"]),
            "Preview target identity or PHP/runtime fingerprint mismatch; no upload")
    require(set(STABLE) <= previous.get("assets", {}).keys()
            and all(isinstance(v, str) and DIGEST.fullmatch(v) for v in previous["assets"].values()),
            "Missing previous known-good asset receipt")
    old = {k: remote.read(k) for k in STABLE}
    require(all(digest(v) == previous["assets"][k] for k, v in old.items()), "Remote baseline drift")
    online(previous["assets"], fetch)
    if previous["deployed_sha"] == m["target"]:
        require(previous["assets"] == m["assets"], "Already published SHA has different build bytes")
        return dict(status="ALREADY_PUBLISHED", sha=m["target"], asset_version=online(m["assets"], fetch, True))
    remote.probe_replace()
    # Vite's hashed chunks are immutable; keep prior chunks so existing clients
    # and rollback retain their dependencies. Never mirror or delete prior files.
    for name, content in data.items():
        if name not in STABLE:
            remote.write_new(name, content)
    stem = ".ls-" + m["target"]
    stages, backups = {}, {}
    for name in STABLE:
        stages[name] = stem + "-new-" + name
        backups[name] = stem + "-old-" + name
        remote.write_new(stages[name], data[name])
        remote.write_new(backups[name], old[name])
    new_marker = dict(previous, deployed_sha=m["target"], assets=m["assets"])
    new_raw = canonical(new_marker)
    marker_stage = stem + "-marker"
    remote.write_new(marker_stage, new_raw)
    try:
        for name in STABLE:
            remote.replace(stages[name], name)
        version = online(m["assets"], fetch, True)
        remote.replace(marker_stage, MARKER)
        require(remote.read(MARKER) == new_raw, "Publication marker not verified")
        return dict(status="PUBLISHED", sha=m["target"], asset_version=version)
    except Exception:
        # An uncertain marker write is reconciled before touching anything.
        try:
            current = remote.read(MARKER)
            if current == new_raw:
                return dict(status="PUBLISHED", sha=m["target"], asset_version=online(m["assets"], fetch, True))
            require(current == previous_raw, "Marker changed independently")
            for name in STABLE:
                observed = remote.read(name)
                require(observed in (old[name], data[name]), "Remote asset changed independently")
                if observed != old[name]:
                    restore = stem + "-restore-" + name
                    remote.write_new(restore, remote.read(backups[name]))
                    remote.replace(restore, name)
            online(previous["assets"], fetch)
        except Exception:
            raise Block("Publication uncertain; backups retained, stop and reconcile the preview manually") from None
        raise Block("Publication failed; previous preview verified and restored") from None


def run():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["qualify", "fingerprint", "bundle", "publish"])
    p.add_argument("--root", type=Path, default=Path.cwd())
    p.add_argument("--target", default="")
    p.add_argument("--artifact", type=Path)
    p.add_argument("--automatic", action="store_true")
    a = p.parse_args()
    if a.command == "fingerprint":
        print(runtime_fingerprint(a.root))
    elif a.command == "qualify":
        result = qualify(a.root, a.target, a.automatic)
        print(json.dumps(result or {"status": "NOT_PRODUCT_CORRECTION"}))
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
                out.write("publish=" + ("true" if result else "false") + "\n")
    elif a.command == "bundle":
        result = bundle(a.root, a.artifact, a.target)
        print(json.dumps({"target": result["target"], "asset_count": len(result["assets"])}))
    else:
        require(os.environ.get("GITHUB_ACTIONS") == "true", "Use the approved private GitHub deployment environment")
        m, data = read_bundle(a.artifact, a.target)
        # Requalification before connection is done in a separate secret-free step.
        host = os.environ.get("FTPS_HOST", "")
        user = os.environ.get("FTPS_USERNAME", "")
        password = os.environ.get("FTPS_PASSWORD", "")
        require(bool(host and user and password), "Private FTPS credentials missing")
        require(re.fullmatch(r"[A-Za-z0-9.-]+", host), "FTPS hostname invalid")
        ftp = ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=25)
        try:
            ftp.connect(host, 21)
            ftp.login(user, password, secure=True)
            ftp.prot_p()
            ftp.cwd("/")  # FTP account must be chrooted to the exact public/build directory.
            print(json.dumps(publish(Remote(ftp), m, data)))
        finally:
            ftp.close()


if __name__ == "__main__":
    try:
        run()
    except Block as exc:
        print("BLOCK: " + str(exc), file=sys.stderr)
        sys.exit(1)
    except Exception:
        # Do not expose provider responses, host, account or any secret.
        print("BLOCK: preview operation failed; inspect sanitized workflow evidence before retrying",
              file=sys.stderr)
        sys.exit(1)

