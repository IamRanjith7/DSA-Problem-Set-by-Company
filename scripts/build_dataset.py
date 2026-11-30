"""Build data/companies.json from raw LeetCode GraphQL export JSON.

Usage:
    python scripts/build_dataset.py --input path/to/leetcode_upgrade_raw.json
"""

import argparse
import json
import os
import time

REMOVE_COMPANIES = {"tcs", "infosys", "accenture", "agoda"}
PRACTICAL_LOOP_SLUGS = {
    "stripe",
    "anthropic",
    "openai",
    "palantir",
    "atlassian",
    "doordash",
    "roblox",
    "jane-street",
    "citadel",
}
NO_LC_PRACTICAL_COMPANIES = [
    {"slug": "coreweave", "name": "CoreWeave", "note": "Practical infra/systems coding; 0 tagged LC problems"},
    {"slug": "ramp", "name": "Ramp", "note": "Practical/multi-part product coding; 0 tagged LC problems"},
    {"slug": "hudson-river-trading", "name": "Hudson River Trading (HRT)", "note": "Low-level C++/systems/quant loop; 0 tagged LC problems"},
    {"slug": "figma", "name": "Figma", "note": "Practical UI/stateful coding loop; 0 tagged LC problems"},
    {"slug": "broadcom", "name": "Broadcom", "note": "Embedded/systems & domain interview; 0 tagged LC problems"},
]
NAME_OVERRIDES = {
    "tiktok": "TikTok / ByteDance",
    "square": "Block (Square)",
}
DSA_CATEGORIES = {"Algorithms", "Concurrency"}
WINDOWS = ("30d", "3m", "6m", "all")


def parse_ac_rate(stats_json):
    if not stats_json:
        return None
    try:
        stats = json.loads(stats_json)
        ac = stats.get("acRate")
        if isinstance(ac, str) and ac.endswith("%"):
            return round(float(ac[:-1]), 1)
        if isinstance(ac, (int, float)):
            return round(float(ac), 1)
    except Exception:
        pass
    return None


BUCKET_LABELS = {
    "three_months": "0-3m",
    "six_months": "0-6m",
    "more_than_six_months": "6m+",
}


def parse_company_stats(problem_details):
    """Map (titleSlug, companySlug) -> per-bucket timesEncountered from companyTagStatsV2."""
    stats_lookup = {}
    for slug, details in problem_details.items():
        raw_stats = details.get("companyTagStatsV2")
        if not raw_stats:
            continue
        try:
            parsed = json.loads(raw_stats)
        except Exception:
            continue
        by_company = {}
        for bucket_key, entries in parsed.items():
            if not isinstance(entries, list):
                continue
            b_label = BUCKET_LABELS.get(bucket_key, bucket_key)
            for item in entries:
                cs = item.get("slug")
                te = item.get("timesEncountered")
                if cs and te is not None:
                    by_company.setdefault(cs, {})[b_label] = int(te)
        if by_company:
            stats_lookup[slug] = by_company
    return stats_lookup


def merge_company_entries(raw_companies):
    """Prune excluded companies and merge ByteDance into TikTok."""
    by_slug = {c["slug"]: c for c in raw_companies}
    bytedance = by_slug.get("bytedance")

    merged = []
    for c in raw_companies:
        slug = c["slug"]
        if slug in REMOVE_COMPANIES or slug == "bytedance":
            continue

        timelines = {}
        for w in WINDOWS:
            entries_by_prob = {}
            for e in c.get("timelines", {}).get(w, []):
                pslug = e["slug"]
                freq = round(float(e.get("frequency") or 0.0), 1)
                entries_by_prob[pslug] = {
                    "slug": pslug,
                    "frequency": freq,
                    "sourceSlugs": [slug],
                }
            if slug == "tiktok" and bytedance:
                for e in bytedance.get("timelines", {}).get(w, []):
                    pslug = e["slug"]
                    freq = round(float(e.get("frequency") or 0.0), 1)
                    if pslug in entries_by_prob:
                        entries_by_prob[pslug]["frequency"] = max(entries_by_prob[pslug]["frequency"], freq)
                        entries_by_prob[pslug]["sourceSlugs"].append("bytedance")
                    else:
                        entries_by_prob[pslug] = {
                            "slug": pslug,
                            "frequency": freq,
                            "sourceSlugs": ["bytedance"],
                        }
            timelines[w] = list(entries_by_prob.values())

        merged.append({
            "slug": slug,
            "name": NAME_OVERRIDES.get(slug, c["name"]),
            "timelines": timelines,
        })
    return merged


