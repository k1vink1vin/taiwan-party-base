#!/usr/bin/env python3
"""
全國性公民投票（含 2022 修憲複決）各縣市結果＋地方性公民投票 → data/referendums.json

來源：中選會選舉資料庫 db.cec.gov.tw 的公投靜態資料
  清單  /static/referendums/list/N.json
  資料  /static/referendums/data/profiles/{案別}/{theme_id}/{N|C}/00_000_00_000_0000.json
  2026 第22案（資料庫尚未收錄）：中選會 115年計票網站 vote.cec.gov.tw/2026-ref（F1 頁）
  地方性公投：2021 新竹市取自選舉資料庫 list/L.json；2008–2017 五案資料庫未收錄，
    依行政院「全國性及地方性公民投票案投票結果一覽表」與當時選委會公告（見 LOCAL_MANUAL）。
原始回應存 data/referendums-raw.json，可用 --offline 重建。
2010 年前的縣市依 build_data.MERGE 併入今日直轄市（票數、選舉人數相加）。

用法：python3 scripts/build_referendums.py [--offline]
"""
import json, re, sys, urllib.request
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, MERGE, ROOT, norm_name  # noqa: E402
from fetch_2026_cec import NAMES, num, parse  # noqa: E402

VOTE26 = "https://vote.cec.gov.tw/2026-ref/zh-TW"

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
    "2026-11-28": {"bundle": "L2026", "bundleName": "2026 九合一地方選舉",
                   "rule": "同意票多於不同意票，且同意票達選舉人總數 1/4"},
}

# 地方性公投：資料庫未收錄者（僅縣市層級）。票數依行政院附表與選委會公告；
# 2009 澎湖同意／不同意依選委會公告 13,397／17,359（行政院附表誤植為 13,316／17,440，與公告不同意率 56.44% 不符）。
LOCAL_MANUAL = [
    {"date": "2008-11-15", "county": "高雄市", "no": 1, "short": "國中小降低班級人數", "by": "公民連署",
     "topic": "（高雄市降低國中小班級人數公民投票案）學生班級人數適當的減少，可以增進學生的學習效果…",
     "electors": 1159368, "agree": 56375, "disagree": 5432, "invalid": 261, "voters": 62068, "passed": False,
     "rule": "舊制：投票人數須達投票權人 1/2，且有效票過半同意"},
    {"date": "2009-09-26", "county": "澎湖縣", "no": 1, "short": "設置觀光賭場（第一次）", "by": "公民連署（離島建設條例）",
     "topic": "澎湖要不要設置國際觀光度假區附設觀光賭場。",
     "electors": 73651, "agree": 13397, "disagree": 17359, "invalid": 298, "voters": 31054, "passed": False,
     "rule": "離島博弈公投：有效票過半同意即通過，無投票率門檻"},
    {"date": "2012-07-07", "county": "連江縣", "no": 1, "short": "設置觀光賭場", "by": "公民連署（離島建設條例）",
     "topic": "馬祖是否要設置國際觀光度假區附設觀光賭場？",
     "electors": 7762, "agree": 1795, "disagree": 1341, "invalid": 28, "voters": 3164, "passed": True,
     "rule": "離島博弈公投：有效票過半同意即通過，無投票率門檻"},
    {"date": "2016-10-15", "county": "澎湖縣", "no": 2, "short": "設置觀光賭場（第二次）", "by": "公民連署（離島建設條例）",
     "topic": "您是否同意澎湖設置國際觀光度假區附設賭場？",
     "electors": 83469, "agree": 6210, "disagree": 26598, "invalid": 216, "voters": 33024, "passed": False,
     "rule": "離島博弈公投：有效票過半同意即通過，無投票率門檻"},
    {"date": "2017-10-28", "county": "金門縣", "no": 1, "short": "設立觀光博弈", "by": "公民連署（離島建設條例）",
     "topic": "為振興金門經濟，開創金門的前途，您是否贊成設立國際渡假區並於其中開放5%觀光博弈？",
     "electors": 114426, "agree": 2705, "disagree": 24368, "invalid": 589, "voters": 27662, "passed": False,
     "rule": "離島博弈公投：有效票過半同意即通過，無投票率門檻"},
]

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
    ("N", 22): ("廢除非核家園", "立法院（國民黨團提案）"), ("L", 1): ("廢污水專管回收（喝好水）", "公民連署"),
}


