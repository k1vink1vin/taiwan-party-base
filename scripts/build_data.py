#!/usr/bin/env python3
"""
從中選會「選舉資料庫」(https://data.cec.gov.tw/選舉資料庫/votedata.zip)
抽出歷屆總統與縣市長（含直轄市長）選舉的縣市層級得票，輸出 data/elections.json。

用法：
    python3 scripts/build_data.py [解壓後的 votedata 目錄]
若未指定目錄，會自動下載 zip 到 .cache/ 並解壓。
"""
import csv, io, json, os, sys, urllib.request, zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
ZIP_URL = "https://data.cec.gov.tw/%E9%81%B8%E8%88%89%E8%B3%87%E6%96%99%E5%BA%AB/votedata.zip"

# 現行 22 縣市，依地理順序
COUNTIES = [
    "臺北市", "新北市", "基隆市", "桃園市", "新竹市", "新竹縣", "苗栗縣",
    "臺中市", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "臺南市",
    "高雄市", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣",
]
# 舊縣市 → 現行縣市（2010 / 2014 升格合併）
MERGE = {"臺北縣": "新北市", "桃園縣": "桃園市", "臺中縣": "臺中市",
         "臺南縣": "臺南市", "高雄縣": "高雄市"}

# 選舉清單：(id, 年, 類型, 名稱, [相對 voteData 的資料夾...])
ELECTIONS = [
    ("P1996", 1996, "president", "1996 第9任總統", ["9任總統"]),
    ("P2000", 2000, "president", "2000 第10任總統", ["2000年10任總統"]),
    ("P2004", 2004, "president", "2004 第11任總統", ["2004   11任總統"]),
    ("P2008", 2008, "president", "2008 第12任總統", ["20080322-總統"]),
    ("P2012", 2012, "president", "2012 第13任總統", ["20120114-總統及立委/總統"]),
    ("P2016", 2016, "president", "2016 第14任總統", ["2016總統立委/總統"]),
    ("P2020", 2020, "president", "2020 第15任總統", ["2020總統立委/總統"]),
    ("P2024", 2024, "president", "2024 第16任總統", ["2024總統立委/總統"]),
    ("T2008", 2008, "party", "2008 立委不分區", ["2008立委/不分區政黨"]),
    ("T2012", 2012, "party", "2012 立委不分區", ["20120114-總統及立委/不分區政黨"]),
    ("T2016", 2016, "party", "2016 立委不分區", ["2016總統立委/不分區政黨"]),
    ("T2020", 2020, "party", "2020 立委不分區", ["2020總統立委/不分區政黨"]),
    ("T2024", 2024, "party", "2024 立委不分區", ["2024總統立委/不分區政黨"]),
    ("L1997", 1997, "local", "1997/98 縣市長", ["1997縣市長", "1998直轄市長"]),
    ("L2001", 2001, "local", "2001/02 縣市長", ["2001縣市長", "2002直轄市長"]),
    ("L2005", 2005, "local", "2005/06 縣市長", ["2005縣市長", "2006直轄市長"]),
    ("L2009", 2009, "local", "2009/10 縣市長", ["20091205-縣市長縣市議員及鄉鎮長/縣市長",
                                               "20101127-五都市長議員及里長/市長"]),
    ("L2014", 2014, "local", "2014 九合一", ["2014-103年地方公職人員選舉/直轄市市長",
                                            "2014-103年地方公職人員選舉/縣市市長"]),
    ("L2018", 2018, "local", "2018 九合一", ["2018-107年地方公職人員選舉/直轄市市長",
                                            "2018-107年地方公職人員選舉/縣市市長"]),
    ("L2022", 2022, "local", "2022 九合一", ["2022-111年地方公職人員選舉/C1/prv",
                                            "2022-111年地方公職人員選舉/C1/city"]),
]

