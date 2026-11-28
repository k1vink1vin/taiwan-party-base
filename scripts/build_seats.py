#!/usr/bin/env python3
"""
從中選會選舉資料庫計算各政黨席次：立法院（各屆）與各縣市議會（各屆），輸出 data/seats.json。
當選註記 "*"（當選）與 "!"（婦女保障當選）都算一席。

用法：python3 scripts/build_seats.py [解壓後的 votedata 目錄]
"""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import (COUNTIES, MERGE, ROOT, ensure_data, norm_name, party_code,  # noqa: E402
                        read_csv)

LEGISLATURE = [
    ("Y1995", 1995, "第3屆（1995）", "3屆立委", ["區域", "山原", "平原"], None),
    ("Y1998", 1998, "第4屆（1998）", "4屆立委", ["區域", "山原", "平原"], None),
    ("Y2001", 2001, "第5屆（2001）", "5屆立委", ["區域", "山原", "平原"], None),
    ("Y2004", 2004, "第6屆（2004）", "2004第6屆立法委員", ["區域", "山原", "平原"], None),
    ("Y2008", 2008, "第7屆（2008）", "2008立委", ["區域", "山原", "平原"], "不分區政黨"),
    ("Y2012", 2012, "第8屆（2012）", "20120114-總統及立委", ["區域立委", "山地立委", "平地立委"], "不分區政黨"),
    ("Y2016", 2016, "第9屆（2016）", "2016總統立委", ["區域立委", "山地立委", "平地立委"], "不分區政黨"),
    ("Y2020", 2020, "第10屆（2020）", "2020總統立委", ["區域立委", "山地立委", "平地立委"], "不分區政黨"),
    ("Y2024", 2024, "第11屆（2024）", "2024總統立委", ["區域立委", "山地立委", "平地立委"], "不分區政黨"),
]

L14 = "2014-103年地方公職人員選舉"
L18 = "2018-107年地方公職人員選舉"
L22 = "2022-111年地方公職人員選舉"
_COUNCIL_SUB = ["直轄市區域議員", "直轄市山原議員", "直轄市平原議員", "縣市區域議員", "縣市山原議員", "縣市平原議員"]
COUNCILS = [
    ("C1998", 1998, "1998", ["1998直轄市議員/區域", "1998直轄市議員/原住民",
                             "1998縣市議員/區域", "1998縣市議員/山原", "1998縣市議員/平原"]),
    ("C2002", 2002, "2002", ["2002直轄市議員(區域)", "2002直轄市議員(原住民)",
                             "2002縣市議員/區域", "2002縣市議員/山原", "2002縣市議員/平原"]),
    ("C2005", 2005, "2005/06", ["2005縣市議員/區域", "2005縣市議員/山原", "2005縣市議員/平原",
                                "2006直轄市議員(區域)", "2006直轄市議員(原住民)"]),
    ("C2009", 2009, "2009/10", [f"{a}/{b}" for a in ("20091205-縣市長縣市議員及鄉鎮長", "20101127-五都市長議員及里長")
                                for b in ("區域議員", "山地議員", "平地議員")]),
    ("C2014", 2014, "2014", [f"{L14}/{b}" for b in _COUNCIL_SUB]),
    ("C2018", 2018, "2018", [f"{L18}/{b}" for b in _COUNCIL_SUB]),
    ("C2022", 2022, "2022", [f"{L22}/{t}/{s}" for t in ("T1", "T2", "T3") for s in ("prv", "city")]),
]

ELECTED = {"*", "!"}


def leaf_dirs(folder):
    """含 elcand*.csv 的資料夾（有些選舉多一層子目錄）。"""
    if any(p.name.startswith("elcand") for p in folder.iterdir()):
        return [folder]
    return [d for sub in sorted(folder.iterdir()) if sub.is_dir() and sub.name != "old" for d in leaf_dirs(sub)]


def first(folder, stem):
    return next(p for p in sorted(folder.iterdir()) if p.name.startswith(stem) and p.suffix == ".csv")


