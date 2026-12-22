"""Match published PRS profile links to 2024 winners by seat and name."""
import concurrent.futures
import json
import re
import subprocess
import time
from pathlib import Path

from bs4 import BeautifulSoup

DIST = Path(__file__).resolve().parents[1] / "dist"
BASE = "https://prsindia.org"
CACHE = Path("/tmp/jaruk-voter-prs")
CACHE.mkdir(exist_ok=True)


def key(value):
    value = re.sub(r"\s*\((SC|ST)\)\s*$", "", value, flags=re.I)
    return "".join(c for c in value.casefold() if c.isalnum())


def profiles(page):
    file = CACHE / f"{page}.html"
    if not file.exists():
        temp = file.with_suffix(".tmp")
        subprocess.run(["curl", "-fLsS", "--max-time", "20",
                        f"{BASE}/mptrack?page={page}&per-page=9",
                        "-o", str(temp)], check=True)
        temp.rename(file)
        time.sleep(0.15)
    soup = BeautifulSoup(file.read_bytes(), "html.parser")
    results = {}
    for card in soup.select(".views-row"):
        link = card.select_one('h3 a[href^="/mptrack/18th-lok-sabha/"]')
        seat = card.select_one(".views-field-php .field-content")
        state = card.select_one(".views-field-field-net-revenue-railway .field-content")
        if link and seat and state:
            results[(key(state.get_text()), key(seat.get_text()), key(link.get_text()))] = BASE + link["href"]
    return results


index = {}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    futures = [pool.submit(profiles, page) for page in range(1, 64)]
    for job in concurrent.futures.as_completed(futures):
        try:
            index.update(job.result())
        except subprocess.CalledProcessError as error:
            print(error, flush=True)

output = {}
for item in json.loads((DIST / "results.json").read_text()):
    state, seat = item["state"], item["name"]
    name = item["candidates"][0][0]
    url = index.get((key(state), key(seat), key(name)))
    if url:
        output.setdefault(state, {})[seat] = url
print(f"Matched {sum(map(len, output.values()))} PRS profiles", flush=True)
(DIST / "work.json").write_text(json.dumps(output, separators=(",", ":")), encoding="utf-8")
