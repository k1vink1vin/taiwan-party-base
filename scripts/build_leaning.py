#!/usr/bin/env python3
"""
把「無黨籍」再分成 泛藍／泛綠／泛白（民眾黨）傾向。

規則（可重現、可人工修正）：
  1. data/leaning-overrides.json 的人工指定優先（例：柯文哲、黃珊珊 → 泛白）。
  2. 否則找同一人（同縣市＋同姓名）在本資料庫其他選舉（縣市長、議員、區域立委、鄉鎮市長，1994–2026）
     「以政黨身分」參選的紀錄，取年份最接近的一筆（同距離取較早）：
       國民黨／親民黨／新黨／無黨團結聯盟 → 泛藍；民進黨／台聯／時代力量／台灣基進 → 泛綠；民眾黨 → 泛白。
  3. 都沒有 → 維持「無黨籍（未知）」。
  ※ 同縣市同名同姓者可能誤判；原住民立委（全國選區）跨縣市比對。

會改寫：data/elections.json（縣市長候選人加 lean）、data/towns.json（鄉鎮市長候選人加 lean）、
        data/seats.json（議會、立法院的無黨籍席次拆成 INDB／INDG／INDW／IND）。
用法：python3 scripts/build_leaning.py [解壓後的 votedata 目錄]
"""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, MERGE, ROOT, ensure_data, norm_name, party_code, read_csv  # noqa: E402
from build_seats import COUNCILS, LEGISLATURE, county_names, first, leaf_dirs, party_names  # noqa: E402

LEAN = {"KMT": "B", "PFP": "B", "NP": "B", "NPSU": "B", "DPP": "G", "TSU": "G", "NPP": "G", "TSP": "G", "TPP": "W"}
LEAN_NAME = {"B": "無黨籍（泛藍）", "G": "無黨籍（泛綠）", "W": "無黨籍（泛白）", None: "無黨籍（未知）"}
CODE = {"B": "INDB", "G": "INDG", "W": "INDW", None: "IND"}
PNAME = {"KMT": "國民黨", "PFP": "親民黨", "NP": "新黨", "NPSU": "無黨團結聯盟", "DPP": "民進黨", "TSU": "台聯",
         "NPP": "時代力量", "TSP": "台灣基進", "TPP": "民眾黨"}


def nm(s):
    return s.split()[0].strip() if s and s.split() else s


def all_cands(folder):
    """回傳 [(縣市 or None, 姓名, 政黨代碼, 當選)]"""
    names, parties = county_names(folder), party_names(folder)
    out = []
    for r in read_csv(first(folder, "elcand")):
        if len(r) < 15 or (len(r) > 15 and r[15] == "Y"):
            continue
        cty = None if r[0] == "00" else names.get((r[0], r[1]))
        if cty:
            cty = MERGE.get(cty, cty)
        out.append((cty, nm(r[6]), party_code(parties.get(r[7], r[7])), r[14] in ("*", "!")))
    return out


