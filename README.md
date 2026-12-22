# Jagruk Voter

A static explorer for the 2024 Lok Sabha general election. Serve `dist/` with any static web server. The app requires neither a database nor API keys.

## Sources

- **Election results:** ECI Detailed Results report 33 via the [CSV mirror](https://github.com/dhanushgdata210/LokSabha-Election-2024-Analysis/blob/main/33_Constituency_Wise_Detailed_Result%20%281%29.csv), plus ECI [report 2A for uncontested Surat](https://www.eci.gov.in/eci-backend/public/all_files/GE-2024-statistical-report/2A-Constituency-Data-Summery-Report-For-pc-Surat.pdf).
- **Affidavits:** [ADR / MyNeta 2024 comparison pages](https://myneta.info/LokSabha2024/). The displayed counts are filings from 2024. Current status requires an individual court-record check.
- **MP work:** [PRS MP Track](https://prsindia.org/mptrack), [Digital Sansad](https://sansad.in/ls/members) and [MPLADS](https://mplads.gov.in/).

`scripts/results.py path/to/report.csv` rebuilds the election data. `scripts/disclosures.py` and `scripts/work.py` use Python with Beautiful Soup and curl to import public links and disclosure figures. The importers match normalized names within the same state and constituency and leave unresolved entries blank. The deployed files are in `dist/`.

The party comparison uses ADR’s 2024 winners report, page 22 for the party counts and pages 110–473 for case entries. The corruption figures count explicit references to the Prevention of Corruption Act in the offence details. Each cited entry links back to the report. To rebuild the comparison, run `scripts/parties.py path/to/report.txt` with PDFKit text using form feeds and PAGE markers.