def county_names(folder):
    """(省市, 縣市) → 縣市名，優先取選區欄為 00 的縣市彙總列。"""
    best = {}
    for r in read_csv(first(folder, "elbase")):
        if len(r) >= 6 and r[3] == "000" and r[4] == "0000" and r[0] != "00":
            k = (r[0], r[1])
            if r[2] == "00" or k not in best:
                best[k] = norm_name(r[5])
    return best


def party_names(folder):
    return {r[0]: r[1].strip() for r in read_csv(first(folder, "elpaty")) if len(r) >= 2}


def winners(folder):
    """回傳 [(縣市名 或 None, 政黨名)]"""
    names, parties = county_names(folder), party_names(folder)
    out = []
    for r in read_csv(first(folder, "elcand")):
        if len(r) < 15 or r[14] not in ELECTED:
            continue
        if len(r) > 15 and r[15] == "Y":
            continue
        cty = None if r[0] == "00" else names.get((r[0], r[1]))
        if cty is not None:
            cty = MERGE.get(cty, cty)
            if cty not in COUNTIES:
                print(f"  [?] {folder} 未知縣市 {r[0]},{r[1]} → {cty}", file=sys.stderr)
        out.append((cty, parties.get(r[7], r[7])))
    return out


def party_list_winners(folder):
    parties = party_names(folder)
    return [parties.get(r[0], r[0]) for r in read_csv(first(folder, "elrepm"))
            if len(r) >= 10 and r[9] in ELECTED]


def tally(names):
    c = Counter(names)
    return sorted(([party_code(n), n, k] for n, k in c.items()), key=lambda x: -x[2])


def main():
    root = ensure_data()
    vd = root / "voteData"
    result = {"source": "中央選舉委員會 選舉資料庫 data.cec.gov.tw", "legislature": [], "councils": []}

    for sid, year, label, base, subs, plist in LEGISLATURE:
        by_county, national = defaultdict(list), []
        district, indigenous = 0, 0
        for sub in subs:
            for d in leaf_dirs(vd / base / sub):
                for cty, p in winners(d):
                    national.append(p)
                    if cty:
                        by_county[cty].append(p); district += 1
                    else:
                        indigenous += 1
        pl = party_list_winners(vd / base / plist) if plist else []
        national += pl
        item = {"id": sid, "year": year, "label": label, "total": len(national),
                "parts": {"區域": district, "原住民": indigenous, "不分區": len(pl)},
                "national": tally(national),
                "byCounty": {c: tally(v) for c, v in by_county.items()}}
        if not plist:
            item["note"] = "資料庫未收錄全國不分區及僑居國外國民席次，僅含區域與原住民"
        result["legislature"].append(item)
        print(f"{label}: 共 {len(national)} 席（區域 {district}、原住民 {indigenous}、不分區 {len(pl)}）",
              " ".join(f"{n}{k}" for _, n, k in item["national"][:5]))

    for sid, year, label, folders in COUNCILS:
        by_county = defaultdict(list)
        for f in folders:
            for d in leaf_dirs(vd / f):
                for cty, p in winners(d):
                    if cty:
                        by_county[cty].append(p)
        total = sum(len(v) for v in by_county.values())
        item = {"id": sid, "year": year, "label": label, "total": total,
                "national": tally([p for v in by_county.values() for p in v]),
                "byCounty": {c: tally(v) for c, v in by_county.items()}}
        result["councils"].append(item)
        miss = [c for c in COUNTIES if c not in by_county]
        print(f"議會 {label}: {len(by_county)} 縣市 {total} 席" + (f"（缺 {','.join(miss)}）" if miss else ""),
              " ".join(f"{n}{k}" for _, n, k in item["national"][:5]))

    out = ROOT / "data" / "seats.json"
    out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {out} ({out.stat().st_size // 1024} KB)")
    if (ROOT / "data" / "2026-cec-raw.json").exists() and not any(c["year"] == 2026 for c in result["councils"]):
        import subprocess
        subprocess.run([sys.executable, str(ROOT / "scripts" / "fetch_2026_cec.py"), "--offline"], check=True)


if __name__ == "__main__":
    main()
