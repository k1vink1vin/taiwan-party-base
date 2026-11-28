#!/usr/bin/env python3
"""
鄉鎮市長（含 2014 起直轄市山地原住民區長）歷屆結果 → data/towns.json

  1998–2022：中選會選舉資料庫（votedata.zip）
  2026      ：中選會 115年選舉計票資訊查詢網站（vote.cec.gov.tw/2026-local），原始頁面存 data/2026-cec-towns-raw.json

用法：python3 scripts/build_towns.py [解壓後的 votedata 目錄] [--offline]
"""
import json, re, sys, urllib.error, urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, MERGE, ROOT, ensure_data, norm_name, party_code, read_csv  # noqa: E402
from fetch_2026_cec import BASE, NAMES, num, parse  # noqa: E402

L14 = "2014-103年地方公職人員選舉"
L18 = "2018-107年地方公職人員選舉"
L22 = "2022-111年地方公職人員選舉"
ELECTIONS = [
    ("D1998", 1998, "1998", ["1998鄉鎮市長"]),
    ("D2002", 2002, "2002", ["2002鄉鎮市長選舉"]),
    ("D2005", 2005, "2005", ["2005鄉鎮市長"]),
    ("D2009", 2009, "2009", ["20091205-縣市長縣市議員及鄉鎮長/鄉鎮市長"]),
    ("D2014", 2014, "2014", [f"{L14}/縣市鄉鎮市長", f"{L14}/直轄市區長"]),
    ("D2018", 2018, "2018", [f"{L18}/縣市鄉鎮市長", f"{L18}/直轄市區長"]),
    ("D2022", 2022, "2022", [f"{L22}/D1", f"{L22}/D2"]),
]
RAW26 = ROOT / "data" / "2026-cec-towns-raw.json"


def first(folder, stem):
    return next(p for p in sorted(folder.iterdir()) if p.name.startswith(stem) and p.suffix == ".csv")


def town_row(r):
    return len(r) >= 6 and r[3] != "000" and r[4] == "0000" and r[5] in ("0", "0000")


def parse_folder(folder):
    county, town = {}, {}
    for r in read_csv(first(folder, "elbase")):
        if len(r) < 6 or r[4] != "0000" or r[0] == "00":
            continue
        if r[3] == "000":
            county.setdefault((r[0], r[1]), norm_name(r[5]))
        else:
            town.setdefault((r[0], r[1], r[3]), norm_name(r[5]))
    parties = {r[0]: r[1].strip() for r in read_csv(first(folder, "elpaty")) if len(r) >= 2}
    cands = {}
    for r in read_csv(first(folder, "elcand")):
        if len(r) >= 15:
            cands.setdefault((r[0], r[1], r[3], r[5]), (r[6], parties.get(r[7], r[7]), r[14] in ("*", "!")))
    prof = {}
    for r in read_csv(first(folder, "elprof")):
        if len(r) >= 10 and town_row(r):
            prof.setdefault((r[0], r[1], r[3]), (int(r[6]), int(r[7]), int(r[8]), int(r[9])))
    votes = defaultdict(dict)
    for r in read_csv(first(folder, "elctks")):
        if len(r) >= 8 and town_row(r):
            votes[(r[0], r[1], r[3])].setdefault(r[6], int(r[7]))
    out = []
    for k, (valid, invalid, voters, electors) in prof.items():
        cty = county.get(k[:2]); tw = town.get(k)
        if not cty or not tw:
            continue
        cty = MERGE.get(cty, cty)
        cl = []
        for no, v in votes.get(k, {}).items():
            c = cands.get((*k, no))
            if c:
                cl.append({"name": c[0], "partyName": c[1], "party": party_code(c[1]), "votes": v, "elected": c[2]})
        if not cl:
            continue
        cl.sort(key=lambda x: -x["votes"])
        out.append({"county": cty, "town": tw, "electors": electors, "voters": voters,
                    "valid": valid, "invalid": invalid, "cands": cl})
    return out


