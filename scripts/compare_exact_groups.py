"""Checks that two versions of CipherSpan find exactly the same duplicate groups in one folder.

Each version is built and scans the same real folder in Chrome. The groups are then compared by
the paths of their files, with each other and with a SHA-256 check that uses no CipherSpan code.
The folder is only read. Nothing is written to it or removed from it.

  pip install playwright
  python scripts/compare_exact_groups.py OLD NEW                  makes 102,000 test files
  python scripts/compare_exact_groups.py OLD NEW --files 5000     makes fewer
  python scripts/compare_exact_groups.py OLD NEW --folder PATH    uses a folder of yours

OLD and NEW are Git commits, tags or branches. Ends with exit code 1 if anything differs.
"""

import argparse
import hashlib
import http.server
import json
import os
import random
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
from collections import defaultdict
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

# The app saves its groups in the browser. Reading them there needs no change to the app.
READ_GROUPS = """async () => {
  const wait = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const groups = []
  for (const { name } of await indexedDB.databases()) {
    if (!/^cipherspan\\/guest/.test(name)) continue
    const database = await wait(indexedDB.open(name))
    const store = database.transaction('staging-sessions').objectStore('staging-sessions')
    for (const session of await wait(store.getAll())) {
      for (const { sizeBytes, sha256, verification, recommendation, files } of session.groups) {
        const suggested = files.find(({ id }) => id === recommendation?.fileId)
        groups.push({
          sizeBytes, sha256, verification,
          suggested: suggested?.relativePath ?? null,
          files: files.map(({ relativePath }) => relativePath),
        })
      }
    }
    database.close()
  }
  return groups
}"""

RECEIVE_FOLDER = """() => {
  addEventListener('dragover', (event) => event.preventDefault())
  addEventListener('drop', (event) => {
    event.preventDefault()
    event.dataTransfer.items[0].getAsFileSystemHandle().then((handle) => (window.folder = handle))
  })
  window.showDirectoryPicker = async () => window.folder
}"""


def make_folder(folder: Path, count: int) -> None:
    """The same files every time: mostly small, many of equal size, 2 in 100 with a real copy."""
    generator = random.Random(5)
    pool = generator.randbytes(4_000_000)
    copies = round(count / 51)
    for index in range(count - copies):
        size = min(2_000_000, max(20, int(generator.lognormvariate(9, 1.6))))
        start = generator.randrange(1_900_000)
        path = folder / f"d{index // 500}" / f"f{index}.dat"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(pool[start : start + size])
        if index < copies:
            shutil.copyfile(path, path.with_name(f"f{index} copy.dat"))


def group_independently(folder: Path) -> tuple[int, dict[str, list[str]]]:
    """Reads every file completely, whatever its size."""
    paths, count = defaultdict(list), 0
    for parent, _, names in os.walk(folder):
        for name in names:
            path = Path(parent, name)
            digest = hashlib.sha256()
            with open(path, "rb") as file:
                while chunk := file.read(1 << 20):
                    digest.update(chunk)
            paths[digest.hexdigest()].append(path.relative_to(folder).as_posix())
            count += 1
    return count, {key: sorted(files) for key, files in paths.items() if len(files) > 1}


def build(ref: str, target: Path) -> tuple[str, Path]:
    source = target / "source"
    source.mkdir(parents=True)
    archive = target / "source.tar"
    subprocess.run(["git", "archive", "-o", str(archive), ref], cwd=ROOT, check=True)
    with tarfile.open(archive) as tar:
        tar.extractall(source, filter="data")
    npm = shutil.which("npm") or "npm"
    subprocess.run([npm, "ci", "--silent"], cwd=source, check=True)
    subprocess.run([npm, "run", "build", "--silent"], cwd=source, check=True, stdout=subprocess.DEVNULL)
    return json.loads((source / "package.json").read_text("utf-8"))["version"], source / "dist"


