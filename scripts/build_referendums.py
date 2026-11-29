#!/usr/bin/env python3
"""
全國性公民投票（含 2022 修憲複決）各縣市結果 → data/referendums.json

來源：中選會選舉資料庫 db.cec.gov.tw 的公投靜態資料
  清單  /static/referendums/list/N.json
  資料  /static/referendums/data/profiles/{案別}/{theme_id}/{N|C}/00_000_00_000_0000.json
原始回應存 data/referendums-raw.json，可用 --offline 重建。
2010 年前的縣市依 build_data.MERGE 併入今日直轄市（票數、選舉人數相加）。

用法：python3 scripts/build_referendums.py [--offline]
"""
import json, sys, urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, MERGE, ROOT, norm_name  # noqa: E402

DB = "https://db.cec.gov.tw/static/referendums"
RAW = ROOT / "data" / "referendums-raw.json"
OUT = ROOT / "data" / "referendums.json"

# 投票日 → 同日舉行的選舉（elections.json 的 id；None = 單獨舉行）
ROUNDS = {
    "2004-03-20": {"bundle": "P2004", "bundleName": "第11任總統副總統選舉",
                   "rule": "舊制：投票人數須達選舉人總數 1/2，且有效票過半同意"},
    "2008-01-12": {"bundle": "T2008", "bundleName": "第7屆立法委員選舉",
                   "rule": "舊制：投票人數須達選舉人總數 1/2，且有效票過半同意"},
    "2008-03-22": {"bundle": "P2008", "bundleName": "第12任總統副總統選舉",
                   "rule": "舊制：投票人數須達選舉人總數 1/2，且有效票過半同意"},
    "2018-11-24": {"bundle": "L2018", "bundleName": "2018 九合一地方選舉",
                   "rule": "同意票多於不同意票，且同意票達選舉人總數 1/4"},
    "2021-12-18": {"bundle": None, "bundleName": None,
                   "rule": "同意票多於不同意票，且同意票達選舉人總數 1/4"},
    "2022-11-26": {"bundle": "L2022", "bundleName": "2022 九合一地方選舉",
                   "rule": "修憲複決：有效同意票須超過選舉人總額 1/2"},
    "2025-08-23": {"bundle": None, "bundleName": None,
                   "note": "同日部分選區舉行第二波立委罷免投票",
                   "rule": "同意票多於不同意票，且同意票達選舉人總數 1/4"},
}

# 簡稱、領銜提案（依中選會公告）
SHORT = {
    ("N", 1): ("強化國防", "總統（陳水扁）交付"), ("N", 2): ("對等談判", "總統（陳水扁）交付"),
    ("N", 3): ("討黨產", "民進黨"), ("N", 4): ("反貪腐", "國民黨"),
    ("N", 5): ("以台灣名義入聯", "民進黨"), ("N", 6): ("務實返聯", "國民黨"),
    ("N", 7): ("反空污（逐年降低火力發電）", "盧秀燕"), ("N", 8): ("反燃煤發電", "林德福"),
    ("N", 9): ("反日本核災區食品", "郝龍斌"), ("N", 10): ("民法婚姻限一男一女", "游信義"),
    ("N", 11): ("國中小不實施同志教育", "曾獻瑩"), ("N", 12): ("同性伴侶以專法保障", "曾獻瑩"),
    ("N", 13): ("東奧正名", "紀政"), ("N", 14): ("民法保障同性婚姻", "苗博雅"),
    ("N", 15): ("性平教育含同志教育", "王鼎棫"), ("N", 16): ("以核養綠（廢非核家園條文）", "黃士修"),
    ("N", 17): ("重啟核四", "黃士修"), ("N", 18): ("反萊豬", "林為洲"),
    ("N", 19): ("公投綁大選", "江啟臣"), ("N", 20): ("珍愛藻礁", "潘忠政"),
    ("N", 21): ("核三延役", "立法院"), ("A", 1): ("18歲公民權（修憲複決）", "立法院"),
}


def get(path):
    req = urllib.request.Request(f"{DB}/{path}", headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def fetch():
    lst = get("list/N.json")
    raw = {"list": lst, "data": {}}
    for t in (t for a in lst for t in a["theme_items"]):
        for lvl in ("N", "C"):
            key = f"{t['case_type']}/{t['theme_id']}/{lvl}"
            raw["data"][key] = get(f"data/profiles/{key}/00_000_00_000_0000.json")
        print(f"  {t['case_type']}{t['case_no']} {t['vote_date']}", flush=True)
    RAW.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    return raw


FIELDS = {"electors": "votable_population", "voters": "vote_ticket", "valid": "valid_ticket",
          "invalid": "invalid_ticket", "agree": "agree_ticket", "disagree": "disagree_ticket"}


def pick(row):
    return {k: int(row[v] or 0) for k, v in FIELDS.items()}


def main():
    raw = json.loads(RAW.read_text(encoding="utf-8")) if "--offline" in sys.argv else fetch()
    rounds = defaultdict(list)
    for t in (t for a in raw["list"] for t in a["theme_items"]):
        key = f"{t['case_type']}/{t['theme_id']}"
        nat = next(iter(raw["data"][f"{key}/N"].values()))[0]
        counties = {}
        for row in next(iter(raw["data"][f"{key}/C"].values())):
            name = norm_name(row["area_name"]); name = MERGE.get(name, name)
            if name not in COUNTIES:
                print(f"  [?] 未知縣市 {row['area_name']}", file=sys.stderr); continue
            v = pick(row)
            if name in counties:
                counties[name] = {k: counties[name][k] + v[k] for k in v}
            else:
                counties[name] = v
        short, by = SHORT.get((t["case_type"], t["case_no"]), (t["topic"][:12], ""))
        n = pick(nat)
        csum = sum(c["voters"] for c in counties.values())
        if csum != n["voters"]:
            print(f"  [!] {t['case_type']}{t['case_no']} 縣市加總 {csum} ≠ 全國 {n['voters']}", file=sys.stderr)
        rounds[t["vote_date"]].append({
            "id": f"{t['case_type']}{t['case_no']}", "kind": "修憲複決" if t["case_type"] == "A" else "全國性公投",
            "no": t["case_no"], "short": short, "by": by, "topic": t["topic"].strip(),
            "passed": t["vote_result"] == "Y", "national": n, "counties": counties})
    out = {"source": "中央選舉委員會 選舉資料庫 db.cec.gov.tw（全國性公民投票、修憲複決）", "rounds": []}
    for date in sorted(rounds):
        cases = sorted(rounds[date], key=lambda c: c["no"])
        out["rounds"].append({"date": date, **ROUNDS[date], "cases": cases})
        n = cases[0]["national"]
        print(f"{date}: {len(cases)} 案，投票率 {n['voters'] / n['electors']:.2%}",
              "、".join(f"{c['id']}{'✓' if c['passed'] else '✗'}" for c in cases))
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
