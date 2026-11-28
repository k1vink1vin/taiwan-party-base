#!/usr/bin/env python3
"""
抓中選會「115年選舉計票資訊查詢網站」(https://vote.cec.gov.tw/2026-local/) 的 2026 九合一結果：
  - 縣市長：候選人得票（TC）、選舉概況（SC：選舉人數、投票數、有效／無效票）
  - 縣市議員：當選人分析（AT：各黨當選名額）
寫入 data/elections.json（L2026）與 data/seats.json（C2026）。
原始頁面存到 data/2026-cec-raw.json，可用 --offline 重跑。

中選會選舉資料庫（votedata.zip）收錄 2026 後，改用 build_data.py / build_seats.py 即可。
用法：python3 scripts/fetch_2026_cec.py [--offline]
"""
import json, re, sys, urllib.request
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_data import COUNTIES, ROOT, norm_name, party_code  # noqa: E402

BASE = "https://vote.cec.gov.tw/2026-local/zh-TW"
NAMES = {"63000": "臺北市", "65000": "新北市", "68000": "桃園市", "66000": "臺中市", "67000": "臺南市",
         "64000": "高雄市", "10004": "新竹縣", "10005": "苗栗縣", "10007": "彰化縣", "10008": "南投縣",
         "10009": "雲林縣", "10010": "嘉義縣", "10013": "屏東縣", "10002": "宜蘭縣", "10015": "花蓮縣",
         "10014": "臺東縣", "10016": "澎湖縣", "09020": "金門縣", "09007": "連江縣", "10017": "基隆市",
         "10018": "新竹市", "10020": "嘉義市"}
CODES = list(NAMES)
RAW = ROOT / "data" / "2026-cec-raw.json"


class Cells(HTMLParser):
    """把頁面拆成表格列（每列一個 cell 文字清單）與純文字。"""
    def __init__(self):
        super().__init__(); self.rows, self.row, self.cell, self.text = [], None, None, []
    def handle_starttag(self, tag, a):
        if tag == "tr": self.row = []
        elif tag in ("td", "th") and self.row is not None: self.cell = []
    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(re.sub(r"\s+", " ", "".join(self.cell)).strip()); self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.row: self.rows.append(self.row)
            self.row = None
    def handle_data(self, d):
        if self.cell is not None: self.cell.append(d)
        self.text.append(d)


def parse(html):
    p = Cells(); p.feed(html)
    return p.rows, re.sub(r"\s+", " ", " ".join(p.text))


def num(s):
    return int(s.replace(",", "")) if s and re.fullmatch(r"[\d,]+", s) else None


def get(prefix, code):
    url = f"{BASE}/{prefix}/{code}000000000000.html"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (taiwan-party-base data fetcher)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def mayor(tc, sc):
    rows, text = parse(tc)
    m = re.search(r"已送投票所數/總投票所數:\s*([\d,]+)/([\d,]+)", text)
    done, total = (num(m.group(1)), num(m.group(2))) if m else (None, None)
    cands = []
    for r in rows:
        # 註記 | 號次 | 姓名 | 性別 | 得票數 | 得票率 | 推薦之政黨
        if len(r) >= 7 and r[1].isdigit() and num(r[4]) is not None:
            cands.append({"no": int(r[1]), "name": r[2], "partyName": r[6], "party": party_code(r[6]),
                          "votes": num(r[4]), "elected": "◎" in r[0]})
    cands.sort(key=lambda k: -k["votes"])
    rows2, _ = parse(sc)
    tot = next(r for r in rows2 if r and r[0] == "總計")
    electors, voters, valid, invalid = (num(x) for x in tot[1:5])
    return {
        "electors": electors, "voters": voters, "valid": valid, "invalid": invalid,
        "cands": cands, "progress": round(done / total * 100, 2) if total else None}


def council(at):
    rows, text = parse(at)
    out, in_party = [], False
    for r in rows:
        if r and r[0] == "政黨": in_party = True; continue
        if in_party and len(r) >= 2 and num(r[1]) is not None and r[0] not in ("男", "女"):
            out.append(r[:2])
    return out


def tally(pairs):
    return sorted(([party_code(n), n, num(k)] for n, k in pairs if num(k)), key=lambda x: -x[2])


def main():
    offline = "--offline" in sys.argv
    if offline:
        raw = json.loads(RAW.read_text(encoding="utf-8"))
    else:
        raw = {}
        for code in CODES:
            raw[code] = {p: get(p, code) for p in ("TC", "SC", "AT")}
            print(".", end="", flush=True)
        print()
        RAW.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")

    counties, councils, stamp = {}, {}, None
    for code in CODES:
        pg = raw[code]
        m = mayor(pg["TC"], pg["SC"])
        name = NAMES[code]
        assert name in COUNTIES and name in parse(pg["TC"])[1].replace("台", "臺"), (code, name)
        s = re.search(r"資料時間:\s*([\d/]+ [\d:]+)", parse(pg["TC"])[1])
        stamp = s.group(1) if s else stamp
        prog = m.pop("progress")
        if prog is not None and prog < 100:
            print(f"  ⚠ {name} 縣市長開票 {prog}%")
        counties[name] = {**m, "parts": [name]}
        seats = council(pg["AT"])
        councils[name] = tally(seats)
        print(f"{name}: 縣市長 {m['cands'][0]['name']}（{m['cands'][0]['partyName']}）{m['cands'][0]['votes']:,} 票"
              f"・選舉人 {m['electors']:,}・議員 {sum(x[2] for x in councils[name])} 席")

    el_path = ROOT / "data" / "elections.json"
    data = json.loads(el_path.read_text(encoding="utf-8"))
    el = {"id": "L2026", "year": 2026, "type": "local", "label": "2026 九合一",
          "source": f"中選會 115年選舉計票資訊查詢網站（資料時間 {stamp}）", "counties": counties}
    data["elections"] = [e for e in data["elections"] if e["id"] != "L2026"] + [el]
    el_path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    st_path = ROOT / "data" / "seats.json"
    seats = json.loads(st_path.read_text(encoding="utf-8"))
    from collections import Counter
    nat = Counter()
    names = {}
    for items in councils.values():
        for c, n, k in items:
            nat[n] += k; names[n] = c
    item = {"id": "C2026", "year": 2026, "label": "2026", "total": sum(nat.values()),
            "national": sorted(([names[n], n, k] for n, k in nat.items()), key=lambda x: -x[2]),
            "byCounty": councils, "source": "中選會 115年選舉計票資訊查詢網站"}
    seats["councils"] = [c for c in seats["councils"] if c["id"] != "C2026"] + [item]
    st_path.write_text(json.dumps(seats, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"議員合計 {item['total']} 席：", "、".join(f"{n} {k}" for _, n, k in item["national"][:6]))
    print(f"資料時間 {stamp}")


if __name__ == "__main__":
    main()
