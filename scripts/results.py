"""Convert the ECI report 33 CSV to compact per-constituency election data."""
import csv
import json
import sys
from pathlib import Path

seats = {}
with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        state, name = row["State Name"].strip(), row["PC Name"].strip()
        if not state or not name:
            continue
        seat = seats.setdefault((state, name), {
            "state": state, "name": name, "candidates": [],
        })
        candidate = row["Candidate Name"].strip()
        party = row["Party Name"].strip()
        votes = row["Votes Secured - Total"].strip()
        share = row["% of Votes Secured - Over Total Votes Polled In Constituency"].strip()
        result = [candidate, party, int(float(votes)) if votes not in ("", "NA", "-") else None,
                  float(share) if share not in ("", "NA", "-") else None]
        if party == "NOTA":
            seat["nota"] = result[2:]
        else:
            seat["candidates"].append(result)

# ECI publishes the unopposed Surat result in a separate report (2A).
seats[("Gujarat", "Surat")] = {
    "state": "Gujarat", "name": "Surat",
    "candidates": [["MUKESHKUMAR CHANDRAKAANT DALAL", "BJP", None, None]],
    "unopposed": True,
}

for seat in seats.values():
    seat["candidates"].sort(key=lambda candidate: candidate[2] or 0, reverse=True)

assert len(seats) == 543
assert sum(len(seat["candidates"]) for seat in seats.values()) == 8360
output = Path(__file__).resolve().parents[1] / "dist" / "results.json"
output.write_text(json.dumps(sorted(seats.values(), key=lambda seat: (seat["state"], seat["name"])),
                             ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
