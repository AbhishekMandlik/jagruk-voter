"""Import public MyNeta comparison rows. Join only unique exact normalized names."""
import concurrent.futures
import json
import re
import subprocess
import time
import unicodedata
from pathlib import Path

from bs4 import BeautifulSoup

BASE = "https://myneta.info/LokSabha2024/index.php?"
DIST = Path(__file__).resolve().parents[1] / "dist"
CACHE = Path("/tmp/jaruk-voter-myneta")
CACHE.mkdir(exist_ok=True)


def fetch(action, key, number):
    file = CACHE / f"{key}-{number}.html"
    if not file.exists():
        temp = file.with_suffix(".tmp")
        command = ["curl", "-fLsS", "--retry", "1", "--max-time", "12",
                   f"{BASE}action={action}&{key}={number}", "-o", str(temp)]
        subprocess.run(command, check=True)
        temp.rename(file)
        time.sleep(0.15)
    return BeautifulSoup(file.read_bytes(), "html.parser")


def normalize(name):
    name = name.replace("&", " and ")
    name = re.sub(r"\s*\((SC|ST)\)\s*$", "", name, flags=re.I)
    return "".join(c for c in unicodedata.normalize("NFKC", name).casefold() if c.isalnum())


def number(cell):
    first = next(cell.stripped_strings, "")
    if first.casefold() == "nil":
        return 0
    match = re.fullmatch(r"(?:Rs\.?\s*)?([\d,]+)", first)
    return int(match[1].replace(",", "")) if match else None


def disclosure(seat_id):
    page = fetch("show_candidates", "constituency_id", seat_id)
    title = page.title.get_text(strip=True)
    match = re.search(r"List of Candidates in (.+?)\s*:\s*(.+?) Lok Sabha 2024", title, re.I)
    if not match:
        return None
    seat, state = match.groups()
    people = {}
    for link in page.select('tr a[href^="candidate.php?candidate_id="]'):
        cells = link.find_parent("tr").find_all("td", recursive=False)
        if len(cells) < 8:
            continue
        name = normalize(link.get_text(strip=True))
        person = [int(link["href"].split("=")[-1]), number(cells[3]), number(cells[6]), number(cells[7])]
        if name in people:
            people[name] = None
        else:
            people[name] = person
    return seat, state, seat_id, people


def collect(pool, fn, items):
    futures = {pool.submit(fn, item): item for item in items}
    for job in concurrent.futures.as_completed(futures):
        try:
            result = job.result()
            if result is not None:
                yield result
        except Exception as error:
            print(f"{fn.__name__} {futures[job]}: {error}", flush=True)


STATE_ALIASES = {
    "nctofdelhi": "delhi", "delhinct": "delhi",
    "dadranagarhavelianddamananddiu": "dadraandnagarhavelianddamananddiu",
}
SEAT_ALIASES = {
    ("andhrapradesh", "kurnoolu"): "kurnool",
    ("bihar", "patliputra"): "pataliputra",
    ("uttarpradesh", "baharaich"): "bahraich",
    ("westbengal", "bardhamandurgapur"): "burdwandurgapur",
}
def state_key(value):
    key = normalize(value.replace("&", " and "))
    return STATE_ALIASES.get(key, key)


with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    home_file = CACHE / "index.html"
    if not home_file.exists():
        home_file.write_bytes(subprocess.check_output(
            ["curl", "-fLsS", "--max-time", "15", "https://myneta.info/LokSabha2024/"]))
    home = home_file.read_text(encoding="utf-8", errors="replace")
    seat_ids = {int(value) for value in re.findall(r"action=show_candidates&constituency_id=(\d+)", home)}
    print(f"Found {len(seat_ids)} source constituencies", flush=True)
    disclosures = list(collect(pool, disclosure, seat_ids))

index = {(state_key(state), normalize(seat)): (seat_id, people)
         for seat, state, seat_id, people in disclosures}
results = json.loads((DIST / "results.json").read_text())
output = {}
total = 0
for item in results:
    key = (state_key(item["state"]), normalize(item["name"]))
    key = (key[0], SEAT_ALIASES.get(key, key[1]))
    if key not in index:
        continue
    seat_id, people = index[key]
    matched = {candidate[0]: people[normalize(candidate[0])] for candidate in item["candidates"]
               if people.get(normalize(candidate[0]))}
    # MyNeta's comparison table renders this amount as an image. The
    # linked candidate affidavit profile gives the exact gross total.
    for record in matched.values():
        if record[0] == 8974 and record[2] is None:
            record[2] = 30206889
    total += len(matched)
    output.setdefault(item["state"], {})[item["name"]] = {"id": seat_id, "people": matched}

print(f"Linked {total} candidates across {sum(map(len, output.values()))} seats", flush=True)
(DIST / "disclosures.json").write_text(json.dumps(output, separators=(",", ":")), encoding="utf-8")