def get(path):
    req = urllib.request.Request(f"{DB}/{path}", headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def get26(code):
    req = urllib.request.Request(f"{VOTE26}/F1/{code}.html", headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8")


def fetch():
    lst = get("list/N.json")
    raw = {"list": lst, "local": get("list/L.json"), "data": {}, "v2026": {}}
    for t in (t for a in raw["local"] for t in a["theme_items"]):
        key = f"L/{t['theme_id']}/C"
        raw["data"][key] = get(f"data/profiles/{key}/00_000_00_000_0000.json")
    if not any(t["vote_date"] == "2026-11-28" for a in lst for t in a["theme_items"]):
        raw["v2026"]["question"] = get26("question")
        for code in ["00000", *NAMES]:
            raw["v2026"][code] = get26(f"{code}000000000000")
        print("  N22 2026-11-28（計票網站）", flush=True)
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


def parse26(html):
    rows, text = parse(html)
    m = re.search(r"已送投票所數/總投票所數:\s*([\d,]+)/([\d,]+)", text)
    if m and m.group(1) != m.group(2):
        print(f"  ⚠ 2026 公投開票 {m.group(1)}/{m.group(2)}", file=sys.stderr)
    v = {h: num(x) for hdr, val in zip(rows[::2], rows[1::2]) for h, x in zip(hdr, val)}
    return {"electors": v["投票權人總數"], "voters": v["投票數"], "valid": v["有效票數"], "invalid": v["無效票數"],
            "agree": v["同意票數"], "disagree": v["不同意票數"]}, "通過" in text.split("投票結果:")[-1][:20]


def case2026(raw):
    v = raw.get("v2026") or {}
    if "00000" not in v:
        return None
    nat, passed = parse26(v["00000"])
    counties = {NAMES[c]: parse26(h)[0] for c, h in v.items() if c in NAMES}
    q = re.sub(r"\s+", "", parse(v["question"])[1].split("主文")[-1])
    short, by = SHORT[("N", 22)]
    return {"id": "N22", "kind": "全國性公投", "no": 22, "short": short, "by": by, "topic": q,
            "passed": passed, "national": nat, "counties": counties, "source": "中選會 115年計票網站"}


def main():
    raw = json.loads(RAW.read_text(encoding="utf-8")) if "--offline" in sys.argv else fetch()
    rounds = defaultdict(list)
    c26 = case2026(raw)
    if c26:
        rounds["2026-11-28"].append(c26)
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
    out = {"source": "中央選舉委員會 選舉資料庫 db.cec.gov.tw（全國性公民投票、修憲複決）；2026 取自中選會 115年計票網站", "rounds": []}
    for date in sorted(rounds):
        cases = sorted(rounds[date], key=lambda c: c["no"])
        out["rounds"].append({"date": date, **ROUNDS[date], "cases": cases})
        n = cases[0]["national"]
        print(f"{date}: {len(cases)} 案，投票率 {n['voters'] / n['electors']:.2%}",
              "、".join(f"{c['id']}{'✓' if c['passed'] else '✗'}" for c in cases))
    # 地方性公投
    local = [dict(x, source="行政院附表／選委會公告", sameDay=None) for x in LOCAL_MANUAL]
    for t in (t for a in raw.get("local", []) for t in a["theme_items"]):
        row = next(iter(raw["data"][f"L/{t['theme_id']}/C"].values()))[0]
        short, by = SHORT.get(("L", t["case_no"]), (t["topic"][:12], ""))
        local.append({"date": t["vote_date"], "county": norm_name(t["area_name"]), "no": t["case_no"], "short": short, "by": by,
                      "topic": t["topic"].strip(), **pick(row), "passed": t["vote_result"] == "Y",
                      "rule": "同意票多於不同意票，且同意票達投票權人 1/4", "source": "中選會選舉資料庫"})
    for x in local:
        x.setdefault("valid", x["agree"] + x["disagree"])
        x["sameDay"] = "與全國性公投第17–20案同日" if x["date"] == "2021-12-18" else None
        assert x["agree"] + x["disagree"] + x["invalid"] == x["voters"], x
        print(f"地方 {x['date']} {x['county']} {x['short']}：投票率 {x['voters'] / x['electors']:.2%} {'✓' if x['passed'] else '✗'}")
    out["local"] = sorted(local, key=lambda x: x["date"])
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"→ {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