def main():
    root = ensure_data()
    vd = root / "voteData"
    corpus = defaultdict(list)          # (縣市, 姓名) → [(年, 政黨代碼, 職位)]
    by_name = defaultdict(list)         # 姓名 → [(年, 政黨代碼, 職位, 縣市)]
    council_winners = defaultdict(list)  # (議會id, 縣市) → [(姓名, 政黨代碼)]
    ly_winners = defaultdict(list)      # (立委id, 縣市 or None) → [(姓名, 政黨代碼)]

    def add(cty, name, code, year, office):
        if not cty or not name:
            return
        corpus[(cty, name)].append((year, code, office))
        by_name[name].append((year, code, office, cty))

    for cid, year, _, folders in COUNCILS:
        for f in folders:
            for d in leaf_dirs(vd / f):
                for cty, name, code, won in all_cands(d):
                    add(cty, name, code, year, "議員")
                    if won and cty:
                        council_winners[(cid, cty)].append((name, code))
    for yid, year, _, base, subs, _ in LEGISLATURE:
        for sub in subs:
            for d in leaf_dirs(vd / base / sub):
                for cty, name, code, won in all_cands(d):
                    add(cty, name, code, year, "立委")
                    if won:
                        ly_winners[(yid, cty)].append((name, code))

    el_path, tw_path, st_path = (ROOT / "data" / f for f in ("elections.json", "towns.json", "seats.json"))
    elections = json.loads(el_path.read_text(encoding="utf-8"))
    towns = json.loads(tw_path.read_text(encoding="utf-8"))
    seats = json.loads(st_path.read_text(encoding="utf-8"))
    for e in elections["elections"]:
        if e["type"] == "local":
            for cty, r in e["counties"].items():
                for k in r["cands"]:
                    add(cty, nm(k["name"]), k["party"], e["year"], "縣市長")
    for e in towns["elections"]:
        for t in e["towns"]:
            for k in t["cands"]:
                add(t["county"], nm(k["name"]), k["party"], e["year"], "鄉鎮市長")
    c26 = ROOT / "data" / "2026-council-cands.json"
    if c26.exists():
        for k in json.loads(c26.read_text(encoding="utf-8")):
            code = party_code(k["partyName"])
            add(k["county"], nm(k["name"]), code, 2026, "議員")
            if k["elected"]:
                council_winners[("C2026", k["county"])].append((nm(k["name"]), code))

    overrides = json.loads((ROOT / "data" / "leaning-overrides.json").read_text(encoding="utf-8"))

    def classify(cty, name, year):
        for o in overrides:
            if o["name"] == name and o.get("county", cty) == cty and year in o.get("years", [year]):
                return o["lean"], o.get("note", "人工指定")
        hist = corpus.get((cty, name), []) if cty else [(y, c, off) for y, c, off, _ in by_name.get(name, [])]
        cand = [(abs(y - year), 0 if y <= year else 1, y, c, off) for y, c, off in hist if c in LEAN]
        if not cand:
            return None, None
        _, _, y, c, off = min(cand)
        return LEAN[c], f"{y} 年以{PNAME[c]}參選{off}"

    stats = Counter()

    def tag(k, cty, year):
        k.pop("lean", None); k.pop("leanBy", None)
        if k["party"] != "IND":
            return
        lean, why = classify(cty, nm(k["name"]), year)
        stats[lean] += 1
        if lean:
            k["lean"], k["leanBy"] = lean, why

    for e in elections["elections"]:
        if e["type"] == "local":
            for cty, r in e["counties"].items():
                for k in r["cands"]:
                    tag(k, cty, e["year"])
    for e in towns["elections"]:
        for t in e["towns"]:
            for k in t["cands"]:
                tag(k, t["county"], e["year"])

    def split(items, winners, cty, year):
        """把 tally 中的無黨籍拆分；winners 為該縣市當選人 [(姓名, 政黨)]"""
        base = [i for i in items if not i[0].startswith("IND")]
        n_ind = sum(i[2] for i in items if i[0].startswith("IND"))
        if not n_ind:
            return base
        leans = Counter(classify(cty, n, year)[0] for n, c in winners if c == "IND")
        if sum(leans.values()) != n_ind:   # 對不上就不拆
            print(f"  [!] {year} {cty} 無黨籍 {n_ind} 席，名單 {sum(leans.values())} 人，不拆分", file=sys.stderr)
            leans = Counter({None: n_ind})
        out = base + [[CODE[l], LEAN_NAME[l], k] for l, k in leans.items() if k]
        return sorted(out, key=lambda x: -x[2])

    def renational(item):
        tot = Counter(); code = {}
        for lst in item["byCounty"].values():
            for c, n, k in lst:
                tot[n] += k; code[n] = c
        return sorted(([code[n], n, k] for n, k in tot.items()), key=lambda x: -x[2])

    for item in seats["councils"]:
        for cty, lst in item["byCounty"].items():
            item["byCounty"][cty] = split(lst, council_winners.get((item["id"], cty), []), cty, item["year"])
        item["national"] = renational(item)
    for item in seats["legislature"]:
        for cty, lst in item["byCounty"].items():
            item["byCounty"][cty] = split(lst, ly_winners.get((item["id"], cty), []), cty, item["year"])
        # 全國：區域（各縣市）＋原住民／不分區（無縣市）
        nat_ind = [i for i in item["national"] if i[0].startswith("IND")]
        if nat_ind:
            county_ind = Counter()
            for lst in item["byCounty"].values():
                for c, n, k in lst:
                    if c.startswith("IND"):
                        county_ind[c] += k
            rest = sum(i[2] for i in nat_ind) - sum(county_ind.values())
            ab = Counter(classify(None, n, item["year"])[0] for n, c in ly_winners.get((item["id"], None), []) if c == "IND")
            if sum(ab.values()) == rest:
                for l, k in ab.items():
                    county_ind[CODE[l]] += k
            else:
                county_ind["IND"] += rest
            names = {v: LEAN_NAME[l] for l, v in CODE.items()}
            item["national"] = sorted([i for i in item["national"] if not i[0].startswith("IND")] +
                                      [[c, names[c], k] for c, k in county_ind.items() if k], key=lambda x: -x[2])

    el_path.write_text(json.dumps(elections, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tw_path.write_text(json.dumps(towns, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    st_path.write_text(json.dumps(seats, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("縣市長＋鄉鎮市長無黨籍候選人分類：", {LEAN_NAME[k]: v for k, v in stats.items()})
    for item in seats["councils"][-3:]:
        print(f"議會 {item['label']}:", "、".join(f"{n} {k}" for c, n, k in item["national"] if c.startswith("IND")))


if __name__ == "__main__":
    main()
