#!/usr/bin/env python3
"""
縣市長選舉「各鄉鎮市區」得票 → data/swing.json（給「搖擺鄉鎮」分頁畫 2014→2018→2022→2026 的變化）

  2014、2018、2022：中選會選舉資料庫（votedata.zip）的鄉鎮市區層級列
                    （2022 嘉義市為 12/18 重行選舉，另讀投開票所明細加總）
  2026            ：中選會 115年選舉計票資訊查詢網站 TC 頁（各鄉鎮市區），原始頁面存 data/2026-cec-mayor-towns-raw.json

只收 2014 起：2010 年縣市合併、縣轄市改區之後，鄉鎮市區範圍才與現行地圖一致。
候選人的無黨籍傾向（lean）沿用 data/elections.json（build_leaning.py 的結果）。

輸出格式（精簡）：
  {elections:[{id, year, label, counties:{縣市:{cands:[{name, party, lean?}], towns:{TOWNCODE:[選舉人, 投票數, 有效票, [各候選人得票…]]}}}}],
   towns:{TOWNCODE:[縣市, 鄉鎮]}}
用法：python3 scripts/build_swing.py [解壓後的 votedata 目錄] [--offline]
"""
import json, re, sys, time, urllib.error, urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, ROOT, ensure_data, find, norm_name, party_code, read_csv  # noqa: E402
from fetch_2026_cec import BASE, NAMES, num, parse  # noqa: E402

L = {"L2014": ["2014-103年地方公職人員選舉/直轄市市長", "2014-103年地方公職人員選舉/縣市市長"],
     "L2018": ["2018-107年地方公職人員選舉/直轄市市長", "2018-107年地方公職人員選舉/縣市市長"],
     "L2022": ["2022-111年地方公職人員選舉/C1/prv", "2022-111年地方公職人員選舉/C1/city"]}
RENAME = {"頭份鎮": "頭份市", "員林鎮": "員林市"}   # 2015 起升格為縣轄市
RAW26 = ROOT / "data" / "2026-cec-mayor-towns-raw.json"


def town_codes():
    atlas = json.loads((ROOT / "data" / "towns-10t.json").read_text(encoding="utf-8"))
    return {(norm_name(g["properties"]["COUNTYNAME"]), norm_name(g["properties"]["TOWNNAME"])): g["properties"]["TOWNCODE"]
            for g in atlas["objects"]["towns"]["geometries"]}


def parse_folder(folder):
    """回傳 {縣市: {cands:[(號次, 姓名, 政黨名)], towns:{鄉鎮: (選舉人, 投票, 有效, {號次: 票})}}}"""
    county, town = {}, {}
    for r in read_csv(find(folder, "elbase")):
        if len(r) < 6 or r[4] != "0000" or r[0] == "00":
            continue
        if r[3] == "000":
            county.setdefault((r[0], r[1]), norm_name(r[5]))
        else:
            town.setdefault((r[0], r[1], r[3]), norm_name(r[5]))
    parties = {r[0]: r[1].strip() for r in read_csv(find(folder, "elpaty")) if len(r) >= 2}
    cands = defaultdict(dict)
    for r in read_csv(find(folder, "elcand")):
        if len(r) >= 9 and not (len(r) > 15 and r[15] == "Y"):
            cands[(r[0], r[1])].setdefault(r[5], (r[6], parties.get(r[7], r[7])))
    is_town = lambda r: r[3] != "000" and r[4] == "0000" and r[5] in ("0", "0000")
    prof = {}
    for r in read_csv(find(folder, "elprof")):
        if len(r) >= 10 and is_town(r):
            prof.setdefault((r[0], r[1], r[3]), (int(r[9]), int(r[8]), int(r[6])))
    votes = defaultdict(dict)
    for r in read_csv(find(folder, "elctks")):
        if len(r) >= 8 and is_town(r):
            votes[(r[0], r[1], r[3])].setdefault(r[6], int(r[7]))
    out = {}
    for k, (el, vo, va) in prof.items():
        c, t = county.get(k[:2]), town.get(k)
        if not c or not t or not votes.get(k):
            continue
        d = out.setdefault(c, {"cands": [(n, *v) for n, v in sorted(cands[k[:2]].items(), key=lambda x: int(x[0]))], "towns": {}})
        d["towns"][t] = (el, vo, va, votes[k])
    return out


def parse_chiayi_rerun(folder):
    cand = read_csv(folder / "cand.csv")[1:]
    rows = read_csv(folder / "prof.csv")
    n = len(cand)
    towns = defaultdict(lambda: [0, 0, 0, [0] * n])
    for r in rows[1:]:
        if not r or not r[2].isdigit():
            continue
        t = towns[norm_name(r[0])]
        for i in range(n):
            t[3][i] += int(r[3 + i].replace(",", ""))
        t[2] += int(r[3 + n].replace(",", "")); t[1] += int(r[5 + n].replace(",", "")); t[0] += int(r[9 + n].replace(",", ""))
    return {"cands": [(r[0], r[1], r[2]) for r in cand],
            "towns": {k: (v[0], v[1], v[2], {cand[i][0]: v[3][i] for i in range(n)}) for k, v in towns.items()}}


