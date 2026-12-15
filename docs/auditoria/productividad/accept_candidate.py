"""Run the shared scope, build and browser acceptance in a disposable copy."""

import argparse
import os
from pathlib import Path
import subprocess


AGENDA = "resources/js/Features/Agenda/"
EDITOR = AGENDA + "WeeklyHoursEditor.vue"
CASES = {
    "P2": ({EDITOR}, (
        "professional restores inherited hours only after confirming edits to discard",
        "restoring inheritance inside the weekly editor protects unsaved changes",
        "professional self-edit stays individual and never touches the practice default",
    )),
    "P3": ({EDITOR}, (
        "P3 applies copying to weekdays without changing weekends",
        "weekly hours copy a day to the selected days",
    )),
    "P4": ({AGENDA + "AgendaPanel.vue", AGENDA + "AdminAgendaPanel.vue",
            "resources/js/Components/DiscardDraftNotice.vue"}, (
        "P4 confirms professional closing before discarding a draft",
        "switching admin editors keeps unsaved weekly changes until confirmed",
        "restoring inheritance inside the weekly editor protects unsaved changes",
        "weekly hours cancellation keeps the saved week",
    )),
}


def git(*args):
    return subprocess.check_output(["git", *args])


def paths(*args):
    return set(filter(None, git(*args).decode("utf-8").split("\0")))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=CASES)
    parser.add_argument("baseline", help="exact Git SHA sealed after laboratory setup")
    args = parser.parse_args()
    head = git("rev-parse", "HEAD").decode().strip()
    if args.baseline != head or not Path("playwright.acceptance.config.ts").is_file():
        parser.exit(2, "LAB_BLOCK: expected disposable baseline and runner\n")

    allowed, filters = CASES[args.case]
    changed = paths("diff", "--name-only", "--no-renames", "-z", "HEAD", "--")
    changed |= paths("ls-files", "--others", "--exclude-standard", "-z")
    if not changed or not changed <= allowed:
        parser.exit(2, f"LAB_SCOPE_FAIL: missing edit or unexpected paths: {sorted(changed - allowed)}\n")
    if not Path("node_modules/@playwright/test").is_dir():
        parser.exit(2, "LAB_BLOCK: install the locked dependencies in preparation\n")

    npm = "npm.cmd" if os.name == "nt" else "npm"
    print("LAB_SCOPE_PASS", flush=True)
    build = subprocess.run([npm, "run", "build"], check=False)
    if build.returncode:
        parser.exit(build.returncode, "LAB_BUILD_FAIL\n")
    browser = subprocess.run(["node", "node_modules/@playwright/test/cli.js", "test",
                              "--config=playwright.acceptance.config.ts", "agenda.spec.ts",
                              "--grep", "|".join(filters)], check=False)
    if browser.returncode:
        parser.exit(browser.returncode, "LAB_BROWSER_FAIL\n")
    print("LAB_ACCEPTED", flush=True)


if __name__ == "__main__":
    main()