def build(raw_path, out_path):
    with open(raw_path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    problem_details = raw.get("problemDetails", {})
    stats_lookup = parse_company_stats(problem_details)
    merged_companies = merge_company_entries(raw.get("companies", []))

    problems = {}
    referenced_slugs = set()

    # First pass: collect referenced problem slugs from kept companies
    for c in merged_companies:
        for w in WINDOWS:
            for e in c["timelines"][w]:
                referenced_slugs.add(e["slug"])

    # Build normalized problem metadata for referenced problems
    for c in merged_companies:
        for w in WINDOWS:
            for e in c["timelines"][w]:
                pslug = e["slug"]
                if pslug in problems:
                    continue
                pd = problem_details.get(pslug, {})
                cat = pd.get("categoryTitle") or "Algorithms"
                bucket = "dsa" if cat in DSA_CATEGORIES else "non-dsa"
                diff_raw = pd.get("difficulty") or "Medium"
                problems[pslug] = {
                    "id": str(pd.get("questionFrontendId") or ""),
                    "title": pd.get("title") or pslug,
                    "slug": pslug,
                    "difficulty": diff_raw.capitalize(),
                    "paidOnly": bool(pd.get("isPaidOnly", False)),
                    "acRate": parse_ac_rate(pd.get("stats")),
                    "category": cat,
                    "bucket": bucket,
                    "topics": [t["name"] for t in (pd.get("topicTags") or []) if t.get("name")],
                }

    # Fill any missing id/title/difficulty from raw timeline entries if problemDetails lacked it
    for c in raw.get("companies", []):
        for w in WINDOWS:
            for e in c.get("timelines", {}).get(w, []):
                pslug = e["slug"]
                if pslug in problems and not problems[pslug]["id"]:
                    problems[pslug]["id"] = str(e.get("id") or "")
                    problems[pslug]["title"] = e.get("title") or pslug
                    problems[pslug]["difficulty"] = (e.get("difficulty") or "Medium").capitalize()
                    problems[pslug]["paidOnly"] = bool(e.get("paidOnly", False))
                    if not problems[pslug]["topics"] and e.get("topics"):
                        problems[pslug]["topics"] = e["topics"]

    # Second pass: enrich company entries with timesEncountered & f3m (for Senior Focus), omit 0-all companies
    companies_out = []
    for c in merged_companies:
        # Build lookup of 3m normalized frequency for Senior Focus (3m freq >= 40%)
        freq_3m_map = {e["slug"]: e["frequency"] for e in c["timelines"]["3m"]}

        enriched_timelines = {}
        counts_dsa = {}
        counts_non_dsa = {}

        for w in WINDOWS:
            items = []
            dsa_cnt = 0
            non_dsa_cnt = 0
            for e in c["timelines"][w]:
                pslug = e["slug"]
                p_meta = problems[pslug]
                te = None
                te_bucket = None
                if w != "30d" and pslug in stats_lookup:
                    allowed = (
                        ("0-3m",) if w == "3m"
                        else ("0-3m", "0-6m") if w == "6m"
                        else ("0-3m", "0-6m", "6m+")
                    )
                    total_te = 0
                    matched_buckets = []
                    for src in e["sourceSlugs"]:
                        b_map = stats_lookup[pslug].get(src) or {}
                        for b in allowed:
                            if b in b_map:
                                total_te += b_map[b]
                                if b not in matched_buckets:
                                    matched_buckets.append(b)
                    if matched_buckets:
                        te = total_te
                        if len(matched_buckets) == 1:
                            te_bucket = matched_buckets[0]
                        elif set(matched_buckets) == {"0-3m", "0-6m"}:
                            te_bucket = "0-6m"
                        else:
                            te_bucket = "all"

                entry = {
                    "slug": pslug,
                    "frequency": e["frequency"],
                }
                if te is not None:
                    entry["timesEncountered"] = te
                    if te_bucket:
                        entry["teBucket"] = te_bucket
                if pslug in freq_3m_map:
                    entry["f3m"] = freq_3m_map[pslug]

                items.append(entry)
                if p_meta["bucket"] == "dsa":
                    dsa_cnt += 1
                else:
                    non_dsa_cnt += 1

            # Sort primarily by frequency_desc, with timesEncountered as secondary tiebreaker
            items.sort(
                key=lambda x: (
                    -x["frequency"],
                    -(x.get("timesEncountered") if x.get("timesEncountered") is not None else -1),
                    int(problems[x["slug"]]["id"]) if problems[x["slug"]]["id"].isdigit() else 999999,
                )
            )
            enriched_timelines[w] = items
            counts_dsa[w] = dsa_cnt
            counts_non_dsa[w] = non_dsa_cnt

        # Omit companies with 0 LeetCode-tagged questions even in All-Time
        if len(enriched_timelines["all"]) == 0:
            continue

        companies_out.append({
            "slug": c["slug"],
            "name": c["name"],
            "practicalLoop": c["slug"] in PRACTICAL_LOOP_SLUGS,
            "counts": {
                "dsa": counts_dsa,
                "non-dsa": counts_non_dsa,
                "total": {w: len(enriched_timelines[w]) for w in WINDOWS},
            },
            "timelines": enriched_timelines,
        })

    dsa_unique = sum(1 for p in problems.values() if p["bucket"] == "dsa")
    non_dsa_unique = sum(1 for p in problems.values() if p["bucket"] == "non-dsa")

    dataset = {
        "meta": {
            "generatedAt": raw.get("generatedAt") or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "windows": list(WINDOWS),
            "sortedBy": "frequency_desc_then_timesEncountered",
            "companyCount": len(companies_out),
            "uniqueProblemCount": len(problems),
            "dsaUniqueCount": dsa_unique,
            "nonDsaUniqueCount": non_dsa_unique,
            "prunedCompanies": sorted(REMOVE_COMPANIES),
            "mergedCompanies": {"bytedance": "tiktok"},
            "noLcPracticalCompanies": NO_LC_PRACTICAL_COMPANIES,
        },
        "companies": companies_out,
        "problems": problems,
    }

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(dataset, f, separators=(",", ":"), ensure_ascii=False)

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Built {out_path} ({size_kb:.1f} KB)")
    print(f"Companies: {len(companies_out)}, DSA unique: {dsa_unique}, NON-DSA unique: {non_dsa_unique}, Total unique: {len(problems)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Path to leetcode_upgrade_raw.json")
    parser.add_argument(
        "--output",
        default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "companies.json"),
    )
    args = parser.parse_args()
    build(args.input, args.output)


if __name__ == "__main__":
    main()