PARTY_MAP = {
    "中國國民黨": "KMT", "民主進步黨": "DPP", "台灣民眾黨": "TPP", "臺灣民眾黨": "TPP",
    "親民黨": "PFP", "新黨": "NP", "時代力量": "NPP", "無黨團結聯盟": "NPSU",
    "台灣團結聯盟": "TSU", "臺灣團結聯盟": "TSU", "台灣基進": "TSP", "臺灣基進": "TSP",
}
IND_NAMES = {"無", "連署", "無黨籍", "無黨籍及未經政黨推薦", "無黨籍及未經政黨推薦者", ""}


def norm_name(s):
    return s.replace("台", "臺").strip()


def read_csv(path):
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "big5", "cp950"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    rows = []
    for r in csv.reader(io.StringIO(text)):
        rows.append([c.strip().lstrip("'").strip() for c in r])
    return rows


def find(folder, stem):
    for p in sorted(folder.iterdir()):
        if p.name.startswith(stem) and p.suffix == ".csv":
            return p
    raise FileNotFoundError(f"{folder}/{stem}*.csv")


def party_code(name):
    if name in PARTY_MAP:
        return PARTY_MAP[name]
    if name in IND_NAMES or "無黨籍" in name:
        return "IND"
    return "OTH"


def is_county_row(r):
    # prv, city, area, dept, li, tbox
    return r[3] == "000" and r[4] == "0000" and r[5] in ("0", "0000") and r[0] != "00"


def parse_folder(folder):
    """回傳 {原始縣市名: {electors, voters, valid, cands:[...]}}"""
    base = {}
    for r in read_csv(find(folder, "elbase")):
        if len(r) >= 6 and r[3] == "000" and r[4] == "0000":
            base[(r[0], r[1])] = norm_name(r[5])
    parties = {}
    for r in read_csv(find(folder, "elpaty")):
        if len(r) >= 2:
            parties[r[0]] = r[1].strip()
    seats = None
    if any(p.name.startswith("elretks") for p in folder.iterdir()):
        seats = {r[0]: int(r[4]) for r in read_csv(find(folder, "elretks")) if len(r) >= 5}
    cands = {}
    for r in read_csv(find(folder, "elcand")):
        if len(r) < 9:
            continue
        vice = len(r) > 15 and r[15] == "Y"
        if vice:
            continue
        key = (r[0], r[1], r[5])
        cands.setdefault(key, {"name": r[6], "partyName": parties.get(r[7], r[7]),
                               "elected": (seats.get(r[7], 0) > 0) if seats is not None
                                           else (len(r) > 14 and r[14] == "*")})
    prof = {}
    for r in read_csv(find(folder, "elprof")):
        if len(r) >= 10 and is_county_row(r):
            k = (r[0], r[1])
            if k in prof:  # 同縣市多個選區列（理論上不會），以第一筆為準
                continue
            prof[k] = {"valid": int(r[6]), "invalid": int(r[7]),
                       "voters": int(r[8]), "electors": int(r[9])}
    votes = defaultdict(dict)
    for r in read_csv(find(folder, "elctks")):
        if len(r) >= 8 and is_county_row(r):
            votes[(r[0], r[1])].setdefault(r[6], int(r[7]))

    out = {}
    for k, p in prof.items():
        name = base.get(k)
        if not name or name.endswith("省") or name == "全國":
            continue
        cl = []
        for num, v in votes.get(k, {}).items():
            c = cands.get((k[0], k[1], num)) or cands.get(("00", "000", num))
            if not c:
                raise ValueError(f"{folder}: 找不到候選人 {k} #{num}")
            cl.append({"no": int(num), "name": c["name"], "partyName": c["partyName"],
                       "party": party_code(c["partyName"]), "votes": v,
                       "elected": c["elected"]})
        cl.sort(key=lambda c: -c["votes"])
        out[name] = {**p, "cands": cl}
    return out