def get(code):
    url = f"{BASE}/TC/{code}.html"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8")
        except urllib.error.URLError:
            time.sleep(2 + i * 3)
    raise RuntimeError(url)


def fetch_2026(offline, codes):
    if offline:
        return json.loads(RAW26.read_text(encoding="utf-8"))
    raw = {}
    for cc, cname in NAMES.items():
        raw[cc] = {}
        for (c, t), tc in codes.items():
            if c == cname:
                raw[cc][t] = get(f"{cc}00{tc[5:8]}0000000")
                time.sleep(0.15)
        print(f"  {cname} {len(raw[cc])} 鄉鎮", flush=True)
    RAW26.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    return raw


def parse_2026(raw):
    sc = json.loads((ROOT / "data" / "2026-cec-raw.json").read_text(encoding="utf-8"))
    out = {}
    for cc, pages in raw.items():
        cname = NAMES[cc]
        rows, _ = parse(sc[cc]["SC"])
        summ = {norm_name(r[0]): [num(x) for x in r[1:4]] for r in rows if len(r) >= 6 and num(r[1]) is not None}
        d = out.setdefault(cname, {"cands": None, "towns": {}})
        for t, html in pages.items():
            rows, text = parse(html)
            m = re.search(r"已送投票所數/總投票所數:\s*([\d,]+)/([\d,]+)", text)
            if m and m.group(1) != m.group(2):
                print(f"  ⚠ {cname}{t} 開票 {m.group(1)}/{m.group(2)}", file=sys.stderr)
            cl = [(r[1], r[2], r[6], num(r[4])) for r in rows if len(r) >= 7 and r[1].isdigit() and num(r[4]) is not None]
            if d["cands"] is None:
                d["cands"] = [(no, n, p) for no, n, p, _ in cl]
            el, vo, va = summ[t]
            d["towns"][t] = (el, vo, va, {no: v for no, _, _, v in cl})
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    offline = "--offline" in sys.argv
    sys.argv = [sys.argv[0]] + args
    codes = town_codes()
    leans = {}
    for e in json.loads((ROOT / "data" / "elections.json").read_text(encoding="utf-8"))["elections"]:
        if e["type"] == "local":
            for c, r in e["counties"].items():
                for k in r["cands"]:
                    if k.get("lean"):
                        leans[(e["id"], c, k["name"].split()[0])] = k["lean"]
    per = {}
    root = ensure_data()
    vd = root / "voteData"
    for eid, folders in L.items():
        per[eid] = {}
        for f in folders:
            for c, d in parse_folder(vd / f).items():
                if not (eid == "L2022" and c == "嘉義市"):
                    per[eid][c] = d
    per["L2022"]["嘉義市"] = parse_chiayi_rerun(root / "2022年_嘉義市長重行選舉")
    per["L2026"] = parse_2026(fetch_2026(offline, codes))

    result = {"source": "中央選舉委員會 選舉資料庫；2026 取自中選會 115年選舉計票資訊查詢網站", "towns": {}, "elections": []}
    for eid, cs in per.items():
        year = int(eid[1:])
        el = {"id": eid, "year": year, "label": f"{year} 九合一", "counties": {}}
        nt = 0
        for c, d in cs.items():
            if c not in COUNTIES:
                print(f"  [略過] {eid} {c}", file=sys.stderr); continue
            nos = [no for no, _, _ in d["cands"]]
            cl = []
            for no, name, pn in d["cands"]:
                k = {"name": name.split()[0], "party": party_code(pn)}
                if k["party"] == "OTH":
                    k["partyName"] = pn
                lean = leans.get((eid, c, k["name"]))
                if lean and k["party"] == "IND":
                    k["lean"] = lean
                cl.append(k)
            towns = {}
            for t, (e_, v_, va, vs) in d["towns"].items():
                tc = codes.get((c, RENAME.get(t, t)))
                if not tc:
                    print(f"  [?] {eid} 找不到鄉鎮代碼 {c}{t}", file=sys.stderr); continue
                towns[tc] = [e_, v_, va, [vs.get(no, 0) for no in nos]]
                result["towns"][tc] = [c, t]
                assert sum(towns[tc][3]) == va, (eid, c, t, sum(towns[tc][3]), va)
            el["counties"][c] = {"cands": cl, "towns": towns}
            nt += len(towns)
        missing = [c for c in COUNTIES if c not in el["counties"]]
        print(f"{eid}: {len(el['counties'])} 縣市・{nt} 鄉鎮市區" + (f"（缺 {','.join(missing)}）" if missing else ""))
        result["elections"].append(el)
    out = ROOT / "data" / "swing.json"
    out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
