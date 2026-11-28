#!/usr/bin/env python3
"""
抓公視 2026 九合一即時開票（縣市長）資料，寫入 data/elections.json 的 L2026。
中選會正式資料上架前的暫時來源；開票未完成時會標示開票進度。

來源：https://news.pts.org.tw/projects/2026-election/
用法：python3 scripts/fetch_2026_pts.py
"""
import json, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://news.pts.org.tw/projects/2026-election/api/public/election/2026/mayors"
RAW = ROOT / "data" / "2026-mayors-pts.json"
OUT = ROOT / "data" / "elections.json"

PARTY_MAP = {
    "中國國民黨": "KMT", "民主進步黨": "DPP", "台灣民眾黨": "TPP", "臺灣民眾黨": "TPP",
    "親民黨": "PFP", "新黨": "NP", "時代力量": "NPP", "無黨團結聯盟": "NPSU",
    "台灣團結聯盟": "TSU", "臺灣團結聯盟": "TSU", "台灣基進": "TSP", "臺灣基進": "TSP",
}


def party_code(name):
    if name in PARTY_MAP:
        return PARTY_MAP[name]
    if not name or name == "無" or "無黨籍" in name:
        return "IND"
    return "OTH"


def fetch():
    req = urllib.request.Request(API, headers={"User-Agent": "taiwan-party-base data fetcher"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def to_election(raw):
    counties = {}
    for c in raw["counties"]:
        name = c["name"].replace("台", "臺")
        cands = []
        for x in c["candidates"]:
            cands.append({"no": x["cand_no"], "name": x["name"], "partyName": x["party_name"],
                          "party": party_code(x["party_name"]), "votes": x["tks"],
                          "elected": x.get("victor_status") in ("elected", "victor", "win", "won", "*")})
        cands.sort(key=lambda k: -k["votes"])
        valid = sum(k["votes"] for k in cands)
        electors = c["electors"]
        prg = c.get("prg_rate", 0)
        if prg >= 100 and cands and not any(k["elected"] for k in cands):
            cands[0]["elected"] = True
        counties[name] = {
            "electors": electors,
            # 公視提供的投票率（已開票部分推估）；開票未完成時，有效票只含已開出的票匭
            "voters": round(electors * c.get("prof_rate", 0) / 100),
            "valid": valid, "invalid": 0, "parts": [name], "cands": cands,
            "progress": prg,
        }
    prg = raw["national"]["prg_rate"]
    done = prg >= 100
    return {"id": "L2026", "year": 2026, "type": "local",
            "label": "2026 九合一",
            "provisional": {"source": "公視新聞網即時開票", "progress": prg, "done": done,
                            "record_time": raw.get("record_time")},
            "counties": counties}


def main():
    raw = fetch() if "--offline" not in sys.argv else json.loads(RAW.read_text())
    RAW.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    data = json.loads(OUT.read_text(encoding="utf-8"))
    el = to_election(raw)
    data["elections"] = [e for e in data["elections"] if e["id"] != "L2026"] + [el]
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    p = el["provisional"]
    print(f"L2026 updated: {len(el['counties'])} 縣市, 開票 {p['progress']}%, {p['record_time']}")


if __name__ == "__main__":
    main()