def get(prefix, code):
    url = f"{BASE}/{prefix}/{code}.html"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def fetch_2026(offline):
    if offline:
        return json.loads(RAW26.read_text(encoding="utf-8"))
    atlas = json.loads((ROOT / "data" / "towns-10t.json").read_text(encoding="utf-8"))
    code_of = {(norm_name(g["properties"]["COUNTYNAME"]), norm_name(g["properties"]["TOWNNAME"])): g["properties"]["TOWNCODE"]
               for g in atlas["objects"]["towns"]["geometries"]}
    raw = {}
    for cc, cname in NAMES.items():
        sd = get("SD", f"{cc}000000000000")
        if not sd:
            continue
        raw[cc] = {"SD": sd, "towns": {}}
        rows, _ = parse(sd)
        for r in rows:
            if len(r) >= 6 and num(r[1]) is not None and r[0] != "總計":
                tw = norm_name(r[0]); tc = code_of.get((cname, tw))
                if not tc:
                    print(f"  [?] 找不到鄉鎮代碼 {cname}{tw}", file=sys.stderr); continue
                raw[cc]["towns"][tw] = get("TD", f"{cc}00{tc[5:8]}0000000")
        print(f"  {cname} {len(raw[cc]['towns'])} 鄉鎮", flush=True)
    RAW26.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    return raw


def parse_2026(raw):
    out, stamp = [], None
    for cc, pg in raw.items():
        cname = NAMES[cc]
        rows, _ = parse(pg["SD"])
        summ = {norm_name(r[0]): [num(x) for x in r[1:5]] for r in rows if len(r) >= 6 and num(r[1]) is not None}
        for tw, html in pg["towns"].items():
            rows, text = parse(html)
            m = re.search(r"已送投票所數/總投票所數:\s*([\d,]+)/([\d,]+)", text)
            if m and m.group(1) != m.group(2):
                print(f"  ⚠ {cname}{tw} 開票 {m.group(1)}/{m.group(2)}", file=sys.stderr)
            s = re.search(r"資料時間:\s*([\d/]+ [\d:]+)", text); stamp = s.group(1) if s else stamp
            cl = [{"name": r[2], "partyName": r[6], "party": party_code(r[6]), "votes": num(r[4]), "elected": "◎" in r[0]}
                  for r in rows if len(r) >= 7 and r[1].isdigit() and num(r[4]) is not None]
            cl.sort(key=lambda x: -x["votes"])
            electors, voters, valid, invalid = summ[tw]
            out.append({"county": cname, "town": tw, "electors": electors, "voters": voters,
                        "valid": valid, "invalid": invalid, "cands": cl})
    return out, stamp


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    offline = "--offline" in sys.argv
    sys.argv = [sys.argv[0]] + args
    root = ensure_data()
    vd = root / "voteData"
    result = {"source": "中央選舉委員會 選舉資料庫；2026 取自中選會 115年選舉計票資訊查詢網站", "elections": []}
    for eid, year, label, folders in ELECTIONS:
        towns = [t for f in folders for t in parse_folder(vd / f)]
        result["elections"].append({"id": eid, "year": year, "label": label, "towns": towns})
        won = sum(1 for t in towns if any(c["elected"] for c in t["cands"]))
        print(f"{label}: {len(towns)} 鄉鎮（{won} 有當選人）")
    if offline and not RAW26.exists():
        print("（無 2026 原始資料，略過）")
    else:
        towns, stamp = parse_2026(fetch_2026(offline))
        result["elections"].append({"id": "D2026", "year": 2026, "label": "2026", "towns": towns,
                                    "source": f"中選會 115年選舉計票資訊查詢網站（資料時間 {stamp}）"})
        print(f"2026: {len(towns)} 鄉鎮（資料時間 {stamp}）")
    for e in result["elections"]:
        bad = [t["county"] + t["town"] for t in e["towns"] if t["county"] not in COUNTIES]
        if bad:
            print("  [?] 未知縣市", e["label"], bad[:5], file=sys.stderr)
    out = ROOT / "data" / "towns.json"
    out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