def serve(directory: Path) -> http.server.ThreadingHTTPServer:
    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            if not (directory / self.path.split("?")[0].lstrip("/")).is_file():
                self.path = "/index.html"
            super().do_GET()

        def log_message(self, *_):
            pass

    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Handler, directory=str(directory))
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def scan(dist: Path, folder: Path) -> tuple[str, list[dict]]:
    server = serve(dist)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page()
        page.set_default_timeout(60_000)
        page.add_init_script("localStorage.setItem('cipherspan-welcome-seen', '1')")
        page.goto(f"http://localhost:{server.server_port}/sign-in")
        page.click('main button:has-text("Use Without")')
        page.click("aside nav >> text=My Computer")
        page.wait_for_selector('main button:has-text("Choose a Folder")')
        page.evaluate(RECEIVE_FOLDER)
        devtools = page.context.new_cdp_session(page)
        data = {"items": [], "files": [str(folder.resolve())], "dragOperationsMask": 1}
        for kind in ("dragEnter", "dragOver", "drop"):
            event = {"type": kind, "x": 600, "y": 400, "data": data}
            devtools.send("Input.dispatchDragEvent", event)
        page.wait_for_function("() => window.folder")
        page.click('main button:has-text("Choose a Folder")')
        page.wait_for_selector('main h1:has-text("found")', timeout=3_600_000)
        title = page.locator("main h1").inner_text()

        # Groups are saved in the background, so wait until there are some and they stay the same.
        groups, previous = page.evaluate(READ_GROUPS), None
        deadline = time.monotonic() + 60
        while (groups != previous or not groups) and time.monotonic() < deadline:
            time.sleep(3)
            previous, groups = groups, page.evaluate(READ_GROUPS)
        browser.close()
    server.shutdown()
    return title, groups


def by_file(groups: dict[str, list[str]]) -> dict[str, tuple[str, ...]]:
    """For every file, all files of its group."""
    return {path: tuple(files) for files in groups.values() for path in files}


def compare(name: str, left: dict[str, list[str]], right: dict[str, list[str]]) -> int:
    a, b = by_file(left), by_file(right)
    missing = sorted(a.keys() - b.keys())
    additional = sorted(b.keys() - a.keys())
    moved = sorted(path for path in a.keys() & b.keys() if a[path] != b[path])
    same = sum(1 for path in a.keys() & b.keys() if a[path] == b[path])
    contents = sorted(left.keys() ^ right.keys())
    print(f"\n{name}")
    print(f"  groups                    {len(left):>8,} | {len(right):,}")
    print(f"  files in groups           {len(a):>8,} | {len(b):,}")
    print(f"  files in the same group   {same:>8,}")
    for label, found in (
        ("missing files", missing),
        ("additional files", additional),
        ("differently grouped files", moved),
        ("different SHA-256 values", contents),
    ):
        print(f"  {label:<25} {len(found):>8,}  {found[:5] if found else ''}")
    return len(missing) + len(additional) + len(moved) + len(contents)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("old")
    parser.add_argument("new")
    parser.add_argument("--folder", type=Path)
    parser.add_argument("--files", type=int, default=102_000)
    parser.add_argument("--save", type=Path, help="write all groups to this JSON file")
    options = parser.parse_args()

    with tempfile.TemporaryDirectory(prefix="cipherspan-compare-") as temporary:
        work = Path(temporary)
        folder = options.folder
        if folder is None:
            folder = work / "folder"
            make_folder(folder, options.files)
        count, truth = group_independently(folder)
        print(f"{count:,} files in {folder}", flush=True)

        problems, results = 0, {"independent": truth}
        details = []
        for side, ref in (("old", options.old), ("new", options.new)):
            version, dist = build(ref, work / side)
            started = time.monotonic()
            title, groups = scan(dist, folder)
            seconds = time.monotonic() - started
            print(f"{side}: version {version}, “{title}”, {seconds:.0f} s", flush=True)
            results[side] = {group["sha256"]: sorted(group["files"]) for group in groups}
            # Two groups with one content, or a file that is listed twice, would be lost above.
            listed = [path for group in groups for path in group["files"]]
            repeated = len(groups) - len(results[side]) + len(listed) - len(set(listed))
            print(f"  groups or files listed twice: {repeated}")
            problems += repeated
            details.append(
                {
                    tuple(sorted(group["files"])): (
                        group["sizeBytes"],
                        group["verification"],
                        group["suggested"],
                    )
                    for group in groups
                }
            )

        problems += compare("Old | new", results["old"], results["new"])
        problems += compare("Independent check | old", truth, results["old"])
        problems += compare("Independent check | new", truth, results["new"])
        differing = sum(1 for key in details[0] if details[0][key] != details[1].get(key))
        print(f"\nGroups with another size, status or suggested copy: {differing}")
        problems += differing
        if options.save:
            options.save.write_text(json.dumps(results, indent=1), "utf-8")
    print("\nIDENTICAL" if problems == 0 else f"\nDIFFERENT: {problems} differences")
    return 0 if problems == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
