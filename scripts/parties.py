"""Extract party figures from PDFKit text of the ADR 2024 winners report.

Input has a form feed followed by 'PAGE <number>' before each page.
"""
import json
import re
import sys
from pathlib import Path

# Report page 22, ordered by seats won. Independents are outside the party list.
PARTIES = [
    ("BJP", "Bharatiya Janata Party", 240, 94),
    ("INC", "Indian National Congress", 99, 49),
    ("SP", "Samajwadi Party", 37, 21),
    ("AITC", "All India Trinamool Congress", 29, 13),
    ("DMK", "Dravida Munnetra Kazhagam", 22, 13),
    ("TDP", "Telugu Desam Party", 16, 8),
    ("JD(U)", "Janata Dal (United)", 12, 2),
    ("Shivsena (Uddhav Balasaheb Thackeray)", "Shiv Sena (Uddhav Balasaheb Thackeray)", 9, 3),
    ("Nationalist Congress Party – Sharadchandra Pawar", "Nationalist Congress Party – Sharadchandra Pawar", 8, 2),
    ("Shiv Sena", "Shiv Sena", 7, 5),
]
parties = {
    code.casefold(): dict(name=name, seats=seats, withCases=with_cases, cases=0, corruption=[])
    for code, name, seats, with_cases in PARTIES
}
counts = dict.fromkeys(parties, 0)
text = Path(sys.argv[1]).read_text()
text = text[text.index("PAGE 110\n"):]
winners = list(re.finditer(r"^\s*(\d{1,3}) Name:\s*(.+)$", text, re.M))
assert [int(winner[1]) for winner in winners] == list(range(1, 252))

# Match the statute in the offence description before the case number, since
# a court's title alone can mention the Act even for other listed offences.
statute = re.compile(
    r"other\s+details\s*[-–]"
    r"(?:(?!case\s*no\.?\s*[-–]|\d+\.\s*IPC\s+Sections).){0,420}?"
    r"(?:Prevention\s+of\s+Corruption\s+Act|\bP\.?\s*C\.?\s*Act\b)",
    re.I | re.S,
)
for index, winner in enumerate(winners):
    end = winners[index + 1].start() if index + 1 < len(winners) else len(text)
    entry = text[winner.end():end]
    code = re.search(r"Party:\s*(.+?)(?=\s+Total Cases:|\n)", entry)[1].strip().casefold()
    if code not in parties:
        continue
    party = parties[code]
    counts[code] += 1
    party["cases"] += int(re.search(r"Total Cases:\s*(\d+)", entry)[1])
    matches = list(statute.finditer(entry))
    if matches:
        pages = sorted({110 + text[:winner.end() + match.end()].count("\fPAGE ") for match in matches})
        party["corruption"].append(dict(name=winner[2].split(" State:")[0].strip(),
                                        cases=len(matches), pages=pages))

for code, party in parties.items():
    assert counts[code] == party["withCases"], (code, counts[code])
    assert sum(record["cases"] for record in party["corruption"]) <= party["cases"]

output = Path(__file__).resolve().parents[1] / "dist" / "parties.json"
output.write_text(json.dumps(list(parties.values()), ensure_ascii=False, indent=2) + "\n")
