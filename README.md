# DSA Problem Set by Company

Interactive LeetCode Company Explorer tailored for Senior SDE interview preparation.

Live site: https://iamranjith7.github.io/DSA-Problem-Set-by-Company/

## Features
- **64 Active Companies:** Pruned mass-hiring IT consulting firms (`TCS`, `Infosys`, `Accenture`, `Agoda`), merged `ByteDance` into `TikTok / ByteDance`, mapped `Block (Square)`, added Tier 1/2 tech companies (`Lyft`, `Coinbase`, `Rubrik`, `Dropbox`, `Instacart`, `Robinhood`, `Datadog`, `Cloudflare`, `Confluent`, `Anthropic`, `xAI`, `Scale AI`, `Plaid`, `Jump Trading`, `Discord`, `Reddit`, `AMD`, `Zoox`), and listed 0-LC-tag companies (`CoreWeave`, `Ramp`, `HRT`, `Figma`, `Broadcom`) in the **Practical / Non-LC Loops** drawer.
- **Hybrid Encounters + Frequency:** Displays absolute encounter counts (`timesEncountered`) on `3 Months`, `6 Months`, and `All-Time` (with relative `%` frequency in hover tooltips), and falls back to `%` on `30 Days`.
- **Timelines + `< 5` Banner:** `30 Days | 3 Months | 6 Months | All-Time` with an inline one-click `Switch to All-Time` banner when a selected company has fewer than 5 problems in a shorter window.
- **DSA vs. NON-DSA Split:** Keeps `Algorithms` and `Concurrency` in the default **DSA** view and isolates `Database`, `JavaScript`, `Shell`, and `pandas` into the **NON-DSA** tab.
- **Senior SDE Presets & Focus Mode:** Quick presets (`Core Big Tech`, `Systems`, `Graph & Spatial`, `High-ROI Small`, `Finance & OA`), `Practical` loop indicators, and a **Senior Focus** toggle (`Medium`/`Hard` only + `3m` normalized frequency ≥ `40%`).
- **Light & Dark Mode + Local Progress:** Theme preference and solved checkboxes persist in `localStorage`.

## Refreshing the Dataset
1. Export raw company timelines and `question` details (`companyTagStatsV2`, `categoryTitle`, `stats`) from your logged-in LeetCode Premium session into `leetcode_upgrade_raw.json`.
2. Rebuild `data/companies.json`:
   ```bash
   python scripts/build_dataset.py --input path/to/leetcode_upgrade_raw.json
   ```
3. Commit and push `data/companies.json` to `main`.