def parse_chiayi_rerun(folder):
    """2022 嘉義市長因候選人死亡延至 12/18 重行選舉，格式不同。"""
    cand_rows = read_csv(folder / "cand.csv")[1:]
    prof_rows = read_csv(folder / "prof.csv")
    header = prof_rows[0]
    n = len(cand_rows)
    sums = [0] * len(header)
    for r in prof_rows[1:]:
        if not r or not r[2].isdigit():
            continue
        for i in range(3, len(r)):
            v = r[i].replace("%", "").replace(",", "")
            if v.replace(".", "").isdigit() and "." not in v:
                sums[i] += int(v)
    col = {h: i for i, h in enumerate(header)}
    def c(prefix):
        return next(i for h, i in col.items() if h.startswith(prefix))
    cl = []
    for i, r in enumerate(cand_rows):
        pname = r[2]
        cl.append({"no": int(r[0]), "name": r[1], "partyName": pname,
                   "party": party_code(pname), "votes": sums[3 + i], "elected": False})
    cl.sort(key=lambda x: -x["votes"])
    cl[0]["elected"] = True
    return {"valid": sums[c("有效票數")], "invalid": sums[c("無效票數")],
            "voters": sums[c("投票數")], "electors": sums[c("選舉人數")], "cands": cl}


def merge_into(target, src, orig_name):
    target["electors"] += src["electors"]
    target["voters"] += src["voters"]
    target["valid"] += src["valid"]
    target["invalid"] += src["invalid"]
    target["parts"].append(orig_name)
    for c in src["cands"]:
        target["cands"].append({**c, "district": orig_name})


def ensure_data():
    if len(sys.argv) > 1:
        return Path(sys.argv[1])
    CACHE.mkdir(exist_ok=True)
    zpath = CACHE / "votedata.zip"
    if not zpath.exists():
        print("下載中選會選舉資料庫 (~110MB)…")
        urllib.request.urlretrieve(ZIP_URL, zpath)
    out = CACHE / "x"
    if not out.exists():
        z = zipfile.ZipFile(zpath)
        for info in z.infolist():
            if not info.flag_bits & 0x800:
                try:
                    info.filename = info.filename.encode("cp437").decode("big5")
                except UnicodeError:
                    pass
            z.extract(info, out)
    return out / "votedata" / "votedata"


def main():
    root = ensure_data()
    vd = root / "voteData"
    result = {"source": "中央選舉委員會 選舉資料庫 data.cec.gov.tw",
              "counties": COUNTIES, "elections": []}
    for eid, year, typ, label, folders in ELECTIONS:
        per = {}
        for f in folders:
            for name, d in parse_folder(vd / f).items():
                if eid == "L2022" and name == "嘉義市":
                    continue
                per[name] = d
        if eid == "L2022":
            per["嘉義市"] = parse_chiayi_rerun(root / "2022年_嘉義市長重行選舉")
        counties = {}
        for name, d in per.items():
            cur = MERGE.get(name, name)
            if cur not in COUNTIES:
                print(f"  [略過] {label} {name}", file=sys.stderr)
                continue
            t = counties.setdefault(cur, {"electors": 0, "voters": 0, "valid": 0,
                                          "invalid": 0, "parts": [], "cands": []})
            merge_into(t, d, name)
        for t in counties.values():
            if len(t["parts"]) == 1:
                for c in t["cands"]:
                    c.pop("district", None)
            t["cands"].sort(key=lambda c: -c["votes"])
        missing = [c for c in COUNTIES if c not in counties]
        print(f"{label}: {len(counties)} 縣市" + (f"（缺 {','.join(missing)}）" if missing else ""))
        result["elections"].append({"id": eid, "year": year, "type": typ,
                                    "label": label, "counties": counties})
    out = ROOT / "data" / "elections.json"
    out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {out} ({out.stat().st_size // 1024} KB)")
    # 2026 尚未收入選舉資料庫：沿用中選會計票網站抓下的結果（data/2026-cec-raw.json）
    if (ROOT / "data" / "2026-cec-raw.json").exists() and not any(e["year"] == 2026 for e in result["elections"]):
        import subprocess
        subprocess.run([sys.executable, str(ROOT / "scripts" / "fetch_2026_cec.py"), "--offline"], check=True)


if __name__ == "__main__":
    main()
