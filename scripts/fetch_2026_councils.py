#!/usr/bin/env python3
"""
抓 2026 縣市議員各選舉區候選人（姓名、政黨、得票、當選）→ data/2026-council-cands.json
來源：中選會 115年選舉計票資訊查詢網站 vote.cec.gov.tw/2026-local
  區域 T1、平地原住民 T2、山地原住民 T3；網址 = 縣市代碼 + 選區(2) + 000 + 0000000

用法：python3 scripts/fetch_2026_councils.py [--offline]
"""
import json, re, sys, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import ROOT  # noqa: E402
from fetch_2026_cec import BASE, NAMES, num, parse  # noqa: E402
from build_towns import get  # noqa: E402

TREE = "https://vote.cec.gov.tw/2026-local/assets/def/tree-compiled.2026-local.min.json"
RAW = ROOT / "data" / "2026-cec-council-raw.json"
OUT = ROOT / "data" / "2026-council-cands.json"


def districts():
    req = urllib.request.Request(TREE, headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        t = json.load(r)
    out = {}
    for k, v in t.items():
        if not isinstance(v, dict) or "C" not in v.get("tags", []):
            continue
        code = v.get("serial", {}).get("c")
        if code not in NAMES:
            continue
        ov = [o for o in v.get("overrides", []) if o.get("conditions", {}).get("ancestors") == ["qbd0"]]
        if not ov:
            continue
        lst = []
        for nid in ov[0]["mutations"]["next"]:
            node = t[nid]
            prefix = "T1" if node[0] == 3 else {"rbd0": "T2", "sbd0": "T3"}.get(node[3], "T1")
            lst.append((prefix, node[2]))
        out[code] = lst
    return out


def main():
    if "--offline" in sys.argv:
        raw = json.loads(RAW.read_text(encoding="utf-8"))
    else:
        raw = {}
        for code, lst in districts().items():
            raw[code] = {f"{p}-{a}": get(p, f"{code}{a}0000000000") for p, a in lst}
            print(f"  {NAMES[code]} {len(lst)} 選區", flush=True)
        RAW.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    cands = []
    for code, pages in raw.items():
        for key, html in pages.items():
            if not html:
                print(f"  [?] {NAMES[code]} {key} 404", file=sys.stderr); continue
            rows, text = parse(html)
            m = re.search(r"已送投票所數/總投票所數:\s*([\d,]+)/([\d,]+)", text)
            if m and m.group(1) != m.group(2):
                print(f"  ⚠ {NAMES[code]} {key} 開票 {m.group(1)}/{m.group(2)}", file=sys.stderr)
            for r in rows:
                if len(r) >= 7 and r[1].isdigit() and num(r[4]) is not None:
                    cands.append({"county": NAMES[code], "district": key, "name": r[2], "partyName": r[6],
                                  "votes": num(r[4]), "elected": "◎" in r[0] or "●" in r[0]})
    OUT.write_text(json.dumps(cands, ensure_ascii=False), encoding="utf-8")
    print(f"2026 議員候選人 {len(cands)} 人，當選 {sum(c['elected'] for c in cands)} 人 → {OUT}")


if __name__ == "__main__":
    main()
