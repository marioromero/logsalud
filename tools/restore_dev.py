"""One-time cPanel recovery for D-083. Dry run unless --apply is specified."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

HOME = Path.home()
DEV = HOME / "projects/logsalud-dev"
TEMP = DEV.with_name("logsalud-dev-c12")
LAUNCH = HOME / ".local/bin/logsalud-opencode"
C11 = "2396f1e8730bf13d1577e1dbbcddf389be321fd5"
C12 = "1451827a579aeb4b9612ab95895d81af9e0699f7"
TEST = "tests/ui/agenda.spec.ts"


def check(ok, message):
    if not ok:
        raise SystemExit("BLOCK D-083 — " + message)


def git(*args, cwd=DEV):
    return subprocess.check_output(["git", *args], cwd=cwd, timeout=90)


def clean(path):
    return git("status", "--porcelain", "-uall", cwd=path)


def recover(apply):
    check(Path.cwd() == DEV and (DEV/".git").is_dir(), "revisar directorio original")
    check(git("remote", "get-url", "origin").decode().strip().removesuffix(".git") in
          ("https://github.com/marioromero/logsalud", "git@github.com:marioromero/logsalud"), "origin inesperado")
    target = git("rev-parse", "FETCH_HEAD").decode().strip()
    check(git("ls-remote", "--exit-code", "origin", "refs/heads/main").split()[0].decode() == target,
          "actualizar FETCH_HEAD desde main")
    state = json.loads(git("show", target+":.harness/state.json"))
    check(state["status"] == "READY" and state["next_actor"] == "ARCH" and not state["active_packet"]
          and not state["issue"], "hay trabajo activo")
    for path in (DEV, TEMP):
        if path.exists():
            check(path.resolve() == path, "ruta indirecta")
            for flag in ("MERGE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply","BISECT_START","index.lock"):
                check(not (path/git("rev-parse","--git-path",flag,cwd=path).decode().strip()).exists(), "Git ocupado")
    procs = subprocess.check_output(["ps","-u",str(os.getuid()),"-o","comm="]).splitlines()
    check(not any(p.strip().startswith(b"opencode") for p in procs), "cerrar OpenCode antes de migrar")
    check(LAUNCH.is_file() and not LAUNCH.is_symlink() and LAUNCH.stat().st_uid == os.getuid(), "revisar lanzador")
    original = LAUNCH.read_text()
    pattern = r'(?m)^(\s*cd +["\x27]?(?:\$HOME|\$\{HOME\}|~|'+re.escape(str(HOME))+r')/projects/logsalud-dev)(?:-c12)?(["\x27]?[ \t]*)$'
    updated, count = re.subn(pattern, r'\1\2', original)
    check(count == 1 and "logsalud-dev-c12" not in updated, "revisar cd del lanzador")
    subprocess.run(["bash","-n"], input=updated.encode(), check=True)
    branch = git("branch","--show-current").strip()
    head = git("rev-parse","HEAD").decode().strip()
    git("merge-base","--is-ancestor","refs/heads/main",target)
    git("merge-base","--is-ancestor",C12,target)
    dirty = clean(DEV)
    if branch == b"hh/f-003-c11" and head == C11:
        check(dirty in (b"", (" M "+TEST+"\n").encode()), "cambios distintos del rescate C11")
        if dirty:
            check((DEV/TEST).is_file() and not (DEV/TEST).is_symlink() and
                  (DEV/TEST).read_bytes() == git("show", C12+":"+TEST), "corrección diferente de C12")
    else:
        check(not dirty and (branch == b"main" or branch.startswith(b"hh/")), "preservar rama o cambios")
        git("merge-base","--is-ancestor",head,target)
    release = False
    if TEMP.exists():
        check((TEMP/".git").is_file() and not clean(TEMP), "revisar recuperación C12")
        check(git("rev-parse","--path-format=absolute","--git-common-dir",cwd=TEMP) ==
              git("rev-parse","--path-format=absolute","--git-common-dir"), "C12 pertenece a otro repositorio")
        tip = git("rev-parse","HEAD",cwd=TEMP).decode().strip()
        git("merge-base","--is-ancestor",tip,target)
        release = git("branch","--show-current",cwd=TEMP).strip() == b"main"
    check(branch == b"main" or release or b"branch refs/heads/main\n" not in git("worktree","list","--porcelain"),
          "main ocupada en otro directorio")
    print("Verificado", target, "respaldo de corrección necesario", bool(dirty))
    if not apply:
        return
    os.umask(0o077)
    backup = Path(tempfile.mkdtemp(prefix="logsalud-resguardo-",dir=HOME))
    print("Resguardo privado", backup, flush=True)
    (backup/"launcher").write_bytes(LAUNCH.read_bytes())
    if dirty:
        (backup/"agenda.spec.ts").write_bytes((DEV/TEST).read_bytes())
        (backup/"c11.patch").write_bytes(git("diff","--binary","--",TEST))
        check((backup/"agenda.spec.ts").read_bytes() == git("show", C12+":"+TEST), "resguardo inválido")
        git("stash","push","-m","D-083 C11 ya integrado en C12","--",TEST)
        check(not clean(DEV) and git("show","stash@{0}:"+TEST) == (backup/"agenda.spec.ts").read_bytes(), "revisar stash")
    if release:
        git("switch","--detach",tip,cwd=TEMP)
    git("switch","--no-guess","--no-overwrite-ignore","main")
    git("merge","--ff-only",target)
    check(not clean(DEV) and git("rev-parse","HEAD").decode().strip() == target, "verificar main")
    git("config","--local","--replace-all","harness.devRoot",str(DEV))
    if original != updated:
        check(LAUNCH.read_text() == original, "lanzador modificado durante la operación")
        with tempfile.NamedTemporaryFile(dir=LAUNCH.parent,delete=False) as f:
            f.write(updated.encode())
            os.fchmod(f.fileno(),0o700)
        os.replace(f.name,LAUNCH)
    print("D-083 OK", DEV, "main", target)


if __name__ == "__main__":
    check(sys.argv[1:] in ([],["--apply"]), "opción inválida")
    recover(bool(sys.argv[1:]))
