/* 台灣選舉分析資料庫 — 前端 */
(() => {
  const NATION = "全國";
  const PARTIES = [
    { id: "KMT", name: "國民黨", color: "#1f57b5", members: ["KMT"] },
    { id: "DPP", name: "民進黨", color: "#1d9a56", members: ["DPP"] },
    { id: "TPP", name: "民眾黨", color: "#1aa6b0", members: ["TPP"] },
    { id: "PFP", name: "親民黨", color: "#ee8a00", members: ["PFP"] },
    { id: "NP", name: "新黨", color: "#c9a200", members: ["NP"] },
    { id: "NPP", name: "時代力量", color: "#7d6b1e", members: ["NPP"] },
    { id: "IND", name: "無黨籍", color: "#7f8590", members: ["IND", "INDB", "INDG", "INDW"] },
    { id: "BLUE", name: "泛藍", color: "#3866c9", members: ["KMT", "PFP", "NP", "NPSU", "INDB"], bloc: true },
    { id: "GREEN", name: "泛綠", color: "#25935a", members: ["DPP", "TSU", "INDG"], bloc: true },
    { id: "WHITE", name: "泛民眾黨", color: "#16949c", members: ["TPP", "INDW"], cands: ["柯文哲", "黃珊珊"], bloc: true },
  ];
  const PARTY_NAME = { KMT: "國民黨", DPP: "民進黨", TPP: "民眾黨", PFP: "親民黨", NP: "新黨", NPP: "時代力量",
    NPSU: "無黨團結聯盟", TSU: "台聯", TSP: "台灣基進", IND: "無黨籍", OTH: "其他",
    INDB: "無黨籍（泛藍）", INDG: "無黨籍（泛綠）", INDW: "無黨籍（泛白）" };
  const PARTY_COLOR = { KMT: "#1f57b5", DPP: "#1d9a56", TPP: "#1aa6b0", PFP: "#ee8a00", NP: "#c9a200",
    NPP: "#7d6b1e", NPSU: "#b0603a", TSU: "#8a5a2b", TSP: "#a8323e", IND: "#7f8590", OTH: "#a9adb5",
    INDB: "#8ea6d6", INDG: "#8cc6a2", INDW: "#86cdd1" };
  /** 中央執政（總統任期；5/20 就任 ≈ 年份 + 0.38） */
  const TERMS = [
    { from: 1988.04, to: 1996.38, party: "KMT", pres: "李登輝", term: "第7–8任（非直選）" },
    { from: 1996.38, to: 2000.38, party: "KMT", pres: "李登輝", term: "第9任" },
    { from: 2000.38, to: 2004.38, party: "DPP", pres: "陳水扁", term: "第10任" },
    { from: 2004.38, to: 2008.38, party: "DPP", pres: "陳水扁", term: "第11任" },
    { from: 2008.38, to: 2012.38, party: "KMT", pres: "馬英九", term: "第12任" },
    { from: 2012.38, to: 2016.38, party: "KMT", pres: "馬英九", term: "第13任" },
    { from: 2016.38, to: 2020.38, party: "DPP", pres: "蔡英文", term: "第14任" },
    { from: 2020.38, to: 2024.38, party: "DPP", pres: "蔡英文", term: "第15任" },
    { from: 2024.38, to: 2028.38, party: "DPP", pres: "賴清德", term: "第16任" },
  ];
  /** 地方選舉（11/12 月）當時的中央執政 */
  const rulerAt = t => TERMS.find(x => t >= x.from && t < x.to);
  const rulerOf = e => rulerAt(e.year + 0.9);

  /** 有效政黨代碼：無黨籍依傾向拆成 INDB／INDG／INDW */
  const pc = k => k.party === "IND" && k.lean ? "IND" + k.lean : k.party;
  const indName = code => code === "IND" ? "無黨籍（未知）" : PARTY_NAME[code];
  const isLeanInd = code => code === "INDB" || code === "INDG" || code === "INDW";
  /** CSS 背景：有傾向的無黨籍用斜線條紋（傾向色＋灰），其餘為實色 */
  const paint = code => isLeanInd(code)
    ? `repeating-linear-gradient(135deg, ${PARTY_COLOR[code]} 0 4px, #9aa0a8 4px 6px)` : (PARTY_COLOR[code] || PARTY_COLOR.OTH);
  /** SVG 填色：條紋用 index.html 裡的 pattern */
  const svgPaint = code => isLeanInd(code) ? `url(#pat-${code})` : (PARTY_COLOR[code] || PARTY_COLOR.OTH);
  const METRICS = [
    { id: "both", name: "得票數＋佔選舉人數" },
    { id: "elec", name: "佔選舉人數 %" },
    { id: "share", name: "得票率 %" },
    { id: "votes", name: "得票數" },
  ];
  const TYPES = {
    president: { name: "總統", cls: "dot", sym: "circle", mark: "●", rank: 0 },
    party: { name: "不分區", cls: "di", sym: "diamond", mark: "◆", rank: 1 },
    local: { name: "縣市長", cls: "sq", sym: "square", mark: "■", rank: 2 },
  };
  const VIEWS = {
    central: { name: "中央選情", types: ["president", "party"],
      layout: ["centralKpi", "chartCard", "evo", "seats", "compare", "cands"] },
    local: { name: "地方選情", types: ["president", "party", "local"],
      layout: ["localHead", "midterm", "localBase", "chartCard", "seats", "evo", "compare", "cands"] },
    towns: { name: "鄉鎮市長", types: [], layout: ["townsHead", "townsMap", "townsCounty"] },
    turnout: { name: "投票率", types: [], layout: ["turnHead", "turnTrend", "turnMap", "turnTable"] },
    swing: { name: "搖擺鄉鎮", types: [], layout: ["swHead", "swMap", "swTable"] },
    ref: { name: "公投", types: [], layout: ["refHead", "refCases", "refLocal", "refMap", "refTable"] },
    about: { name: "資料說明", types: [], layout: ["about"] },
  };
  const ALL_COMPS = ["centralKpi", "localHead", "midterm", "localBase", "chartCard", "evo", "seats", "compare", "cands", "townsHead", "townsMap", "townsCounty", "turnHead", "turnTrend", "turnMap", "turnTable", "refHead", "refCases", "refLocal", "refMap", "refTable", "swHead", "swMap", "swTable", "about"];
  const PRESETS = [
    { id: "all", name: "全部", f: () => true },
    { id: "pres", name: "只看總統", f: e => e.type === "president" },
    { id: "party", name: "只看不分區", f: e => e.type === "party" },
    { id: "local", name: "只看縣市長", f: e => e.type === "local", views: ["local"] },
    { id: "2008", name: "2008 年後", f: e => e.year >= 2008 },
    { id: "2016", name: "2016 年後", f: e => e.year >= 2016 },
  ];
  const CHART_MODES = {
    central: [["president", "總統"], ["party", "不分區"]],
    local: [["all", "總統＋縣市長"], ["president", "總統"], ["party", "不分區"], ["local", "縣市長"]],
  };
  const EVO_MODES = {
    central: [["president", "總統"], ["party", "不分區"]],
    local: [["local", "縣市長"], ["all", "總統＋縣市長"], ["president", "總統"]],
  };

  const S = {
    view: "central", party: "KMT", metric: "both", sel: new Set(), mapStat: "min",
    cC: NATION, cL: "臺北市", sort: { key: "__order", asc: true },
    chart: { central: "president", local: "all" }, seatTab: "county", tYear: null, cT: null,
    cU: NATION, uE: null, uMode: "rate", uTypes: "all", uSort: { key: "__order", asc: true },
    cR: NATION, rCase: null, rMetric: "turn", rSort: { key: "__order", asc: true },
    cW: NATION, wFrom: "L2022", wTo: "L2026", wGroup: "bloc", wMode: "gain", wFlip: false, wSort: { key: "m", asc: false },
  };
  let E, COUNTIES, topo, SEATS, TOWNS = null, townTopo = null, townsLoading = false, laidOut = null;
  const $ = s => document.querySelector(s);
  const tip = $("#tip");

  /* ---------- 小工具 ---------- */
  const cur = () => S.view === "local" ? S.cL : S.view === "towns" ? S.cT : S.view === "turnout" ? S.cU : S.view === "ref" ? S.cR : S.cC;
  const allowed = e => VIEWS[S.view].types.includes(e.type);
  const norm = s => s.replace(/台/g, "臺");
  const fmtN = v => d3.format(",")(Math.round(v));
  const fmtPct = v => (v * 100).toFixed(1) + "%";
  const fmt = v => v == null ? "—" : S.metric === "votes" ? fmtN(v) : v.toFixed(1);
  const isPctMetric = () => S.metric !== "votes";
  const typeName = t => TYPES[t].name;
  const party = () => PARTIES.find(x => x.id === S.party);
  const yr = e => e.label.split(" ")[0];
  const WHITE_NAMES = ["柯文哲", "黃珊珊"];
  const effParty = k => WHITE_NAMES.includes(k.name) ? "TPP" : pc(k);
  const pName = k => k.party === "OTH" ? k.partyName : PARTY_NAME[pc(k)];
  const leanHint = k => k.leanBy ? ` <span class="hint" title="傾向判斷依據">${k.leanBy}</span>` : "";
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function inkFor(bg) { return d3.lab(bg).l < 58 ? "#fff" : "#1d1f24"; }
  function scaleFor(color, maxV) {
    const interp = d3.interpolateLab(cssVar("--empty") || "#f0efea", color);
    return v => v == null ? null : interp(Math.max(0, Math.min(1, v / (maxV || 1))) * 0.92 + 0.08);
  }
  const colorScale = maxV => scaleFor(party().color, maxV);
  function setCounty(c) {
    if (S.view === "local") { if (c === NATION) return; S.cL = c; }
    else if (S.view === "towns") S.cT = c;
    else if (S.view === "turnout") S.cU = c;
    else if (S.view === "ref") S.cR = c;
    else if (S.view === "swing") S.cW = c;
    else S.cC = c;
    update();
  }
  function setView(v, county) {
    if (!VIEWS[v]) return;
    stopEvo();
    S.view = v;
    if (county) { if (v === "local") S.cL = county; else if (v === "towns") S.cT = county; else S.cC = county; }
    EVO.idx = -1;
    update();
    window.scrollTo({ top: 0 });
  }

  /* ---------- URL 狀態 ---------- */
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (VIEWS[p.get("v")]) S.view = p.get("v");
    if (p.get("p") && PARTIES.some(x => x.id === p.get("p"))) S.party = p.get("p");
    if (p.get("m") && METRICS.some(x => x.id === p.get("m"))) S.metric = p.get("m");
    const c = p.get("c");
    if (c && (COUNTIES.includes(c) || c === NATION)) {
      if (S.view === "local") { if (c !== NATION) S.cL = c; }
      else if (S.view === "towns") { if (c !== NATION) S.cT = c; }
      else if (S.view === "turnout") S.cU = c;
      else if (S.view === "ref") S.cR = c;
      else if (S.view === "swing") S.cW = c;
      else S.cC = c;
    }
    if (S.view === "swing") {
      const pr = (p.get("w") || "").split(">");
      if (pr.length === 2) [S.wFrom, S.wTo] = pr;
      if (p.get("g") === "bloc" || p.get("g") === "party") S.wGroup = p.get("g");
      if (p.get("md") === "gain" || p.get("md") === "margin") S.wMode = p.get("md");
    }
    if (p.get("y")) { if (S.view === "turnout") S.uE = p.get("y"); else S.tYear = p.get("y"); }
    if (p.get("u") === "diff" || p.get("u") === "rate") S.uMode = p.get("u");
    if (p.get("k")) S.rCase = p.get("k");
    if (R_METRICS.some(m => m[0] === p.get("r"))) S.rMetric = p.get("r");
    if (p.get("e")) {
      const ids = p.get("e").split(",").filter(id => E.some(e => e.id === id));
      if (ids.length) S.sel = new Set(ids);
    }
    if (p.get("s")) S.mapStat = p.get("s");
  }
  function writeHash() {
    const p = new URLSearchParams();
    p.set("v", S.view);
    if (S.view === "towns") {
      if (S.tYear) p.set("y", S.tYear);
      if (S.cT) p.set("c", S.cT);
    } else if (S.view === "turnout") {
      p.set("c", S.cU); if (S.uE) p.set("y", S.uE); p.set("u", S.uMode);
    } else if (S.view === "ref") {
      p.set("c", S.cR); if (S.rCase) p.set("k", S.rCase); p.set("r", S.rMetric);
    } else if (S.view === "swing") {
      p.set("c", S.cW || NATION); p.set("w", S.wFrom + ">" + S.wTo); p.set("g", S.wGroup); p.set("md", S.wMode);
    } else if (S.view !== "about") {
      p.set("c", cur()); p.set("p", S.party); p.set("m", S.metric); p.set("s", S.mapStat);
      if (S.sel.size !== E.length) p.set("e", [...S.sel].join(","));
    }
    history.replaceState(null, "", "#" + p.toString());
  }

  /* ---------- 計算 ---------- */
  function nationRow(e) {
    const t = { electors: 0, voters: 0, valid: 0, invalid: 0, cands: [] };
    for (const c of COUNTIES) {
      const r = e.counties[c]; if (!r) continue;
      t.electors += r.electors; t.voters += r.voters; t.valid += r.valid; t.invalid += r.invalid;
      t.cands.push(...r.cands.map(x => ({ ...x, district: c })));
    }
    return t;
  }
  function row(e, county) { return county === NATION ? e.__nation : e.counties[county]; }
  function partyVotes(r, members, names = []) {
    let v = 0, any = false; const cs = [];
    for (const c of r.cands) if (members.includes(pc(c)) || names.includes(c.name)) { v += c.votes; any = true; cs.push(c); }
    return any ? { votes: v, cands: cs } : null;
  }
  function value(e, county, partyId = S.party, metric = S.metric) {
    const r = row(e, county); if (!r) return null;
    const p = PARTIES.find(x => x.id === partyId);
    const pv = partyVotes(r, p.members, p.cands); if (!pv) return null;
    const v = metric === "votes" ? pv.votes : metric === "share" ? pv.votes / r.valid * 100 : pv.votes / r.electors * 100;
    return { v, votes: pv.votes, r, cands: pv.cands };
  }
  function selected() {
    const s = E.filter(e => allowed(e) && S.sel.has(e.id));
    return s.length ? s : E.filter(allowed);
  }
  function stats(county) {
    const xs = selected().map(e => ({ e, x: value(e, county) })).filter(d => d.x);
    if (!xs.length) return { min: null, median: null, max: null, n: 0 };
    const lo = xs.reduce((a, b) => b.x.v < a.x.v ? b : a), hi = xs.reduce((a, b) => b.x.v > a.x.v ? b : a);
    return { min: lo.x.v, median: d3.median(xs, d => d.x.v), max: hi.x.v, n: xs.length,
      minAt: { e: lo.e, votes: lo.x.votes }, maxAt: { e: hi.e, votes: hi.x.votes } };
  }
  /** 全國層級：依候選人（或政黨）加總 */
  function aggCands(r) {
    const agg = {};
    r.cands.forEach(k => { const a = agg[k.name] ||= { ...k, votes: 0, district: undefined }; a.votes += k.votes; });
    return Object.values(agg).sort((a, b) => b.votes - a.votes);
  }
  function countyWinner(r) {
    // 縣市合併前（例如臺中縣＋臺中市）各自取最高票者
    const groups = d3.group(r.cands, k => k.district || "");
    const winners = [...groups.values()].map(cs => {
      const s = [...cs].sort((a, b) => b.votes - a.votes);
      const valid = d3.sum(cs, k => k.votes);
      return { k: s[0], margin: (s[0].votes - (s[1] ? s[1].votes : 0)) / valid };
    });
    const byParty = d3.rollup(winners, v => d3.sum(v, w => w.k.votes), w => effParty(w.k));
    const pty = [...byParty].sort((a, b) => b[1] - a[1])[0][0];
    return { party: pty, winners, margin: d3.mean(winners.filter(w => effParty(w.k) === pty), w => w.margin) };
  }
  const lastOf = (type, county) => [...E].reverse().find(e => e.type === type && (!county || row(e, county)));
  function progLine(e, c) {
    const pv = e.provisional; if (!pv || pv.done) return "";
    const pr = c === NATION ? pv.progress : e.counties[c]?.progress;
    return `<div class="prov">⚠ 開票中 ${pr}%（${pv.source}），數字仍會變動</div>`;
  }

  /* ---------- 共用元件 ---------- */
  function pill(label, { checked, role = "radio", onClick, html }) {
    const b = document.createElement("button");
    b.className = "pill"; b.type = "button";
    b.setAttribute("role", role === "radio" ? "radio" : "button");
    if (role === "radio") b.setAttribute("aria-checked", checked ? "true" : "false");
    else b.setAttribute("aria-pressed", checked ? "true" : "false");
    b.innerHTML = html || label; b.onclick = onClick; return b;
  }
  function segInto(el, opts, curV, onPick) {
    el.innerHTML = "";
    opts.forEach(([id, n]) => el.append(pill(n, { checked: curV === id, onClick: () => onPick(id) })));
  }
  const SEAT_ORDER = ["KMT", "NP", "PFP", "NPSU", "INDB", "TPP", "INDW", "IND", "OTH", "INDG", "NPP", "TSP", "TSU", "DPP"];
  const seatName = (code, name) => code === "OTH" ? name : code === "IND" ? (name.includes("未知") ? name : "無黨籍") : PARTY_NAME[code];
  function stackHTML(items, total, half) {
    const segs = [...items].sort((a, b) => SEAT_ORDER.indexOf(a[0]) - SEAT_ORDER.indexOf(b[0]) || b[2] - a[2]);
    return `<div class="stack">` + segs.map(([c, n, k]) => {
      const w = k / total * 100;
      return `<span style="width:${w}%;background:${paint(c)}" data-tip="${seatName(c, n)} ${k} 席（${w.toFixed(1)}%）">${w >= 6 ? k : ""}</span>`;
    }).join("") + (half ? `<i class="half"></i>` : "") + `</div>`;
  }
  function seatTip(root) {
    root.querySelectorAll(".stack span").forEach(sp => {
      sp.onmousemove = ev => {
        const r = sp.closest("[data-label]");
        showTip(ev, `<b>${r ? r.dataset.label : ""}</b><div>${sp.dataset.tip}</div>`);
      };
      sp.onmouseleave = hideTip;
    });
  }
  function seatLegend(lists) {
    const used = new Map();
    lists.forEach(l => l.forEach(([c, n]) => used.set(c, c === "OTH" ? "其他政黨" : seatName(c, n))));
    return `<div class="seat-legend">` + SEAT_ORDER.filter(c => used.has(c)).map(c =>
      `<span><i class="dot" style="background:${paint(c)}"></i>${used.get(c)}</span>`).join("") + `</div>`;
  }
  const candLine = (k, r, extra = "") => `<div class="kline"><span><i class="dot" style="background:${paint(effParty(k))}"></i>${k.name}${extra}</span>` +
    `<b>${fmtPct(k.votes / r.valid)}</b><small>${fmtN(k.votes)}・佔選舉人 ${fmtPct(k.votes / r.electors)}</small></div>`;

  /* ---------- 版面與分頁 ---------- */
  function renderTabs() {
    const t = $("#tabs"); t.innerHTML = "";
    Object.entries(VIEWS).forEach(([id, v]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tab"; b.textContent = v.name;
      if (S.view === id) b.setAttribute("aria-current", "page");
      b.onclick = () => setView(id);
      t.append(b);
    });
  }
  function layout() {
    if (laidOut === S.view) return;
    const main = $("#main"); const want = VIEWS[S.view].layout;
    ALL_COMPS.forEach(k => { $("#c-" + k).hidden = !want.includes(k); });
    want.forEach(k => main.append($("#c-" + k)));
    laidOut = S.view;
    renderEvoControls(); renderEvo(false);
  }

  /* ---------- 中央：全國概況 ---------- */
  function renderCentralKpi() {
    const pres = lastOf("president"), pl = lastOf("party");
    const ly = SEATS && SEATS.legislature[SEATS.legislature.length - 1];
    let h = "";
    if (pres) {
      const r = pres.__nation; const cs = aggCands(r);
      const won = d3.rollup(COUNTIES.filter(c => pres.counties[c]).map(c => countyWinner(pres.counties[c])), v => v.length, w => w.winners[0].k.name);
      h += `<div class="kpi"><div class="k-title">${pres.label}</div>` +
        cs.slice(0, 4).map(k => candLine(k, r, won.get(k.name) ? ` <small class="muted">贏 ${won.get(k.name)} 縣市</small>` : "")).join("") +
        `<div class="k-foot">選舉人 ${fmtN(r.electors)}・投票率 ${fmtPct(r.voters / r.electors)}</div></div>`;
    }
    if (ly) {
      h += `<div class="kpi" data-label="立法院 ${ly.label}"><div class="k-title">立法院 ${ly.label}・${ly.total} 席</div>${stackHTML(ly.national, ly.total, true)}` +
        `<div class="k-list">${ly.national.slice(0, 6).map(([c, n, k]) => `<span><i class="dot" style="background:${paint(c)}"></i>${seatName(c, n)} <b>${k}</b></span>`).join("")}</div>` +
        `<div class="k-foot">區域 ${ly.parts["區域"]}・原住民 ${ly.parts["原住民"]}・不分區 ${ly.parts["不分區"]}</div></div>`;
    }
    if (pl) {
      const r = pl.__nation; const cs = aggCands(r);
      h += `<div class="kpi"><div class="k-title">${pl.label}政黨票</div>` + cs.slice(0, 5).map(k => candLine(k, r, k.elected ? ` <small class="muted">獲席次</small>` : "")).join("") +
        `<div class="k-foot">投票率 ${fmtPct(r.voters / r.electors)}</div></div>`;
    }
    $("#centralKpis").innerHTML = h;
    seatTip($("#centralKpis"));
  }

  /* ---------- 地方：縣市概況 ---------- */
  function renderLocalHead() {
    const c = S.cL;
    $("#localTitle").textContent = c;
    const ch = $("#countyChips"); ch.innerHTML = "";
    COUNTIES.forEach(n => ch.append(pill(n, { checked: n === c, onClick: () => setCounty(n) })));
    let h = "";
    const loc = lastOf("local", c);
    if (loc) {
      const r = row(loc, c); const cs = [...r.cands].sort((a, b) => b.votes - a.votes);
      const ru = rulerOf(loc);
      h += `<div class="kpi"><div class="k-title">${loc.label} 縣市長</div>${progLine(loc, c)}` +
        `<div class="k-foot ruling">中央執政：<i class="dot" style="background:${PARTY_COLOR[ru.party]}"></i>${PARTY_NAME[ru.party]}（${ru.pres}）</div>` +
        cs.slice(0, 3).map(k => candLine(k, r, k.elected ? " ✓" : "")).join("") +
        `<div class="k-foot">選舉人 ${fmtN(r.electors)}・投票率 ${fmtPct(r.voters / r.electors)}</div></div>`;
    }
    const pres = lastOf("president", c);
    if (pres) {
      const r = row(pres, c); const cs = [...r.cands].sort((a, b) => b.votes - a.votes);
      h += `<div class="kpi"><div class="k-title">${pres.label}（${c}）</div>` + cs.slice(0, 3).map(k => candLine(k, r)).join("") +
        `<div class="k-foot">投票率 ${fmtPct(r.voters / r.electors)}</div></div>`;
    }
    const pl = lastOf("party", c);
    if (pl) {
      const r = row(pl, c); const cs = [...r.cands].sort((a, b) => b.votes - a.votes);
      h += `<div class="kpi"><div class="k-title">${pl.label}政黨票（${c}）</div>` + cs.slice(0, 4).map(k => candLine(k, r)).join("") + `</div>`;
    }
    if (SEATS) {
      const cy = [...SEATS.councils].reverse().find(x => x.byCounty[c]);
      const ly = [...SEATS.legislature].reverse().find(x => x.byCounty[c]);
      let s = `<div class="kpi"><div class="k-title">民意代表席次</div>`;
      if (cy) {
        const it = cy.byCounty[c]; const tot = d3.sum(it, k => k[2]);
        s += `<div class="k-sub" data-label="${c}議會 ${cy.label}">${cy.label} 議會・${tot} 席${stackHTML(it, tot, true)}</div>` +
          `<div class="k-list">${it.slice(0, 5).map(([pc, n, k]) => `<span><i class="dot" style="background:${paint(pc)}"></i>${seatName(pc, n)} <b>${k}</b></span>`).join("")}</div>`;
      }
      if (ly) {
        const it = ly.byCounty[c]; const tot = d3.sum(it, k => k[2]);
        s += `<div class="k-sub" data-label="${c}區域立委 ${ly.label}">區域立委 ${ly.label}・${tot} 席${stackHTML(it, tot)}</div>` +
          `<div class="k-list">${it.map(([pc, n, k]) => `<span><i class="dot" style="background:${paint(pc)}"></i>${seatName(pc, n)} <b>${k}</b></span>`).join("")}</div>`;
      }
      h += s + `</div>`;
    }
    $("#localKpis").innerHTML = h;
    seatTip($("#localKpis"));
  }

  /* ---------- 地方：中央期中考 ---------- */
  function renderMidterm() {
    const c = S.cL;
    $("#midTitle").textContent = `中央期中考・${c}`;
    const locs = E.filter(e => e.type === "local").sort((a, b) => a.year - b.year);
    const pres = E.filter(e => e.type === "president");
    const share = (e, cty, pid) => { const r = row(e, cty); if (!r) return null; const pv = partyVotes(r, [pid]); return pv ? pv.votes / r.valid * 100 : 0; };
    const pct = v => v == null ? "—" : v.toFixed(1) + "%";
    const dlt = v => v == null ? "" : `<small class="${v >= 0 ? "up" : "down"}">${v >= 0 ? "▲" : "▼"}${Math.abs(v).toFixed(1)}</small>`;
    let prevSeats = null;
    let h = `<thead><tr><th rowspan="2">地方選舉</th><th rowspan="2">中央執政</th><th colspan="3" class="grp">全國縣市長席次</th>` +
      `<th colspan="2" class="grp">全國得票率（執政黨）</th><th colspan="3" class="grp">${c}</th></tr><tr>` +
      `<th>執政黨</th><th>主要在野</th><th>結果</th><th>縣市長</th><th>vs 前次總統</th><th>當選</th><th>執政黨得票率</th><th>vs 前次總統</th></tr></thead><tbody>`;
    let wins = 0, losses = 0, ties = 0; const winL = [];
    for (const e of locs) {
      const ru = rulerOf(e), rp = ru.party, op = rp === "KMT" ? "DPP" : "KMT";
      const pe = [...pres].filter(p => p.year <= e.year).pop();
      const won = Object.values(e.counties).flatMap(r => r.cands.filter(k => k.elected));
      const tot = won.length;   // 合併前的縣市與隔年直轄市長都算一席
      const nR = won.filter(k => effParty(k) === rp).length, nO = won.filter(k => effParty(k) === op).length;
      const res = nR > nO ? `<span class="badge ok">執政黨勝</span>` : nR < nO ? `<span class="badge no">執政黨敗</span>` : `<span class="badge">平手</span>`;
      if (nR > nO) { wins++; winL.push(`${yr(e)}（${ru.pres}）`); } else if (nR < nO) losses++; else ties++;
      const nat = share(e, NATION, rp), natP = pe ? share(pe, NATION, rp) : null;
      const r = row(e, c);
      const cw = r ? r.cands.find(k => k.elected) : null;
      const cs = r ? share(e, c, rp) : null, csP = pe && row(pe, c) ? share(pe, c, rp) : null;
      const yrs = (e.year + 0.9 - ru.from).toFixed(1).replace(/\.0$/, "");
      const chg = prevSeats && prevSeats.rp === rp ? ` <small class="muted">(${nR - prevSeats.n >= 0 ? "+" : ""}${nR - prevSeats.n})</small>` : "";
      prevSeats = { rp, n: nR };
      h += `<tr${S.cL && e.id === lastOf("local", c)?.id ? ` class="latest"` : ""}><td><b>${e.label}</b></td>` +
        `<td class="ruler"><i class="dot" style="background:${PARTY_COLOR[rp]}"></i>${PARTY_NAME[rp]}・${ru.pres}<br><small class="muted">${ru.term}・就任 ${yrs} 年</small></td>` +
        `<td><b style="color:${PARTY_COLOR[rp]}">${nR}</b> / ${tot}${chg}</td><td><span style="color:${PARTY_COLOR[op]}">${PARTY_NAME[op]} ${nO}</span></td><td>${res}</td>` +
        `<td>${pct(nat)}</td><td>${natP == null ? "—" : `${pct(natP)} ${dlt(nat - natP)}`}</td>` +
        `<td>${cw ? `<i class="dot" style="background:${PARTY_COLOR[effParty(cw)] || PARTY_COLOR.OTH}"></i>${cw.name}` : "—"}</td>` +
        `<td>${r ? (cs ? pct(cs) : `<span class="muted">未提名</span>`) : "—"}</td><td>${cs && csP != null ? `${pct(csP)} ${dlt(cs - csP)}` : "—"}</td></tr>`;
    }
    $("#midTbl").innerHTML = h + "</tbody>";
    $("#midSum").innerHTML = `${locs.length} 次縣市長選舉中，中央執政黨贏得較多縣市長 <b>${wins}</b> 次、輸給主要在野黨 <b>${losses}</b> 次${ties ? `、平手 <b>${ties}</b> 次` : ""}。${winL.length ? `贏的是 ${winL.join("、")}。` : ""}`;
  }

  /* ---------- 地方：政黨實力表 ---------- */
  function renderLocalBase() {
    const c = S.cL;
    $("#localBaseTitle").textContent = `${c}・政黨實力表`;
    const ids = ["KMT", "DPP", "TPP", "WHITE", "BLUE", "GREEN", "NPP", "PFP"];
    const types = ["president", "party", "local"];
    const els = selected();
    const cellOf = (p, x, at) => {
      if (!x) return `<td class="na">—</td>`;
      const bg = scaleFor(p.color, 60)(x.v);
      return `<td style="background:${bg};color:${inkFor(bg)}"><span class="pv">${x.v.toFixed(1)}%</span><span class="vv">${fmtN(x.votes)}・${yr(at)}</span></td>`;
    };
    let h = `<thead><tr><th rowspan="2">政黨</th>` + types.map(t => `<th colspan="3" class="grp">${TYPES[t].mark} ${typeName(t)}</th>`).join("") +
      `</tr><tr>` + types.map(() => `<th class="sum">基本盤</th><th>最高</th><th>最近</th>`).join("") + `</tr></thead><tbody>`;
    let any = false;
    for (const pid of ids) {
      const p = PARTIES.find(x => x.id === pid);
      let cells = "", has = false;
      for (const t of types) {
        const xs = els.filter(e => e.type === t).map(e => ({ e, x: value(e, c, pid, "elec") })).filter(d => d.x);
        if (!xs.length) { cells += `<td class="na sum">—</td><td class="na">—</td><td class="na">—</td>`; continue; }
        has = true;
        const lo = xs.reduce((a, b) => b.x.v < a.x.v ? b : a), hi = xs.reduce((a, b) => b.x.v > a.x.v ? b : a);
        const la = xs[xs.length - 1];
        cells += cellOf(p, lo.x, lo.e).replace("<td", `<td class="sum base"`) + cellOf(p, hi.x, hi.e) + cellOf(p, la.x, la.e);
      }
      if (!has) continue;
      any = true;
      h += `<tr><td><i class="dot" style="background:${p.color}"></i> ${p.name}${p.bloc ? ` <small class="muted">${p.members.map(m => PARTY_NAME[m]).concat(p.cands || []).join("＋")}</small>` : ""}</td>${cells}</tr>`;
    }
    $("#baseTbl").innerHTML = any ? h + "</tbody>" : `<tbody><tr><td>目前篩選沒有資料</td></tr></tbody>`;
  }

  /* ---------- 趨勢圖 ---------- */
  function xPos(e) {
    if (e.type === "local") return e.year + 0.88;
    if (e.year === 2008) return e.type === "party" ? 2008.04 : 2008.22;
    if (e.year >= 2012) return e.year + (e.type === "party" ? 0.14 : 0.04);
    return e.year + 0.22;
  }
  function renderChartCard() {
    const c = cur();
    const cs = $("#countySel");
    const opts = S.view === "local" ? COUNTIES : [NATION, ...COUNTIES];
    cs.innerHTML = opts.map(n => `<option ${c === n ? "selected" : ""}>${n}</option>`).join("");
    cs.onchange = () => setCounty(cs.value);
    const vj = $("#viewJump");
    if (S.view === "central" && c !== NATION) { vj.hidden = false; vj.textContent = `看${c}地方選情 →`; vj.onclick = () => setView("local", c); }
    else if (S.view === "local") { vj.hidden = false; vj.textContent = "← 看全國中央選情"; vj.onclick = () => setView("central", NATION); }
    else vj.hidden = true;
    const modes = CHART_MODES[S.view];
    if (!modes.some(m => m[0] === S.chart[S.view])) S.chart[S.view] = modes[0][0];
    segInto($("#chartOpts"), modes, S.chart[S.view], id => { S.chart[S.view] = id; update(); });
    segInto($("#chartMetric"), [["both", "票數＋比例"], ["elec", "佔選舉人數"], ["share", "得票率"], ["votes", "得票數"]], S.metric, id => { S.metric = id; update(); });
    const mode = S.chart[S.view];
    $("#chartNote").textContent = mode === "all"
      ? "同一政黨的總統、縣市長得票串成同一條線（不含不分區），以點的形狀區分：● 總統　■ 縣市長。灰色虛線「未投票」= 沒去投票的選舉人比例。"
      : `● 總統　◆ 不分區　■ 縣市長。灰色虛線「未投票」= 沒去投票的選舉人比例。`;
    renderChart();
  }
  function renderChart() {
    const el = $("#chart");
    const both = S.metric === "both";
    el.style.height = both ? "540px" : "360px";
    const w = el.clientWidth || 600, h = el.clientHeight || (both ? 540 : 360);
    const c = cur();
    const mode = S.chart[S.view];
    $("#detailTitle").textContent = `${c}・${S.view === "central" ? "中央選舉" : "選舉"}趨勢`;
    const types = mode === "all" ? ["president", "local"] : [mode];
    const els = E.filter(e => types.includes(e.type) && row(e, c)).sort((a, b) => xPos(a) - xPos(b));
    const showIds = S.party === "WHITE" ? ["KMT", "DPP", "WHITE"] : ["KMT", "DPP", "TPP"];
    if (!showIds.includes(S.party)) showIds.push(S.party);
    const series = [];
    for (const pid of showIds) {
      const p = PARTIES.find(x => x.id === pid);
      const pts = els.map(e => ({ e, x: value(e, c, pid, "elec") })).filter(d => d.x)
        .map(d => ({ e: d.e, t: xPos(d.e), elec: d.x.v, share: d.x.votes / d.x.r.valid * 100, votes: d.x.votes }));
      if (pts.length) series.push({ p, pts });
    }
    const abs = els.map(e => { const r = row(e, c); return { e, t: xPos(e), elec: (1 - r.voters / r.electors) * 100, abst: true }; });
    const absSeries = { p: { id: "ABS", name: "未投票", color: cssVar("--muted") }, pts: abs };

    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("*").remove();
    const x0 = 1995.6, x1 = d3.max(E, e => e.year) + 1.2;
    const panels = both
      ? [{ key: "elec", title: "佔選舉人數 %", top: 18, bottom: h * 0.52, abs: true, axis: false },
         { key: "votes", title: "得票數", top: h * 0.52 + 30, bottom: h - 28, abs: false, axis: true }]
      : [{ key: S.metric, title: null, top: 12, bottom: h - 28, abs: S.metric === "elec", axis: true }];
    const ml = (both || S.metric === "votes") ? 60 : 40, mr = 64;
    const x = d3.scaleLinear().domain([x0, x1]).range([ml, w - mr]);
    const ticks = [1996, 2000, 2004, 2008, 2012, 2016, 2020, 2024].concat(E.some(e => e.year === 2026) ? [2026] : []);
    // 背景：中央執政時期
    const bandG = svg.append("g");
    for (const t of TERMS) {
      const a = Math.max(x0, t.from), b = Math.min(x1, t.to);
      if (b <= a) continue;
      const prev = TERMS[TERMS.indexOf(t) - 1];
      const sameAsPrev = prev && prev.pres === t.pres && prev.to > x0;
      bandG.append("rect").attr("x", x(a)).attr("width", x(b) - x(a)).attr("y", 0).attr("height", h - 28)
        .attr("fill", PARTY_COLOR[t.party]).attr("opacity", 0.055);
      if (!sameAsPrev) bandG.append("text").attr("x", x(a) + 4).attr("y", h - 34).attr("font-size", 10)
        .attr("fill", PARTY_COLOR[t.party]).attr("opacity", 0.8).text(`${t.pres}執政`);
    }
    const symOf = t => ({ circle: d3.symbolCircle, diamond: d3.symbolDiamond, square: d3.symbolSquare })[TYPES[t].sym];
    for (const P of panels) {
      const isVotes = P.key === "votes";
      const all = series.concat(P.abs ? [absSeries] : []);
      const ymax = d3.max(all.flatMap(s => s.pts.map(p => p[P.key]))) || 1;
      const y = d3.scaleLinear().domain([0, isVotes ? ymax * 1.08 : Math.min(100, Math.ceil(ymax / 10) * 10)]).nice().range([P.bottom, P.top]);
      const g0 = svg.append("g");
      if (P.title) g0.append("text").attr("x", ml).attr("y", P.top - 6).attr("fill", cssVar("--muted")).attr("font-size", 12).attr("font-weight", 600).text(P.title);
      g0.append("g").selectAll("line").data(y.ticks(isVotes ? 4 : 5)).join("line").attr("class", "grid-line")
        .attr("x1", ml).attr("x2", w - mr).attr("y1", d => y(d)).attr("y2", d => y(d));
      g0.append("g").attr("class", "axis").attr("transform", `translate(${ml},0)`)
        .call(d3.axisLeft(y).ticks(isVotes ? 4 : 5).tickFormat(isVotes ? d3.format("~s") : d => d + "%").tickSize(0)).select(".domain").remove();
      const xa = g0.append("g").attr("class", "axis").attr("transform", `translate(0,${P.bottom})`)
        .call(d3.axisBottom(x).tickValues(ticks).tickFormat(d3.format("d")).tickSizeOuter(0));
      if (!P.axis) xa.selectAll("text").remove();
      const line = d3.line().x(d => x(d.t)).y(d => y(d[P.key]));
      const labels = [];
      for (const s of all) {
        const isSel = s.p.id === S.party, isAbs = s.p.id === "ABS";
        const g = svg.append("g");
        g.append("path").attr("d", line(s.pts)).attr("fill", "none").attr("stroke", s.p.color)
          .attr("stroke-width", isSel ? 2.5 : 1.6).attr("stroke-dasharray", isAbs ? "3 3" : null).attr("opacity", isAbs ? 0.6 : 1);
        const sz = isSel ? 7 : 5.5;
        g.selectAll(".pt").data(s.pts).join("path").attr("class", "pt")
          .attr("fill", s.p.color).attr("stroke", cssVar("--card")).attr("stroke-width", 1.5).attr("opacity", isAbs ? 0.7 : 1)
          .attr("d", d => d3.symbol(symOf(d.e.type), sz * sz * (d.e.type === "party" ? 1.3 : 1.05))())
          .attr("transform", d => `translate(${x(d.t)},${y(d[P.key])})`)
          .on("mousemove", (ev, d) => showTip(ev, d.abst
            ? `<b>${c}｜${d.e.label}</b><div class="row"><span>未投票</span><b>${d.elec.toFixed(1)}%</b></div>`
            : chartTip(d.e, c, s.p.id)))
          .on("mouseleave", hideTip);
        const last = s.pts[s.pts.length - 1];
        if (last) labels.push({ x: x(last.t) + 8, y: y(last[P.key]), s, isSel });
      }
      labels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
      for (const l of labels) svg.append("text").attr("x", l.x).attr("y", l.y).attr("dy", "0.35em")
        .attr("fill", l.s.p.color).attr("font-size", 12).attr("font-weight", l.isSel ? 700 : 500).text(l.s.p.name);
    }
  }
  function chartTip(e, c, pid) {
    const r = row(e, c); const p = PARTIES.find(x => x.id === pid); const x = value(e, c, pid, "elec");
    let h = `<b>${c}｜${e.label}</b>${progLine(e, c)}<div class="row"><span>${p.name}</span><b>${fmtN(x.votes)} 票</b></div>` +
      `<div class="row"><span>佔選舉人數</span><b>${(x.votes / r.electors * 100).toFixed(1)}%</b></div>` +
      `<div class="row"><span>得票率</span><b>${(x.votes / r.valid * 100).toFixed(1)}%</b></div>`;
    if (c !== NATION) h += `<div class="muted">${x.cands.map(k => k.name + (k.district ? `（${k.district}）` : "")).join("、")}</div>`;
    return h;
  }

  /* ---------- 各縣市比較：篩選＋地圖＋熱度表 ---------- */
  function renderControls() {
    const ps = $("#partySeg"); ps.innerHTML = "";
    PARTIES.forEach(p => ps.append(pill(p.name, {
      checked: S.party === p.id, html: `<span class="dot" style="background:${p.color}"></span>${p.name}`,
      onClick: () => { S.party = p.id; update(); },
    })));
    segInto($("#metricSeg"), METRICS.map(m => [m.id, m.name]), S.metric, id => { S.metric = id; update(); });
    const pr = $("#presets"); pr.innerHTML = "";
    const avail = E.filter(allowed);
    PRESETS.filter(p => !p.views || p.views.includes(S.view)).forEach(p => {
      const ids = avail.filter(p.f).map(e => e.id);
      const selIds = selected().map(e => e.id);
      const on = ids.length === selIds.length && ids.every(id => selIds.includes(id));
      const b = pill(p.name, { role: "button", checked: on, onClick: () => {
        const keep = E.filter(e => !allowed(e) && S.sel.has(e.id)).map(e => e.id);
        S.sel = new Set(keep.concat(ids)); update();
      } });
      b.classList.add("ghost"); pr.append(b);
    });
    const ch = $("#elecChips"); ch.innerHTML = "";
    avail.forEach(e => ch.append(pill(e.label, {
      role: "button", checked: S.sel.has(e.id),
      html: `<span class="${TYPES[e.type].cls}" style="background:currentColor;opacity:.55"></span>${e.label}`,
      onClick: () => {
        if (S.sel.has(e.id)) { if (selected().length > 1) S.sel.delete(e.id); } else S.sel.add(e.id);
        update();
      },
    })));
    const ms2 = $("#mapStat");
    if (!["min", "median", "max"].includes(S.mapStat) && !avail.some(e => e.id === S.mapStat)) S.mapStat = "min";
    const opts = [["min", "基本盤（最低）"], ["median", "中位數"], ["max", "最高"]].concat(avail.map(e => [e.id, e.label]));
    ms2.innerHTML = opts.map(([v, n]) => `<option value="${v}" ${S.mapStat === v ? "selected" : ""}>${n}</option>`).join("");
    ms2.onchange = () => { S.mapStat = ms2.value; update(); };
  }
  function renderTable() {
    const els = selected();
    const p = party();
    $("#tableTitle").textContent = `各縣市比較・${p.name}（${S.view === "central" ? "中央選舉" : "中央＋地方選舉"}）`;
    const rows = [NATION, ...COUNTIES].map((c, i) => ({ c, i, cells: els.map(e => value(e, c)), st: stats(c) }));
    const allV = rows.filter(r => r.c !== NATION).flatMap(r => r.cells.filter(Boolean).map(x => x.v));
    const maxV = S.metric === "votes" ? d3.max(allV) : Math.max(d3.max(allV) || 0, 10);
    const col = colorScale(maxV);
    const { key, asc } = S.sort;
    const body = rows.filter(r => r.c !== NATION);
    const getK = r => key === "__order" ? r.i : key === "__name" ? r.c
      : ["min", "median", "max"].includes(key) ? r.st[key]
      : (r.cells[els.findIndex(e => e.id === key)] || {}).v;
    body.sort((a, b) => {
      const x = getK(a), y = getK(b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
    });
    const ordered = [rows[0], ...body];
    const th = (k, html, cls = "") => {
      const s = S.sort.key === k ? ` sorted${S.sort.asc ? " asc" : ""}` : "";
      const m = S.mapStat === k ? " mapcol" : "";
      return `<th data-k="${k}" class="${cls}${s}${m}">${html}</th>`;
    };
    let h = "<thead><tr>" + th("__name", "縣市");
    els.forEach(e => {
      h += th(e.id, `<span class="yr">${yr(e)}</span><span class="ty"><span class="${TYPES[e.type].cls}" style="background:currentColor"></span>${typeName(e.type)}</span>`);
    });
    h += th("min", "基本盤<br><span class='ty'>最低</span>", "sum") + th("median", "中位數") + th("max", "最高") + "</tr></thead><tbody>";
    const c0 = cur();
    for (const r of ordered) {
      const cls = (r.c === NATION ? "nation " : "") + (r.c === c0 ? "sel" : "");
      h += `<tr class="${cls}" data-c="${r.c}"><td>${r.c}</td>`;
      r.cells.forEach((x, j) => {
        if (!x) { h += `<td class="cell na" data-e="${els[j].id}">—</td>`; return; }
        const bg = r.c === NATION && S.metric === "votes" ? null : col(x.v);
        const st = bg ? `background:${bg};color:${inkFor(bg)}` : "";
        const inner = S.metric === "both" ? `<span class="pv">${x.v.toFixed(1)}%</span><span class="vv">${fmtN(x.votes)}</span>` : fmt(x.v);
        h += `<td class="cell" style="${st}" data-e="${els[j].id}">${inner}</td>`;
      });
      const sc = v => { if (v == null || (r.c === NATION && S.metric === "votes")) return ""; const bg = col(v); return `background:${bg};color:${inkFor(bg)}`; };
      const sv = (v, at) => v == null ? "—" : S.metric !== "both" ? fmt(v)
        : `<span class="pv">${v.toFixed(1)}%</span>` + (at ? `<span class="vv">${fmtN(at.votes)}・${yr(at.e)}${typeName(at.e.type)}</span>` : "");
      h += `<td class="sum base" style="${sc(r.st.min)}">${sv(r.st.min, r.st.minAt)}</td><td style="${sc(r.st.median)}">${sv(r.st.median)}</td><td style="${sc(r.st.max)}">${sv(r.st.max, r.st.maxAt)}</td></tr>`;
    }
    const t = $("#tbl"); t.innerHTML = h + "</tbody>";
    t.querySelectorAll("th").forEach(el => el.onclick = () => {
      const k = el.dataset.k;
      if (S.sort.key === k) S.sort.asc = !S.sort.asc; else S.sort = { key: k, asc: k === "__name" };
      if (k !== "__name") S.mapStat = k;
      update();
    });
    t.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => setCounty(tr.dataset.c));
    t.querySelectorAll("td.cell").forEach(td => {
      td.onmousemove = ev => showTip(ev, cellTip(E.find(x => x.id === td.dataset.e), td.parentElement.dataset.c));
      td.onmouseleave = hideTip;
    });
    $("#tableNote").textContent = `顏色深淺：0 → ${fmt(maxV)}。「—」= 該黨在此次選舉未提名候選人，不列入基本盤計算。` +
      (p.bloc ? ` ${p.name} = ${p.members.map(m => PARTY_NAME[m]).concat(p.cands || []).join("＋")}。` : "");
  }
  function cellTip(e, c) {
    const r = row(e, c); const p = party();
    const x = value(e, c, S.party, "elec");
    let h = `<b>${c}｜${e.label}</b><div class="muted">選舉人數 ${fmtN(r.electors)}・投票率 ${fmtPct(r.voters / r.electors)}</div>` + progLine(e, c);
    if (!x) return h + `<div>${p.name}未提名</div>`;
    h += `<div class="row"><span>${p.name}得票</span><b>${fmtN(x.votes)}</b></div>` +
      `<div class="row"><span>佔選舉人數</span><b>${(x.votes / r.electors * 100).toFixed(1)}%</b></div>` +
      `<div class="row"><span>得票率</span><b>${(x.votes / r.valid * 100).toFixed(1)}%</b></div>`;
    if (c !== NATION) h += `<div class="muted" style="margin-top:4px">${x.cands.map(k => k.name + (k.district ? `（${k.district}）` : "") + (k.elected ? " ✓" : "")).join("、")}</div>`;
    return h;
  }
  function mapValue(c) {
    if (["min", "median", "max"].includes(S.mapStat)) return stats(c)[S.mapStat];
    const e = E.find(x => x.id === S.mapStat); const x = e && value(e, c); return x ? x.v : null;
  }
  function geo(w, h, top = 6) {
    const feats = topojson.feature(topo, topo.objects.counties).features;
    const OUTER = { "09007": "連江縣", "09020": "金門縣" };
    const mainF = feats.filter(f => !OUTER[f.properties.COUNTYCODE]);
    const iw = Math.min(104, w * 0.23), ih = Math.min(80, h * 0.16);
    const boxes = { "09007": [6, 6, iw, ih], "09020": [6, 12 + ih, iw, ih] };
    const proj = d3.geoMercator().fitExtent([[iw * 0.58, top], [w - 6, h - 6]], { type: "FeatureCollection", features: mainF });
    const paths = { main: d3.geoPath(proj) };
    for (const [code, [bx, by, bw, bh]] of Object.entries(boxes)) {
      const f = feats.find(x => x.properties.COUNTYCODE === code);
      paths[code] = d3.geoPath(d3.geoMercator().fitExtent([[bx + 8, by + 16], [bx + bw - 8, by + bh - 6]], f));
    }
    const pathOf = d => paths[d.properties.COUNTYCODE] || paths.main;
    const path = d => pathOf(d)(d);
    path.centroid = d => pathOf(d).centroid(d);
    return { feats, boxes, OUTER, path };
  }
  function drawInsets(svg, G) {
    svg.selectAll("rect.inset").data(Object.entries(G.boxes)).join("rect").attr("class", "inset")
      .attr("x", d => d[1][0]).attr("y", d => d[1][1]).attr("width", d => d[1][2]).attr("height", d => d[1][3]).attr("rx", 6);
    svg.selectAll("text.inset-l").data(Object.entries(G.boxes)).join("text").attr("class", "inset-l")
      .attr("x", d => d[1][0] + 6).attr("y", d => d[1][1] + 12).text(d => G.OUTER[d[0]]);
  }
  function renderMap() {
    const el = $("#map");
    const w = el.clientWidth || 400, h = el.clientHeight || 460;
    const G = geo(w, h);
    const vals = COUNTIES.map(mapValue).filter(v => v != null);
    const maxV = S.metric === "votes" ? d3.max(vals) : Math.max(d3.max(vals) || 0, 10);
    const col = colorScale(maxV);
    const p = party();
    const statName = { min: "基本盤（最低）", median: "中位數", max: "最高" }[S.mapStat] || E.find(e => e.id === S.mapStat)?.label;
    $("#mapTitle").textContent = `${p.name}・${statName}`;
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    drawInsets(svg, G);
    const c0 = cur();
    svg.selectAll("path.county").data(G.feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", d => "county" + (norm(d.properties.COUNTYNAME) === c0 ? " sel" : ""))
      .attr("d", G.path)
      .attr("fill", d => col(mapValue(norm(d.properties.COUNTYNAME))) || cssVar("--empty"))
      .on("mousemove", (ev, d) => {
        const c = norm(d.properties.COUNTYNAME); const st = stats(c); const v = mapValue(c);
        const at = S.mapStat === "min" ? st.minAt : S.mapStat === "max" ? st.maxAt : null;
        const ex = E.find(x => x.id === S.mapStat); const xv = ex && value(ex, c);
        const votesLine = at ? `<div class="row"><span>得票數</span><b>${fmtN(at.votes)}</b></div><div class="muted">出現在 ${at.e.label}</div>`
          : xv ? `<div class="row"><span>得票數</span><b>${fmtN(xv.votes)}</b></div>` : "";
        showTip(ev, `<b>${c}</b><div class="row"><span>${statName}</span><b>${fmt(v)}${isPctMetric() ? "%" : ""}</b></div>` + votesLine +
          `<div class="muted">基本盤 ${fmt(st.min)}・中位 ${fmt(st.median)}・最高 ${fmt(st.max)}（${st.n} 次）</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => setCounty(norm(d.properties.COUNTYNAME)));
    svg.selectAll("path.county.sel").raise();
    const lbl = G.feats.filter(f => mapValue(norm(f.properties.COUNTYNAME)) != null);
    svg.selectAll("text.val").data(lbl, d => d.properties.COUNTYCODE).join("text").attr("class", "val")
      .attr("x", d => G.path.centroid(d)[0]).attr("y", d => G.path.centroid(d)[1])
      .attr("text-anchor", "middle").attr("dy", "0.35em")
      .text(d => S.metric === "votes" ? "" : fmt(mapValue(norm(d.properties.COUNTYNAME))));
    $("#legend").innerHTML = `<span>0</span><span class="bar" style="background:linear-gradient(90deg,${col(0)},${col(maxV / 2)},${col(maxV)})"></span><span>${fmt(maxV)}</span>` +
      `<span>${METRICS.find(m => m.id === S.metric).name}・${selected().length} 次選舉</span>`;
  }

  /* ---------- 候選人明細 ---------- */
  function renderCands() {
    const c = cur();
    $("#candTitle").textContent = `${c}・候選人明細`;
    const els = E.filter(allowed).sort((a, b) => b.year - a.year || TYPES[a.type].rank - TYPES[b.type].rank);
    let h = `<thead><tr><th>選舉</th><th>候選人／政黨</th><th>政黨</th><th class="num">得票數</th><th class="num">得票率</th><th class="num">佔選舉人數</th><th></th></tr></thead><tbody>`;
    for (const e of els) {
      const r = row(e, c); if (!r) continue;
      if (c === NATION && e.type === "local") continue;
      let cands = c === NATION ? aggCands(r) : [...r.cands];
      if (e.type === "party") cands = cands.filter(k => k.votes / r.valid >= 0.01 || k.elected);
      const maxVotes = d3.max(cands, k => k.votes);
      cands.forEach((k, i) => {
        h += `<tr>`;
        if (i === 0) h += `<td rowspan="${cands.length}" style="vertical-align:top"><b>${e.label}</b><br><span class="hint">選舉人 ${fmtN(r.electors)}<br>投票率 ${fmtPct(r.voters / r.electors)}</span>${progLine(e, c)}</td>`;
        h += `<td class="${k.elected ? "win" : ""}">${k.name}${k.district && c !== NATION ? ` <span class="hint">${k.district}</span>` : ""}</td>` +
          `<td><span class="dot" style="background:${paint(pc(k))}"></span> ${pName(k)}${leanHint(k)}</td>` +
          `<td class="num">${fmtN(k.votes)}</td><td class="num">${fmtPct(k.votes / r.valid)}</td><td class="num">${fmtPct(k.votes / r.electors)}</td>` +
          `<td><span class="bar" style="width:${Math.round(k.votes / maxVotes * 80)}px;background:${paint(pc(k))}"></span>${k.elected ? (e.type === "party" ? " 獲席次" : " 當選") : ""}</td></tr>`;
      });
    }
    $("#candTbl").innerHTML = h + "</tbody>";
  }

  /* ---------- 選舉結果演變 ---------- */
  const EVO = { t: { central: "president", local: "local" }, idx: -1, timer: null };
  function evoList() {
    const m = EVO.t[S.view] || "president";
    const types = m === "all" ? ["president", "local"] : [m];
    return E.filter(e => types.includes(e.type));
  }
  function renderEvoControls() {
    if (!EVO_MODES[S.view]) return;
    const list = evoList();
    $("#evoTitle").textContent = S.view === "central" ? "中央選舉結果演變" : "縣市長選舉結果演變";
    segInto($("#evoType"), EVO_MODES[S.view], EVO.t[S.view], id => {
      const cur0 = evoList()[EVO.idx]; EVO.t[S.view] = id;
      const nl = evoList(); const j = cur0 ? nl.findIndex(e => e.year >= cur0.year) : -1;
      EVO.idx = j < 0 ? nl.length - 1 : j; renderEvoControls(); renderEvo(false);
    });
    const sl = $("#evoSlider"); sl.max = list.length - 1;
    if (EVO.idx < 0 || EVO.idx >= list.length) EVO.idx = list.length - 1;
    sl.value = EVO.idx;
    sl.oninput = () => { stopEvo(); EVO.idx = +sl.value; renderEvo(true); };
    $("#evoTicks").innerHTML = list.map((e, i) => `<span style="left:${list.length > 1 ? i / (list.length - 1) * 100 : 0}%;${i === 0 ? "transform:none" : ""}">${e.year}${TYPES[e.type].mark}${e.type === "local" ? `<i class="rbar" style="background:${PARTY_COLOR[rulerOf(e).party]}" title="中央執政：${PARTY_NAME[rulerOf(e).party]}"></i>` : ""}</span>`).join("");
    $("#evoPlay").onclick = () => EVO.timer ? stopEvo() : playEvo();
  }
  function playEvo() {
    if (EVO.idx >= evoList().length - 1) { EVO.idx = 0; renderEvo(true); }
    $("#evoPlay").textContent = "❚❚ 暫停";
    EVO.timer = setInterval(() => {
      if (EVO.idx >= evoList().length - 1) return stopEvo();
      EVO.idx++; renderEvo(true);
    }, 1700);
  }
  function stopEvo() { clearInterval(EVO.timer); EVO.timer = null; const b = $("#evoPlay"); if (b) b.textContent = "▶ 播放"; }
  function renderEvo(animate) {
    if (!VIEWS[S.view].layout.includes("evo")) return;
    const list = evoList(); const e = list[EVO.idx]; if (!e) return;
    $("#evoSlider").value = EVO.idx;
    const el = $("#evoMap"); const w = el.clientWidth || 500, h = el.clientHeight || 520;
    const G = geo(w, h, 50);
    const lo = cssVar("--empty") || "#f0efea";
    const win = {}; for (const c of COUNTIES) if (e.counties[c]) win[c] = countyWinner(e.counties[c]);
    const fillOf = c => {
      const wv = win[c]; if (!wv) return lo;
      if (isLeanInd(wv.party)) return svgPaint(wv.party);
      return d3.interpolateLab(lo, PARTY_COLOR[wv.party] || PARTY_COLOR.OTH)(0.35 + Math.min(wv.margin / 0.4, 1) * 0.65);
    };
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    drawInsets(svg, G);
    const c0 = cur();
    const paths = svg.selectAll("path.county").data(G.feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", d => "county" + (norm(d.properties.COUNTYNAME) === c0 ? " sel" : "")).attr("d", G.path)
      .on("mousemove", (ev, d) => {
        const c = norm(d.properties.COUNTYNAME); const r = e.counties[c]; const wv = win[c]; if (!r) return;
        let t = `<b>${c}｜${e.label}</b><div class="muted">投票率 ${fmtPct(r.voters / r.electors)}</div>` + progLine(e, c);
        t += [...r.cands].sort((a, b) => b.votes - a.votes).slice(0, 4).map(k =>
          `<div class="row"><span><span class="dot" style="background:${paint(effParty(k))}"></span> ${k.name}${k.district ? `（${k.district}）` : ""}</span><b>${(k.votes / r.electors * 100).toFixed(1)}%・${fmtN(k.votes)}</b></div>`).join("");
        if (wv.winners.length > 1) t += `<div class="muted">合併前兩縣市分別計算</div>`;
        showTip(ev, t + `<div class="muted">數字＝佔選舉人數・得票數。點擊切換縣市</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => setCounty(norm(d.properties.COUNTYNAME)));
    if (animate) paths.transition().duration(650).attrTween("fill", function (d) {
      const a = this.getAttribute("fill") || lo, b = fillOf(norm(d.properties.COUNTYNAME));
      return a.startsWith("url") || b.startsWith("url") ? t => (t < 0.5 ? a : b) : d3.interpolateLab(a, b);
    });
    else paths.attr("fill", d => fillOf(norm(d.properties.COUNTYNAME)));
    svg.selectAll("path.county.sel").raise();
    $("#evoLabel").innerHTML = `<div class="big">${yr(e)}</div><div class="sub">${typeName(e.type)}${e.type === "party" ? "政黨票" : "選舉"}</div>` +
      (e.provisional && !e.provisional.done ? `<div class="sub prov">開票中 ${e.provisional.progress}%・公視即時</div>` : "");
    const tally = d3.rollup(Object.values(win), v => v.length, w => w.party);
    const order = ["KMT", "DPP", "TPP", "PFP", "NP", "NPSU", "TSU", "INDB", "INDG", "INDW", "IND", "OTH"];
    const ru = e.type === "local" ? rulerOf(e) : null, rp = ru && ru.party;
    const rb = $("#evoRuling"); rb.hidden = !ru;
    if (ru) {
      rb.style.borderColor = PARTY_COLOR[rp];
      rb.innerHTML = `<span class="lbl">當時中央執政</span><b style="color:${PARTY_COLOR[rp]}">${PARTY_NAME[rp]}・${ru.pres}</b>` +
        `<small>${ru.term}・就任 ${(e.year + 0.9 - ru.from).toFixed(1).replace(/\.0$/, "")} 年</small>`;
    }
    const rTag = p => p === rp ? `<small class="rtag" style="background:${PARTY_COLOR[p]}" title="中央執政黨">執政</small>` : "";
    $("#evoTally").innerHTML = order.filter(p => tally.get(p)).map(p => [p, tally.get(p)]).map(([p, n]) =>
      `<div class="tally-row"><span><span class="dot" style="background:${paint(p)}"></span> ${p.startsWith("IND") ? indName(p) : PARTY_NAME[p]}${rTag(p)}</span>` +
      `<span class="track"><span class="fill" style="display:block;width:${n / COUNTIES.length * 100}%;background:${paint(p)}"></span></span><span class="n">${n} <small>/ ${COUNTIES.length}</small></span></div>`).join("");
    const nat = e.__nation;
    const byP = d3.rollups(nat.cands, v => d3.sum(v, k => k.votes), k => effParty(k)).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const mx = byP[0][1];
    $("#evoVotes").innerHTML = byP.map(([p, v]) => `<div class="tally-row"><span><span class="dot" style="background:${paint(p)}"></span> ${p.startsWith("IND") ? indName(p) : PARTY_NAME[p]}${rTag(p)}</span>` +
      `<span class="track"><span class="fill" style="display:block;width:${v / mx * 100}%;background:${paint(p)}"></span></span><span class="n">${(v / nat.electors * 100).toFixed(1)}%</span></div>` +
      `<div class="note" style="margin:-4px 0 8px 84px">${fmtN(v)} 票</div>`).join("") +
      `<p class="note">%＝佔全國選舉人數（${fmtN(nat.electors)}）</p>`;
  }

  /* ---------- 席次 ---------- */
  function renderSeats() {
    if (!SEATS) return;
    const main = $("#seatMain"), det = $("#seatDetail"), ys = $("#seatYears"), bs = $("#seatBody");
    ys.innerHTML = ""; bs.innerHTML = ""; det.innerHTML = "";
    if (S.view === "central") {
      $("#seatTitle").textContent = "立法院席次";
      let h = seatLegend(SEATS.legislature.map(x => x.national));
      const sel = S.seatLy || SEATS.legislature[SEATS.legislature.length - 1].id;
      for (const y of SEATS.legislature) {
        h += `<div class="seat-row clickable ${sel === y.id ? "on" : ""}" data-y="${y.id}" data-label="立法院 ${y.label}"><span class="seat-name">${y.label}${y.note ? " <small>*</small>" : ""}</span>${stackHTML(y.national, y.total, true)}<span class="seat-total">${y.total}</span></div>`;
      }
      main.innerHTML = h;
      main.querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => { S.seatLy = r.dataset.y; renderSeats(); });
      const y = SEATS.legislature.find(x => x.id === sel); const p = y.parts;
      let d = `<h3>${y.label} 各縣市區域立委</h3><p class="note" style="margin:-4px 0 8px">區域 ${p["區域"]} 席・原住民 ${p["原住民"]} 席${p["不分區"] ? `・不分區 ${p["不分區"]} 席` : ""}（原住民與不分區為全國選區，不列入縣市）。點縣市看地方選情。</p><div class="seat-grid">`;
      for (const c of COUNTIES) {
        const it = y.byCounty[c]; if (!it) continue;
        const tot = d3.sum(it, k => k[2]);
        d += `<div class="seat-row clickable" data-c="${c}" data-label="${c} ${y.label}"><span class="seat-name">${c}</span>${stackHTML(it, tot)}<span class="seat-total">${tot}</span></div>`;
      }
      det.innerHTML = d + "</div>";
      det.querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => setView("local", r.dataset.c));
      $("#seatNote").textContent = "點選屆次看各縣市區域立委。虛線為過半門檻。＊1995–2004 年資料庫未收錄全國不分區及僑選席次，該幾屆僅含區域＋原住民席次。";
    } else {
      const c = S.cL;
      $("#seatTitle").textContent = "議會／立委席次";
      segInto(bs, [["county", `${c}歷屆`], ["compare", "各縣市議會比較"]], S.seatTab, id => { S.seatTab = id; renderSeats(); });
      if (S.seatTab === "county") {
        let h = seatLegend(SEATS.councils.map(x => x.byCounty[c] || []).concat(SEATS.legislature.map(x => x.byCounty[c] || [])));
        h += `<h3>${c}議會</h3>`;
        for (const x of SEATS.councils) {
          const it = x.byCounty[c]; if (!it) continue;
          const tot = d3.sum(it, k => k[2]);
          h += `<div class="seat-row" data-label="${c}議會 ${x.label}"><span class="seat-name">${x.label}</span>${stackHTML(it, tot, true)}<span class="seat-total">${tot}</span></div>`;
        }
        h += `<h3 style="margin-top:16px">${c}區域立委</h3>`;
        for (const y of SEATS.legislature) {
          const it = y.byCounty[c]; if (!it) continue;
          const tot = d3.sum(it, k => k[2]);
          h += `<div class="seat-row" data-label="${c}區域立委 ${y.label}"><span class="seat-name">${y.label}</span>${stackHTML(it, tot)}<span class="seat-total">${tot}</span></div>`;
        }
        main.innerHTML = h;
        $("#seatNote").textContent = "議會每列以總席次為 100%，虛線為過半門檻。2010 年前合併的縣市為原縣、市議會加總。區域立委不含原住民及不分區席次。";
      } else {
        const cid = S.seatCouncil || SEATS.councils[SEATS.councils.length - 1].id;
        SEATS.councils.forEach(cy => ys.append(pill(cy.label, { checked: cid === cy.id, onClick: () => { S.seatCouncil = cy.id; renderSeats(); } })));
        const cy = SEATS.councils.find(x => x.id === cid);
        let h = seatLegend([cy.national]);
        h += `<div class="seat-row nation" data-label="全國議員 ${cy.label}"><span class="seat-name">全國合計</span>${stackHTML(cy.national, cy.total)}<span class="seat-total">${cy.total}</span></div>`;
        for (const n of COUNTIES) {
          const it = cy.byCounty[n]; if (!it) continue;
          const tot = d3.sum(it, x => x[2]);
          h += `<div class="seat-row clickable ${c === n ? "on" : ""}" data-c="${n}" data-label="${n}議會 ${cy.label}"><span class="seat-name">${n}</span>${stackHTML(it, tot, true)}<span class="seat-total">${tot}</span></div>`;
        }
        main.innerHTML = h;
        main.querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => { S.seatTab = "county"; setCounty(r.dataset.c); });
        $("#seatNote").textContent = "每列以該議會總席次為 100%；虛線為過半門檻。點縣市切換。";
      }
    }
    seatTip(main); seatTip(det);
  }

  /* ---------- 鄉鎮市長 ---------- */
  const townBase = n => norm(n).replace(/[市鎮鄉區]$/, "");
  const townKey = (c, t) => norm(c) + "|" + townBase(t);
  function townWinner(t) {
    const s = [...t.cands].sort((a, b) => b.votes - a.votes);
    const w = s.find(k => k.elected) || s[0];
    const second = s.find(k => k !== w);
    const valid = t.valid || d3.sum(s, k => k.votes);
    return { k: w, second, margin: second ? (w.votes - second.votes) / valid : 1, share: w.votes / valid, valid };
  }
  const tParty = k => pc(k);
  const tPartyName = k => k.party === "OTH" ? k.partyName : pc(k) === "IND" ? "無黨籍（未知）" : PARTY_NAME[pc(k)];
  const townColor = (w, lo) => isLeanInd(tParty(w.k)) ? svgPaint(tParty(w.k))
    : d3.interpolateLab(lo, PARTY_COLOR[tParty(w.k)] || PARTY_COLOR.OTH)(0.35 + Math.min(w.margin / 0.4, 1) * 0.65);
  const townCss = (w, lo) => isLeanInd(tParty(w.k)) ? paint(tParty(w.k)) : townColor(w, lo);
  const TOWN_ORDER = ["KMT", "PFP", "NP", "NPSU", "INDB", "TPP", "INDW", "IND", "OTH", "INDG", "NPP", "TSU", "DPP"];
  function tallyTowns(list) {
    const m = d3.rollup(list, v => v.length, t => pc(townWinner(t).k));
    const oth = new Map();
    list.forEach(t => { const k = townWinner(t).k; if (k.party === "OTH") oth.set(k.partyName, (oth.get(k.partyName) || 0) + 1); });
    return TOWN_ORDER.filter(p => m.get(p)).flatMap(p => p === "OTH" ? [...oth].map(([n, k]) => ["OTH", n, k]) : [[p, p.startsWith("IND") ? indName(p) : PARTY_NAME[p], m.get(p)]]);
  }
  function loadTowns() {
    if (TOWNS || townsLoading) return;
    townsLoading = true;
    Promise.all([fetch("data/towns.json").then(r => r.json()), fetch("data/towns-10t.json").then(r => r.json())])
      .then(([d, t]) => {
        TOWNS = d.elections; townTopo = t;
        TOWNS.forEach(e => { e.__by = new Map(e.towns.map(x => [townKey(x.county, x.town), x])); });
        if (!S.tYear || !TOWNS.some(e => e.id === S.tYear)) S.tYear = TOWNS[TOWNS.length - 1].id;
        update();
      })
      .catch(err => { $("#townKpis").innerHTML = `<p>資料載入失敗：${err}</p>`; });
  }
  function townElection() { return TOWNS.find(e => e.id === S.tYear) || TOWNS[TOWNS.length - 1]; }
  function renderTownsHead() {
    if (!TOWNS) { $("#townKpis").innerHTML = `<p class="note">載入中…</p>`; loadTowns(); return; }
    const e = townElection();
    const ys = $("#townYears"); ys.innerHTML = "";
    TOWNS.forEach(x => ys.append(pill(x.label, { checked: x.id === e.id, onClick: () => { S.tYear = x.id; update(); } })));
    const tl = tallyTowns(e.towns); const n = e.towns.length;
    const electors = d3.sum(e.towns, t => t.electors), voters = d3.sum(e.towns, t => t.voters);
    const close = e.towns.filter(t => townWinner(t).second && townWinner(t).margin < 0.05).length;
    const solo = e.towns.filter(t => t.cands.length === 1).length;
    const ncand = d3.sum(e.towns, t => t.cands.length);
    let h = `<div class="kpi" data-label="${e.label} 鄉鎮市長"><div class="k-title">${e.label} 各黨當選鄉鎮數・共 ${n}</div>${stackHTML(tl, n, true)}` +
      `<div class="k-list">${tl.map(([c, nm, k]) => `<span><i class="dot" style="background:${paint(c)}"></i>${nm} <b>${k}</b></span>`).join("")}</div>` +
      `<div class="k-foot">選舉人 ${fmtN(electors)}・投票率 ${fmtPct(voters / electors)}</div></div>`;
    h += `<div class="kpi"><div class="k-title">選情指標</div>` +
      `<div class="kline small"><span>候選人數</span><b>${ncand}</b></div>` +
      `<div class="kline small"><span>同額競選（只有 1 人）</span><b>${solo}</b></div>` +
      `<div class="kline small"><span>差距 5% 以內的激戰</span><b>${close}</b></div>` +
      `<div class="kline small"><span>平均每鄉鎮候選人</span><b>${(ncand / n).toFixed(1)}</b></div></div>`;
    h += `<div class="kpi yr-rows"><div class="k-title">歷屆變化（點選切換）</div>` + TOWNS.map(x => {
      const t2 = tallyTowns(x.towns);
      return `<div class="seat-row ${x.id === e.id ? "on" : ""}" data-y="${x.id}" data-label="${x.label} 鄉鎮市長"><span class="seat-name">${x.label}</span>${stackHTML(t2, x.towns.length)}<span class="seat-total">${x.towns.length}</span></div>`;
    }).join("") + `</div>`;
    $("#townKpis").innerHTML = h;
    $("#townKpis").querySelectorAll(".yr-rows .seat-row").forEach(r => r.onclick = () => { S.tYear = r.dataset.y; update(); });
    seatTip($("#townKpis"));
  }
  function townTip(e, t) {
    const w = townWinner(t);
    return `<b>${t.county}${t.town}｜${e.label}</b><div class="muted">選舉人 ${fmtN(t.electors)}・投票率 ${fmtPct(t.voters / t.electors)}</div>` +
      [...t.cands].sort((a, b) => b.votes - a.votes).slice(0, 4).map(k =>
        `<div class="row"><span><span class="dot" style="background:${paint(pc(k))}"></span> ${k.name}${k.elected ? " ✓" : ""} <span class="muted">${tPartyName(k)}</span></span><b>${fmtPct(k.votes / w.valid)}</b></div>` +
        (k.leanBy ? `<div class="muted" style="padding-left:16px;font-size:11px">${k.leanBy}</div>` : "")).join("") +
      (w.second ? `<div class="muted">差距 ${fmtPct(w.margin)}・${fmtN(w.k.votes - w.second.votes)} 票</div>` : `<div class="muted">同額競選</div>`);
  }
  function renderTownsMap() {
    if (!TOWNS) return;
    const e = townElection();
    $("#townMapTitle").textContent = `${e.label} 鄉鎮版圖`;
    const el = $("#townMap"); const w = el.clientWidth || 500, h = el.clientHeight || 580;
    const feats = topojson.feature(townTopo, townTopo.objects.towns).features;
    const OUTER = { "09007": "連江縣", "09020": "金門縣" };
    const iw = Math.min(104, w * 0.23), ih = Math.min(80, h * 0.16);
    const boxes = { "09007": [6, 6, iw, ih], "09020": [6, 12 + ih, iw, ih] };
    const mainF = feats.filter(f => !OUTER[f.properties.COUNTYCODE]);
    const paths = { main: d3.geoPath(d3.geoMercator().fitExtent([[iw * 0.58, 6], [w - 6, h - 6]], { type: "FeatureCollection", features: mainF })) };
    for (const [code, [bx, by, bw, bh]] of Object.entries(boxes)) {
      const fc = { type: "FeatureCollection", features: feats.filter(f => f.properties.COUNTYCODE === code) };
      paths[code] = d3.geoPath(d3.geoMercator().fitExtent([[bx + 8, by + 16], [bx + bw - 8, by + bh - 6]], fc));
    }
    const pathOf = d => paths[d.properties.COUNTYCODE] || paths.main;
    const lo = cssVar("--empty") || "#eee";
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    drawInsets(svg, { boxes, OUTER });
    const info = d => e.__by.get(townKey(d.properties.COUNTYNAME, d.properties.TOWNNAME));
    svg.selectAll("path.town").data(feats, d => d.properties.TOWNCODE).join("path").attr("class", "town")
      .attr("d", d => pathOf(d)(d))
      .attr("fill", d => { const t = info(d); return t ? townColor(townWinner(t), lo) : lo; })
      .on("mousemove", (ev, d) => {
        const t = info(d);
        showTip(ev, t ? townTip(e, t) : `<b>${norm(d.properties.COUNTYNAME)}${d.properties.TOWNNAME}</b><div class="muted">${e.label} 無鄉鎮市長選舉（區長為官派）</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { S.cT = norm(d.properties.COUNTYNAME); update(); });
    // 縣市界線＋選定縣市外框
    const byCounty = d3.group(feats, f => f.properties.COUNTYCODE);
    const borders = [...byCounty].map(([code, fs]) => ({ code, name: norm(fs[0].properties.COUNTYNAME),
      geom: topojson.merge(townTopo, townTopo.objects.towns.geometries.filter(g => g.properties.COUNTYCODE === code)) }));
    svg.selectAll("path.cborder").data(borders, d => d.code).join("path").attr("class", "cborder")
      .attr("d", d => (paths[d.code] || paths.main)(d.geom));
    svg.selectAll("path.csel").data(borders.filter(b => b.name === S.cT), d => d.code).join("path").attr("class", "csel")
      .attr("d", d => (paths[d.code] || paths.main)(d.geom)).raise();
    const used = new Set(e.towns.map(t => pc(townWinner(t).k)));
    $("#townLegend").innerHTML = TOWN_ORDER.filter(p => used.has(p)).map(p =>
      `<span><i class="dot" style="background:${paint(p)}"></i>${p === "OTH" ? "其他政黨" : p.startsWith("IND") ? indName(p) : PARTY_NAME[p]}</span>`).join("") +
      `<span>・顏色越深＝領先越多・灰＝無選舉</span>`;
    // 各縣市當選數
    const groups = d3.group(e.towns, t => t.county);
    $("#townCounties").innerHTML = COUNTIES.filter(c => groups.get(c)).map(c => {
      const list = groups.get(c); const tl = tallyTowns(list);
      return `<div class="seat-row clickable ${S.cT === c ? "on" : ""}" data-c="${c}" data-label="${c} ${e.label} 鄉鎮市長"><span class="seat-name">${c}</span>${stackHTML(tl, list.length, true)}<span class="seat-total">${list.length}</span></div>`;
    }).join("") || `<p class="note">無資料</p>`;
    $("#townCounties").querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => { S.cT = r.dataset.c; update(); });
    seatTip($("#townCounties"));
  }
  function renderTownsCounty() {
    if (!TOWNS) return;
    const e = townElection();
    const withData = COUNTIES.filter(c => TOWNS.some(x => x.towns.some(t => t.county === c)));
    if (!S.cT || !withData.includes(S.cT)) S.cT = "宜蘭縣";
    const c = S.cT;
    $("#townCountyTitle").textContent = `${c}・鄉鎮市長`;
    const sel = $("#townCountySel");
    sel.innerHTML = withData.map(n => `<option ${n === c ? "selected" : ""}>${n}</option>`).join("");
    sel.onchange = () => { S.cT = sel.value; update(); };
    // 歷屆矩陣
    const names = []; const seen = new Set();
    [...TOWNS].reverse().forEach(x => x.towns.filter(t => t.county === c).forEach(t => { const b = townBase(t.town); if (!seen.has(b)) { seen.add(b); names.push(t.town); } }));
    const lo = cssVar("--empty") || "#eee";
    let h = `<thead><tr><th>鄉鎮</th>${TOWNS.map(x => `<th class="${x.id === e.id ? "mapcol" : ""}">${x.label}</th>`).join("")}</tr></thead><tbody>`;
    for (const nm of names) {
      h += `<tr><td>${nm}</td>`;
      for (const x of TOWNS) {
        const t = x.__by.get(townKey(c, nm));
        if (!t) { h += `<td class="tm none">—</td>`; continue; }
        const w = townWinner(t); const bg = townCss(w, lo);
        h += `<td class="tm ${x.id === e.id ? "cur" : ""}" style="background:${bg};color:${bg.startsWith("repeating") ? "#fff;text-shadow:0 1px 2px rgba(0,0,0,.6)" : inkFor(bg)}" data-y="${x.id}" data-t="${nm}"><b>${w.k.name}</b>${fmtPct(w.share)}</td>`;
      }
      h += `</tr>`;
    }
    const m = $("#townMatrix"); m.innerHTML = h + "</tbody>";
    m.querySelectorAll("td.tm[data-y]").forEach(td => {
      td.onmousemove = ev => { const x = TOWNS.find(y => y.id === td.dataset.y); showTip(ev, townTip(x, x.__by.get(townKey(c, td.dataset.t)))); };
      td.onmouseleave = hideTip;
    });
    // 選定年度明細
    const list = e.towns.filter(t => t.county === c);
    $("#townDetailTitle").textContent = `${e.label} ${c} 各鄉鎮結果`;
    let d = `<thead><tr><th>鄉鎮</th><th>當選人</th><th>政黨</th><th class="num">得票數</th><th class="num">得票率</th><th class="num">佔選舉人</th><th>次高票</th><th class="num">差距</th><th class="num">投票率</th></tr></thead><tbody>`;
    if (!list.length) d += `<tr><td colspan="9">${e.label} ${c} 沒有鄉鎮市長選舉</td></tr>`;
    for (const t of list) {
      const w = townWinner(t);
      d += `<tr><td>${t.town}</td><td class="win">${w.k.name}</td><td><span class="dot" style="background:${paint(pc(w.k))}"></span> ${tPartyName(w.k)}${leanHint(w.k)}</td>` +
        `<td class="num">${fmtN(w.k.votes)}</td><td class="num">${fmtPct(w.share)}</td><td class="num">${fmtPct(w.k.votes / t.electors)}</td>` +
        `<td>${w.second ? `<span class="dot" style="background:${paint(pc(w.second))}"></span> ${w.second.name} <span class="hint">${fmtPct(w.second.votes / w.valid)}</span>` : `<span class="hint">同額競選</span>`}</td>` +
        `<td class="num">${w.second ? fmtPct(w.margin) : "—"}</td><td class="num">${fmtPct(t.voters / t.electors)}</td></tr>`;
    }
    $("#townDetail").innerHTML = d + "</tbody>";
  }

  /* ---------- 投票率 ---------- */
  const TCOLOR = { president: "#7c3aed", party: "#db2777", local: "#ea580c" };
  const turnout = (e, c) => { const r = row(e, c); return r && r.electors ? r.voters / r.electors * 100 : null; };
  const uList = () => E.filter(e => S.uTypes === "all" || e.type === S.uTypes);
  const uEl = () => E.find(e => e.id === S.uE) || E[E.length - 1];
  const fmtD = v => { const t = Math.abs(v) < 0.05 ? "0.0" : v.toFixed(1); return (v >= 0.05 ? "+" : "") + t; };
  function turnScale(vals) {
    const lo = cssVar("--empty") || "#eee";
    if (S.uMode === "diff") {
      const m = Math.max(3, d3.quantile(vals.map(Math.abs).sort(d3.ascending), 0.9) || 3);
      return v => v == null ? lo : d3.interpolatePuOr(0.5 + Math.max(-1, Math.min(1, v / m)) * 0.42);
    }
    const sv = [...vals].sort(d3.ascending);
    const a = d3.quantile(sv, 0.1), b = sv[sv.length - 1];
    const f = d3.interpolateLab(lo, "#c2410c");
    return v => v == null ? lo : f(0.12 + 0.88 * Math.max(0, Math.min(1, (v - a) / ((b - a) || 1))));
  }
  function renderTurnHead() {
    let h = "";
    for (const t of ["president", "party", "local"]) {
      const list = E.filter(e => e.type === t); const e = list[list.length - 1], prev = list[list.length - 2];
      if (!e) continue;
      const nat = turnout(e, NATION), pv = prev ? turnout(prev, NATION) : null;
      const cs = COUNTIES.map(c => [c, turnout(e, c)]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
      const hi = cs[0], lo = cs[cs.length - 1];
      h += `<div class="kpi"><div class="k-title"><i class="dot" style="background:${TCOLOR[t]}"></i>${e.label}${t === "party" ? "（立委）" : ""}</div>` +
        `<div class="kline"><span>全國投票率</span><b>${nat.toFixed(2)}%</b>` +
        (pv != null ? `<small>較 ${yr(prev)} <span class="${nat >= pv ? "delta-up" : "delta-down"}">${fmtD(nat - pv)} 個百分點</span>・投票 ${fmtN(e.__nation.voters)}／選舉人 ${fmtN(e.__nation.electors)}</small>` : "") + `</div>` +
        `<div class="kline small"><span>最高 ${hi[0]}</span><b>${hi[1].toFixed(1)}%</b></div>` +
        `<div class="kline small"><span>最低 ${lo[0]}</span><b>${lo[1].toFixed(1)}%</b></div>` +
        `<div class="k-foot">未投票 ${fmtN(e.__nation.electors - e.__nation.voters)} 人</div></div>`;
    }
    $("#turnKpis").innerHTML = h;
  }
  function renderTurnTrend() {
    const c = S.cU;
    const sel = $("#turnCountySel");
    sel.innerHTML = [NATION, ...COUNTIES].map(n => `<option value="${n}" ${n === c ? "selected" : ""}>${n === NATION ? "只看全國" : "比較：" + n}</option>`).join("");
    sel.onchange = () => setCounty(sel.value);
    $("#turnTrendTitle").textContent = c === NATION ? "全國投票率趨勢" : `${c} vs 全國 投票率趨勢`;
    const el = $("#turnChart"); el.style.height = "380px";
    const w = el.clientWidth || 600, h = 380, m = { t: 14, r: 70, b: 28, l: 44 };
    const series = [];
    for (const t of ["president", "party", "local"]) {
      const list = E.filter(e => e.type === t).sort((a, b) => xPos(a) - xPos(b));
      series.push({ t, who: NATION, pts: list.map(e => ({ e, x: xPos(e), v: turnout(e, NATION) })) });
      if (c !== NATION) series.push({ t, who: c, pts: list.filter(e => row(e, c)).map(e => ({ e, x: xPos(e), v: turnout(e, c) })) });
    }
    const all = series.flatMap(s => s.pts.map(p => p.v));
    const x = d3.scaleLinear().domain([1995.6, d3.max(E, e => e.year) + 1.2]).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([Math.floor((d3.min(all) - 3) / 5) * 5, Math.min(100, Math.ceil((d3.max(all) + 3) / 5) * 5)]).range([h - m.b, m.t]);
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("*").remove();
    svg.append("g").selectAll("line").data(y.ticks(6)).join("line").attr("class", "grid-line")
      .attr("x1", m.l).attr("x2", w - m.r).attr("y1", d => y(d)).attr("y2", d => y(d));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(d => d + "%").tickSize(0)).select(".domain").remove();
    const ticks = [1996, 2000, 2004, 2008, 2012, 2016, 2020, 2024].concat(E.some(e => e.year === 2026) ? [2026] : []);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickValues(ticks).tickFormat(d3.format("d")).tickSizeOuter(0));
    const line = d3.line().x(d => x(d.x)).y(d => y(d.v));
    const sym = { president: d3.symbolCircle, party: d3.symbolDiamond, local: d3.symbolSquare };
    const labels = [];
    for (const s of series) {
      const isNat = s.who === NATION, focus = c === NATION ? true : !isNat;
      svg.append("path").attr("d", line(s.pts)).attr("fill", "none").attr("stroke", TCOLOR[s.t])
        .attr("stroke-width", focus ? 2.4 : 1.4).attr("stroke-dasharray", isNat && c !== NATION ? "4 3" : null).attr("opacity", focus ? 1 : 0.55);
      svg.append("g").selectAll("path").data(s.pts).join("path")
        .attr("d", d3.symbol(sym[s.t], focus ? 46 : 26)).attr("transform", d => `translate(${x(d.x)},${y(d.v)})`)
        .attr("fill", TCOLOR[s.t]).attr("stroke", cssVar("--card")).attr("stroke-width", 1.2).attr("opacity", focus ? 1 : 0.6)
        .on("mousemove", (ev, d) => {
          const r = row(d.e, s.who); const n = turnout(d.e, NATION);
          showTip(ev, `<b>${s.who}｜${d.e.label}</b><div class="row"><span>投票率</span><b>${d.v.toFixed(2)}%</b></div>` +
            (s.who !== NATION ? `<div class="row"><span>與全國差距</span><b>${fmtD(d.v - n)}</b></div>` : "") +
            `<div class="muted">投票 ${fmtN(r.voters)}／選舉人 ${fmtN(r.electors)}</div>`);
        })
        .on("mouseleave", hideTip);
      const last = s.pts[s.pts.length - 1];
      if (last && focus) labels.push({ y: y(last.v), x: x(last.x) + 8, text: `${TYPES[s.t].name}${c !== NATION ? "" : ""}`, color: TCOLOR[s.t] });
    }
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
    labels.forEach(l => svg.append("text").attr("x", l.x).attr("y", l.y).attr("dy", "0.35em").attr("fill", l.color).attr("font-size", 12).attr("font-weight", 700).text(l.text));
    $("#turnChartLegend").innerHTML = ["president", "party", "local"].map(t => `<span><i class="dot" style="background:${TCOLOR[t]}"></i>${TYPES[t].mark} ${TYPES[t].name}</span>`).join("") +
      (c !== NATION ? `<span>實線＝${c}，虛線＝全國</span>` : "");
  }
  function renderTurnMap() {
    const e = uEl(); S.uE = e.id;
    const es = $("#turnElSel");
    es.innerHTML = [...E].reverse().map(x => `<option value="${x.id}" ${x.id === e.id ? "selected" : ""}>${x.label}</option>`).join("");
    es.onchange = () => { S.uE = es.value; update(); };
    segInto($("#turnMode"), [["rate", "投票率"], ["diff", "與全國差距"]], S.uMode, id => { S.uMode = id; update(); });
    const nat = turnout(e, NATION);
    const val = c => { const v = turnout(e, c); return v == null ? null : S.uMode === "diff" ? v - nat : v; };
    $("#turnMapTitle").textContent = `${e.label}・各縣市投票率（全國 ${nat.toFixed(2)}%）`;
    const vals = COUNTIES.map(val).filter(v => v != null);
    const col = turnScale(vals);
    const el = $("#turnMapEl"); const w = el.clientWidth || 400, h = el.clientHeight || 460;
    const G = geo(w, h);
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    drawInsets(svg, G);
    svg.selectAll("path.county").data(G.feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", d => "county" + (norm(d.properties.COUNTYNAME) === S.cU ? " sel" : "")).attr("d", G.path)
      .attr("fill", d => col(val(norm(d.properties.COUNTYNAME))))
      .on("mousemove", (ev, d) => {
        const c = norm(d.properties.COUNTYNAME); const r = row(e, c); if (!r) return;
        const v = turnout(e, c);
        showTip(ev, `<b>${c}｜${e.label}</b><div class="row"><span>投票率</span><b>${v.toFixed(2)}%</b></div><div class="row"><span>與全國差距</span><b>${fmtD(v - nat)}</b></div><div class="muted">投票 ${fmtN(r.voters)}／選舉人 ${fmtN(r.electors)}</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => setCounty(norm(d.properties.COUNTYNAME)));
    svg.selectAll("path.county.sel").raise();
    svg.selectAll("text.val").data(G.feats, d => d.properties.COUNTYCODE).join("text").attr("class", "val")
      .attr("x", d => G.path.centroid(d)[0]).attr("y", d => G.path.centroid(d)[1]).attr("text-anchor", "middle").attr("dy", "0.35em")
      .text(d => { const v = val(norm(d.properties.COUNTYNAME)); return v == null ? "" : S.uMode === "diff" ? fmtD(v) : v.toFixed(1); });
    const [a, b] = d3.extent(vals);
    $("#turnLegend").innerHTML = S.uMode === "diff"
      ? `<span>低於全國</span><span class="bar" style="background:linear-gradient(90deg,${col(-Math.max(Math.abs(a), Math.abs(b)))},${col(0)},${col(Math.max(Math.abs(a), Math.abs(b)))})"></span><span>高於全國</span>`
      : `<span>${a.toFixed(1)}%</span><span class="bar" style="background:linear-gradient(90deg,${col(a)},${col((a + b) / 2)},${col(b)})"></span><span>${b.toFixed(1)}%</span>`;
    // 排名
    const ranks = COUNTIES.map(c => ({ c, v: turnout(e, c) })).filter(d => d.v != null).sort((p, q) => q.v - p.v);
    const lo = Math.max(0, Math.floor((d3.min(ranks, d => d.v) - 5) / 5) * 5), hi = 100;
    const pos = v => (v - lo) / (hi - lo) * 100;
    $("#turnRank").innerHTML = ranks.map((d, i) => `<div class="rank-row ${d.c === S.cU ? "on" : ""}" data-c="${d.c}"><span class="seat-name">${i + 1}. ${d.c}</span>` +
      `<span class="track"><span class="fill" style="width:${pos(d.v)}%;background:${S.uMode === "diff" ? (d.v >= nat ? "#ea580c" : "#7c3aed") : col(val(d.c))}"></span><i class="nat" style="left:${pos(nat)}%"></i></span>` +
      `<span class="n">${d.v.toFixed(1)}%<small class="${d.v >= nat ? "delta-up" : "delta-down"}">${fmtD(d.v - nat)}</small></span></div>`).join("") +
      `<p class="note">虛線＝全國 ${nat.toFixed(2)}%；長條起點為 ${lo}%。</p>`;
    $("#turnRank").querySelectorAll(".rank-row").forEach(r => r.onclick = () => setCounty(r.dataset.c));
  }
  function renderTurnTable() {
    segInto($("#turnTypes"), [["all", "全部"], ["president", "● 總統"], ["party", "◆ 不分區"], ["local", "■ 縣市長"]], S.uTypes, id => { S.uTypes = id; update(); });
    const els = uList();
    const rows = [NATION, ...COUNTIES].map((c, i) => {
      const cells = els.map(e => { const v = turnout(e, c); return v == null ? null : { v, d: v - turnout(e, NATION) }; });
      const vs = cells.filter(Boolean).map(x => x.v), ds = cells.filter(Boolean).map(x => x.d);
      return { c, i, cells, avg: d3.mean(vs), min: d3.min(vs), max: d3.max(vs), avgD: d3.mean(ds) };
    });
    const key = S.uSort.key, asc = S.uSort.asc;
    const getK = r => key === "__order" ? r.i : key === "__name" ? r.c : key === "avg" ? (S.uMode === "diff" ? r.avgD : r.avg)
      : key === "min" ? r.min : key === "max" ? r.max : (r.cells[els.findIndex(e => e.id === key)] || {})[S.uMode === "diff" ? "d" : "v"];
    const body = rows.slice(1).sort((a, b) => { const x = getK(a), y = getK(b); if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1); });
    const allVals = rows.slice(1).flatMap(r => r.cells.filter(Boolean).map(x => S.uMode === "diff" ? x.d : x.v));
    const col = turnScale(allVals);
    const th = (k, html, cls = "") => `<th data-k="${k}" class="${cls}${S.uSort.key === k ? ` sorted${asc ? " asc" : ""}` : ""}">${html}</th>`;
    let h = `<thead><tr>${th("__name", "縣市")}` + els.map(e => th(e.id, `<span class="yr">${yr(e)}</span><span class="ty"><span class="${TYPES[e.type].cls}" style="background:${TCOLOR[e.type]}"></span>${typeName(e.type)}</span>`)).join("") +
      th("avg", S.uMode === "diff" ? "平均差距" : "平均", "sum") + th("max", "最高") + th("min", "最低") + `</tr></thead><tbody>`;
    for (const r of [rows[0], ...body]) {
      h += `<tr class="${r.c === NATION ? "nation " : ""}${r.c === S.cU ? "sel" : ""}" data-c="${r.c}"><td>${r.c}</td>`;
      r.cells.forEach((x, j) => {
        if (!x) { h += `<td class="cell na">—</td>`; return; }
        const v = S.uMode === "diff" ? x.d : x.v;
        const bg = r.c === NATION && S.uMode === "diff" ? null : col(v);
        h += `<td class="cell" data-e="${els[j].id}" style="${bg ? `background:${bg};color:${inkFor(bg)}` : ""}"><span class="pv">${x.v.toFixed(1)}%</span>${r.c === NATION ? "" : `<span class="vv">${fmtD(x.d)}</span>`}</td>`;
      });
      h += `<td class="sum base">${S.uMode === "diff" ? (r.c === NATION ? "—" : fmtD(r.avgD)) : r.avg.toFixed(1) + "%"}</td><td>${r.max.toFixed(1)}%</td><td>${r.min.toFixed(1)}%</td></tr>`;
    }
    const t = $("#turnTbl"); t.innerHTML = h + "</tbody>";
    t.querySelectorAll("th").forEach(el => el.onclick = () => {
      const k = el.dataset.k;
      if (S.uSort.key === k) S.uSort.asc = !S.uSort.asc; else S.uSort = { key: k, asc: k === "__name" };
      if (E.some(e => e.id === k)) S.uE = k;
      update();
    });
    t.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => setCounty(tr.dataset.c));
    t.querySelectorAll("td.cell[data-e]").forEach(td => {
      td.onmousemove = ev => {
        const e = E.find(x => x.id === td.dataset.e); const c = td.parentElement.dataset.c; const r = row(e, c);
        showTip(ev, `<b>${c}｜${e.label}</b><div class="row"><span>投票率</span><b>${turnout(e, c).toFixed(2)}%</b></div>` +
          (c !== NATION ? `<div class="row"><span>與全國差距</span><b>${fmtD(turnout(e, c) - turnout(e, NATION))}</b></div>` : "") +
          `<div class="muted">投票 ${fmtN(r.voters)}／選舉人 ${fmtN(r.electors)}・未投票 ${fmtN(r.electors - r.voters)}</div>`);
      };
      td.onmouseleave = hideTip;
    });
    $("#turnNote").textContent = `每格上方＝投票率，下方＝與全國差距（百分點）。顏色依「${S.uMode === "diff" ? "與全國差距" : "投票率"}」著色，可在上方地圖切換。`;
  }

  /* ---------- 公投 ---------- */
  let REF = null, REF_LOCAL = [], refLoading = false;
  const RC = { bundled: "#0f766e", solo: "#a855f7", agree: "#0f766e", disagree: "#b45309" };
  const R_METRICS = [["turn", "投票率"], ["agree", "同意率"], ["agreeE", "同意佔選舉人"], ["gap", "公投−同日選舉"]];
  function loadRef() {
    if (REF || refLoading) return;
    refLoading = true;
    fetch("data/referendums.json").then(r => r.json()).then(d => {
      REF = d.rounds; REF_LOCAL = d.local || [];
      REF.forEach(r => { r.el = r.bundle ? E.find(e => e.id === r.bundle) : null; r.cases.forEach(c => { c.round = r; }); });
      if (!refAll().some(c => c.id === S.rCase)) S.rCase = refAll().at(-1).id;
      update();
    }).catch(err => { $("#refKpis").innerHTML = `<p>資料載入失敗：${err}</p>`; });
  }
  const refAll = () => REF.flatMap(r => r.cases);
  const refCase = () => refAll().find(c => c.id === S.rCase) || refAll().at(-1);
  const rRow = (c, cty) => cty === NATION ? c.national : c.counties[cty];
  const pctOf = (a, b) => b ? a / b * 100 : null;
  const rTurn = (c, cty) => { const r = rRow(c, cty); return r ? pctOf(r.voters, r.electors) : null; };
  const rAgree = (c, cty) => { const r = rRow(c, cty); return r ? pctOf(r.agree, r.agree + r.disagree) : null; };
  const rAgreeE = (c, cty) => { const r = rRow(c, cty); return r ? pctOf(r.agree, r.electors) : null; };
  const rElTurn = (c, cty) => c.round.el ? turnout(c.round.el, cty) : null;
  const rGap = (c, cty) => { const a = rTurn(c, cty), b = rElTurn(c, cty); return a == null || b == null ? null : a - b; };
  const rVal = (c, cty, m = S.rMetric) => m === "turn" ? rTurn(c, cty) : m === "agree" ? rAgree(c, cty) : m === "agreeE" ? rAgreeE(c, cty) : rGap(c, cty);
  const rFmt = (v, m = S.rMetric) => v == null ? "—" : m === "gap" ? fmtD(v) : v.toFixed(1) + "%";
  const roundTurn = r => d3.max(r.cases, c => rTurn(c, NATION));
  const dateTxt = d => d.replace(/-/g, "/");
  const caseNo = c => c.kind === "修憲複決" ? "修憲複決" : `第${c.no}案`;
  /** 通過門檻：回傳 {label, v, t}（v＝要檢驗的值，t＝門檻） */
  function gate(c) {
    if (c.kind === "修憲複決") return { label: "同意佔選舉人", v: rAgreeE(c, NATION), t: 50 };
    if (c.round.date < "2010") return { label: "投票率", v: rTurn(c, NATION), t: 50 };
    return { label: "同意佔選舉人", v: rAgreeE(c, NATION), t: 25 };
  }
  function rScale(vals, m) {
    const lo = cssVar("--empty") || "#eee";
    if (m === "agree" || m === "gap") {
      const mid = m === "agree" ? 50 : d3.median(vals);
      const span = Math.max(m === "agree" ? 5 : 3, d3.quantile(vals.map(v => Math.abs(v - mid)).sort(d3.ascending), 0.9) || 3);
      const f = m === "agree" ? d3.interpolateBrBG : d3.interpolatePuOr;
      return { mid, span, f: v => v == null ? lo : f(0.5 + Math.max(-1, Math.min(1, (v - mid) / span)) * 0.42) };
    }
    const sv = [...vals].sort(d3.ascending);
    const a = d3.quantile(sv, 0.1), b = sv[sv.length - 1];
    const g = d3.interpolateLab(lo, m === "turn" ? "#c2410c" : RC.agree);
    return { f: v => v == null ? lo : g(0.12 + 0.88 * Math.max(0, Math.min(1, (v - a) / ((b - a) || 1)))) };
  }

  function renderRefHead() {
    if (!REF) { $("#refKpis").innerHTML = `<p class="note">載入中…</p>`; loadRef(); return; }
    const all = refAll(), passed = all.filter(c => c.passed);
    const b = REF.filter(r => r.bundle), s = REF.filter(r => !r.bundle);
    const avgB = d3.mean(b, roundTurn), avgS = d3.mean(s, roundTurn);
    const new18 = REF.filter(r => r.date >= "2018");
    const last = REF.at(-1), lc = last.cases[0], lg = gate(lc);
    $("#refKpis").innerHTML =
      `<div class="kpi"><div class="k-title">歷次公投・共 ${REF.length} 次投票日、${all.length} 案</div>` +
      `<div class="kline"><span>通過</span><b>${passed.length} 案</b><small>${passed.map(c => `第${c.no}案 ${c.short}`).join("、")}</small></div>` +
      `<div class="k-foot">未通過 ${all.length - passed.length} 案；通過的案子都在 ${[...new Set(passed.map(c => c.round.date.slice(0, 4)))].join("、")} 年，皆與九合一同日。另有地方性公投 ${REF_LOCAL.length} 案（見下方）</div></div>` +
      `<div class="kpi"><div class="k-title">綁大選 vs 單獨舉行（平均投票率）</div>` +
      `<div class="kline"><span><i class="dot" style="background:${RC.bundled}"></i>與選舉同日（${b.length} 次）</span><b>${avgB.toFixed(1)}%</b></div>` +
      `<div class="kline"><span><i class="dot" style="background:${RC.solo}"></i>單獨舉行（${s.length} 次）</span><b>${avgS.toFixed(1)}%</b></div>` +
      `<div class="k-foot">2018 年新制後：同日 ${d3.mean(new18.filter(r => r.bundle), roundTurn).toFixed(1)}%、單獨 ${d3.mean(new18.filter(r => !r.bundle), roundTurn).toFixed(1)}%</div></div>` +
      `<div class="kpi"><div class="k-title">最近一次：${dateTxt(last.date)} ${caseNo(lc)} ${lc.short}</div>` +
      `<div class="kline"><span>投票率</span><b>${rTurn(lc, NATION).toFixed(2)}%</b></div>` +
      `<div class="kline small"><span>同意率</span><b>${rAgree(lc, NATION).toFixed(1)}%</b></div>` +
      `<div class="kline small"><span>${lg.label}（門檻 ${lg.t}%）</span><b>${lg.v.toFixed(1)}%</b></div>` +
      `<div class="k-foot">${lc.passed ? "通過" : "未通過"}・${last.bundle ? "與" + last.bundleName + "同日" : "單獨舉行"}</div></div>`;
    renderRefChart();
    // 各次投票日總表
    let h = `<thead><tr><th>投票日</th><th>同日舉行的選舉</th><th>案</th><th>公投投票率</th><th>同日選舉投票率</th><th>落差</th><th>通過</th></tr></thead><tbody>`;
    for (const r of REF) {
      const t = roundTurn(r), et = r.el ? turnout(r.el, NATION) : null;
      h += `<tr data-k="${r.cases[0].id}" class="${r.cases.some(c => c.id === S.rCase) ? "sel" : ""}"><td>${dateTxt(r.date)}</td>` +
        `<td><i class="dot" style="background:${r.bundle ? RC.bundled : RC.solo}"></i>${r.bundle ? r.bundleName : "單獨舉行"}${r.note ? `<div class="hint">${r.note}</div>` : ""}</td>` +
        `<td>${r.cases.map(c => c.kind === "修憲複決" ? "修憲複決" : c.no).join("、")}</td><td><b>${t.toFixed(2)}%</b></td>` +
        `<td>${et == null ? "—" : et.toFixed(2) + "%"}</td><td>${et == null ? "—" : `<span class="delta-down">${fmtD(t - et)}</span>`}</td>` +
        `<td>${r.cases.filter(c => c.passed).length}／${r.cases.length}</td></tr>`;
    }
    const t = $("#refRounds"); t.innerHTML = h + "</tbody>";
    t.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => { S.rCase = tr.dataset.k; update(); });
    $("#refRoundsNote").textContent = "同一天多案時，公投投票率取各案中最高者（各案需分別領票，投票數略有差異）。落差＝公投投票率－同日選舉投票率（百分點）。";
  }
  function renderRefChart() {
    const el = $("#refChart"); el.style.height = "300px";
    const w = el.clientWidth || 600, h = 300, m = { t: 22, r: 10, b: 46, l: 44 };
    const x = d3.scaleBand().domain(REF.map(r => r.date)).range([m.l, w - m.r]).padding(0.32);
    const y = d3.scaleLinear().domain([0, 90]).range([h - m.b, m.t]);
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("*").remove();
    svg.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("class", "grid-line")
      .attr("x1", m.l).attr("x2", w - m.r).attr("y1", d => y(d)).attr("y2", d => y(d));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d => d + "%").tickSize(0)).select(".domain").remove();
    const ax = svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickFormat(d => d.slice(0, 7).replace("-", "/")).tickSizeOuter(0));
    ax.selectAll(".tick").append("text").attr("y", 28).attr("fill", cssVar("--muted")).attr("font-size", 10.5)
      .text(d => { const r = REF.find(q => q.date === d); return r.bundle ? { P: "＋總統", T: "＋立委", L: "＋九合一" }[r.bundle[0]] : "單獨舉行"; });
    const bw = x.bandwidth();
    const g = svg.append("g").selectAll("g").data(REF).join("g").attr("transform", r => `translate(${x(r.date)},0)`).style("cursor", "pointer")
      .on("click", (ev, r) => { S.rCase = r.cases[0].id; update(); })
      .on("mousemove", (ev, r) => {
        const t = roundTurn(r), et = r.el ? turnout(r.el, NATION) : null;
        showTip(ev, `<b>${dateTxt(r.date)}｜${r.cases.length} 案</b><div class="row"><span>公投投票率</span><b>${t.toFixed(2)}%</b></div>` +
          (et != null ? `<div class="row"><span>${r.bundleName}</span><b>${et.toFixed(2)}%</b></div><div class="row"><span>落差</span><b>${fmtD(t - et)}</b></div>` : `<div class="muted">單獨舉行</div>`) +
          `<div class="muted">${r.cases.map(c => `${c.kind === "修憲複決" ? "修憲" : c.no} ${c.short}`).join("<br>")}</div>`);
      })
      .on("mouseleave", hideTip);
    g.append("rect").attr("x", 0).attr("width", bw).attr("y", r => y(roundTurn(r))).attr("height", r => y(0) - y(roundTurn(r)))
      .attr("rx", 4).attr("fill", r => r.bundle ? RC.bundled : RC.solo).attr("opacity", r => r.cases.some(c => c.id === S.rCase) ? 1 : 0.78);
    g.append("text").attr("x", bw / 2).attr("y", r => y(roundTurn(r)) - 6).attr("text-anchor", "middle").attr("font-size", 12).attr("font-weight", 700)
      .attr("fill", cssVar("--ink")).text(r => roundTurn(r).toFixed(1));
    const gb = g.filter(r => r.el);
    gb.append("line").attr("x1", -4).attr("x2", bw + 4).attr("y1", r => y(turnout(r.el, NATION))).attr("y2", r => y(turnout(r.el, NATION)))
      .attr("stroke", cssVar("--ink")).attr("stroke-width", 2).attr("stroke-dasharray", "4 2");
    gb.append("text").attr("x", bw + 6).attr("y", r => y(turnout(r.el, NATION))).attr("dy", "0.35em").attr("font-size", 10.5).attr("fill", cssVar("--muted"))
      .text(r => bw > 46 ? turnout(r.el, NATION).toFixed(1) : "");
    $("#refChartLegend").innerHTML = `<span><i class="dot" style="background:${RC.bundled}"></i>與選舉同日的公投</span><span><i class="dot" style="background:${RC.solo}"></i>單獨舉行的公投</span><span>虛線＝同日選舉的全國投票率</span>`;
  }

  function renderRefCases() {
    if (!REF) return;
    let h = "";
    for (const r of REF) {
      h += `<div class="ref-round"><div class="ref-round-h"><b>${dateTxt(r.date)}</b><span class="hint"><i class="dot" style="background:${r.bundle ? RC.bundled : RC.solo}"></i>${r.bundle ? "與" + r.bundleName + "同日" : "單獨舉行"}・${r.rule}</span></div><div class="case-grid">`;
      for (const c of r.cases) {
        const a = rAgree(c, NATION), gt = gate(c);
        h += `<button class="case-card${c.id === S.rCase ? " on" : ""}" data-k="${c.id}">` +
          `<div class="cc-top"><span class="cc-no">${caseNo(c)}</span><span class="badge ${c.passed ? "ok" : "no"}">${c.passed ? "通過" : "未通過"}</span></div>` +
          `<div class="cc-title">${c.short}</div>` +
          `<div class="agree-bar" title="同意 ${a.toFixed(1)}%／不同意 ${(100 - a).toFixed(1)}%"><span style="width:${a}%;background:${RC.agree}"></span><span style="width:${100 - a}%;background:${RC.disagree}"></span><i></i></div>` +
          `<div class="cc-meta"><span style="color:${RC.agree}">同意 ${a.toFixed(1)}%</span><span style="color:${RC.disagree}">不同意 ${(100 - a).toFixed(1)}%</span></div>` +
          `<div class="gauge" title="${gt.label} ${gt.v.toFixed(1)}%，門檻 ${gt.t}%"><span style="width:${Math.min(100, gt.v / 80 * 100)}%;background:${gt.v >= gt.t ? RC.agree : "var(--muted)"}"></span><i style="left:${gt.t / 80 * 100}%"></i></div>` +
          `<div class="cc-meta"><span>${gt.label} <b>${gt.v.toFixed(1)}%</b>（門檻 ${gt.t}%）</span></div>` +
          `<div class="cc-by">投票率 ${rTurn(c, NATION).toFixed(1)}%・提案：${c.by}</div></button>`;
      }
      h += `</div></div>`;
    }
    const el = $("#refCaseList"); el.innerHTML = h;
    el.querySelectorAll(".case-card").forEach(b => b.onclick = () => {
      S.rCase = b.dataset.k; update();
      $("#c-refMap").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function localGate(x) {
    if (/1\/4/.test(x.rule)) return { label: "同意佔投票權人", v: pctOf(x.agree, x.electors), t: 25 };
    if (/舊制/.test(x.rule)) return { label: "投票率", v: pctOf(x.voters, x.electors), t: 50 };
    return null;
  }
  function renderRefLocal() {
    if (!REF) return;
    const el = $("#refLocalList");
    el.innerHTML = `<div class="case-grid">` + REF_LOCAL.map(x => {
      const a = pctOf(x.agree, x.agree + x.disagree), t = pctOf(x.voters, x.electors), g = localGate(x);
      return `<div class="case-card local${x.county === S.cR ? " on" : ""}" data-c="${x.county}" title="${x.topic.replace(/"/g, "&quot;")}">` +
        `<div class="cc-top"><span class="cc-no">${x.county}・${dateTxt(x.date)}</span><span class="badge ${x.passed ? "ok" : "no"}">${x.passed ? "通過" : "未通過"}</span></div>` +
        `<div class="cc-title">${x.short}</div>` +
        `<div class="agree-bar"><span style="width:${a}%;background:${RC.agree}"></span><span style="width:${100 - a}%;background:${RC.disagree}"></span><i></i></div>` +
        `<div class="cc-meta"><span style="color:${RC.agree}">同意 ${a.toFixed(1)}%</span><span style="color:${RC.disagree}">不同意 ${(100 - a).toFixed(1)}%</span></div>` +
        (g ? `<div class="gauge"><span style="width:${Math.min(100, g.v / 80 * 100)}%;background:${g.v >= g.t ? RC.agree : "var(--muted)"}"></span><i style="left:${g.t / 80 * 100}%"></i></div>` +
          `<div class="cc-meta"><span>${g.label} <b>${g.v.toFixed(1)}%</b>（門檻 ${g.t}%）</span></div>` : `<div class="cc-meta"><span>無投票率門檻（離島博弈公投）</span></div>`) +
        `<div class="cc-meta"><span>投票率 <b>${t.toFixed(2)}%</b></span><span>${fmtN(x.voters)}／${fmtN(x.electors)}</span></div>` +
        `<div class="cc-by">${x.sameDay || "單獨舉行"}・提案：${x.by}</div></div>`;
    }).join("") + `</div>`;
    el.querySelectorAll(".case-card").forEach(c => c.onclick = () => setCounty(S.cR === c.dataset.c ? NATION : c.dataset.c));
  }

  function renderRefMap() {
    if (!REF) return;
    const c = refCase(); S.rCase = c.id;
    const cs = $("#refCaseSel");
    cs.innerHTML = [...REF].reverse().map(r => `<optgroup label="${dateTxt(r.date)}">` +
      r.cases.map(k => `<option value="${k.id}" ${k.id === c.id ? "selected" : ""}>${caseNo(k)} ${k.short}</option>`).join("") + `</optgroup>`).join("");
    cs.onchange = () => { S.rCase = cs.value; update(); };
    const opts = R_METRICS.filter(([id]) => id !== "gap" || c.round.el);
    if (!opts.some(o => o[0] === S.rMetric)) S.rMetric = "turn";
    segInto($("#refMetric"), opts, S.rMetric, id => { S.rMetric = id; update(); });
    const m = S.rMetric, mName = R_METRICS.find(x => x[0] === m)[1];
    const nat = rVal(c, NATION);
    $("#refMapTitle").textContent = `${dateTxt(c.round.date)} ${caseNo(c)} ${c.short}・${mName}（全國 ${rFmt(nat)}）`;
    $("#refTopic").innerHTML = `${c.topic.replace(/\n/g, "<br>")}<span class="hint">　提案：${c.by}・${c.passed ? "通過" : "未通過"}${c.round.el ? `・同日：${c.round.bundleName}` : "・單獨舉行"}</span>`;
    const vals = COUNTIES.map(k => rVal(c, k)).filter(v => v != null);
    const sc = rScale(vals, m);
    const el = $("#refMapEl"); const w = el.clientWidth || 400, h = el.clientHeight || 460;
    const G = geo(w, h);
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    drawInsets(svg, G);
    const tipFor = k => {
      const r = rRow(c, k); if (!r) return "";
      const et = rElTurn(c, k);
      return `<b>${k}｜${caseNo(c)} ${c.short}</b>` +
        `<div class="row"><span>投票率</span><b>${rTurn(c, k).toFixed(2)}%</b></div>` +
        (et != null ? `<div class="row"><span>同日選舉投票率</span><b>${et.toFixed(2)}%</b></div>` : "") +
        `<div class="row"><span>同意率</span><b>${rAgree(c, k).toFixed(1)}%</b></div>` +
        `<div class="row"><span>同意佔選舉人</span><b>${rAgreeE(c, k).toFixed(1)}%</b></div>` +
        `<div class="muted">同意 ${fmtN(r.agree)}／不同意 ${fmtN(r.disagree)}／無效 ${fmtN(r.invalid)}<br>投票 ${fmtN(r.voters)}／選舉人 ${fmtN(r.electors)}</div>`;
    };
    svg.selectAll("path.county").data(G.feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", d => "county" + (norm(d.properties.COUNTYNAME) === S.cR ? " sel" : "")).attr("d", G.path)
      .attr("fill", d => sc.f(rVal(c, norm(d.properties.COUNTYNAME))))
      .on("mousemove", (ev, d) => { const t = tipFor(norm(d.properties.COUNTYNAME)); if (t) showTip(ev, t); })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { const k = norm(d.properties.COUNTYNAME); setCounty(S.cR === k ? NATION : k); });
    svg.selectAll("path.county.sel").raise();
    svg.selectAll("text.val").data(G.feats, d => d.properties.COUNTYCODE).join("text").attr("class", "val")
      .attr("x", d => G.path.centroid(d)[0]).attr("y", d => G.path.centroid(d)[1]).attr("text-anchor", "middle").attr("dy", "0.35em")
      .text(d => { const v = rVal(c, norm(d.properties.COUNTYNAME)); return v == null ? "" : m === "gap" ? fmtD(v) : v.toFixed(1); });
    const [a, b] = d3.extent(vals);
    $("#refLegend").innerHTML = m === "agree"
      ? `<span>不同意較多</span><span class="bar" style="background:linear-gradient(90deg,${sc.f(50 - sc.span)},${sc.f(50)},${sc.f(50 + sc.span)})"></span><span>同意較多</span>`
      : m === "gap"
        ? `<span>${fmtD(a)}</span><span class="bar" style="background:linear-gradient(90deg,${sc.f(sc.mid - sc.span)},${sc.f(sc.mid)},${sc.f(sc.mid + sc.span)})"></span><span>${fmtD(b)}</span>`
        : `<span>${a.toFixed(1)}%</span><span class="bar" style="background:linear-gradient(90deg,${sc.f(a)},${sc.f((a + b) / 2)},${sc.f(b)})"></span><span>${b.toFixed(1)}%</span>`;
    // 排名
    $("#refRankTitle").textContent = `縣市排名・${mName}`;
    const ranks = COUNTIES.map(k => ({ k, v: rVal(c, k) })).filter(d => d.v != null).sort((p, q) => q.v - p.v);
    const lo = m === "gap" ? Math.floor((d3.min(ranks, d => d.v) - 2) / 5) * 5 : m === "agree" ? 0 : Math.max(0, Math.floor((d3.min(ranks, d => d.v) - 5) / 5) * 5);
    const hi = m === "gap" ? Math.max(0, Math.ceil((d3.max(ranks, d => d.v) + 1) / 5) * 5) : m === "agree" ? 100 : Math.min(100, Math.ceil((d3.max(ranks, d => d.v) + 5) / 10) * 10);
    const pos = v => (v - lo) / (hi - lo) * 100;
    const gt = gate(c);
    const thr = (m === "agreeE" && gt.label === "同意佔選舉人") || (m === "turn" && gt.label === "投票率") ? gt.t : null;
    $("#refRank").innerHTML = ranks.map((d, i) => `<div class="rank-row ${d.k === S.cR ? "on" : ""}" data-c="${d.k}"><span class="seat-name">${i + 1}. ${d.k}</span>` +
      `<span class="track"><span class="fill" style="width:${pos(d.v)}%;background:${sc.f(d.v)}"></span><i class="nat" style="left:${pos(nat)}%"></i>` +
      (thr != null && thr > lo && thr < hi ? `<i class="thr" style="left:${pos(thr)}%"></i>` : "") + `</span>` +
      `<span class="n">${rFmt(d.v)}<small class="${d.v >= nat ? "delta-up" : "delta-down"}">${fmtD(d.v - nat)}</small></span></div>`).join("") +
      `<p class="note">虛線＝全國 ${rFmt(nat)}${thr != null && thr > lo && thr < hi ? `；紅線＝通過門檻 ${thr}%` : ""}；長條起點為 ${m === "gap" ? fmtD(lo) : lo + "%"}。` +
      (m === "gap" ? `負值＝公投投票率低於同日${c.round.bundleName}（有人領了選票卻沒領公投票）；2018 起公投選舉人另含 18–19 歲、選舉不含，比較時請留意。` : "") + `</p>`;
    $("#refRank").querySelectorAll(".rank-row").forEach(r => r.onclick = () => setCounty(S.cR === r.dataset.c ? NATION : r.dataset.c));
  }

  function renderRefTable() {
    if (!REF) return;
    const m = S.rMetric, mName = R_METRICS.find(x => x[0] === m)[1];
    const cases = refAll().filter(c => m !== "gap" || c.round.el);
    $("#refTblTitle").textContent = `縣市 × 公投案・${mName}`;
    const rows = [NATION, ...COUNTIES].map((k, i) => {
      const cells = cases.map(c => rVal(c, k));
      return { k, i, cells, avg: d3.mean(cells.filter(v => v != null)) };
    });
    const key = S.rSort.key, asc = S.rSort.asc;
    const getK = r => key === "__order" ? r.i : key === "__name" ? r.k : key === "avg" ? r.avg : r.cells[cases.findIndex(c => c.id === key)];
    const body = rows.slice(1).sort((a, b) => { const x = getK(a), y = getK(b); if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1); });
    const sc = rScale(rows.slice(1).flatMap(r => r.cells.filter(v => v != null)), m);
    const th = (k, html, cls = "") => `<th data-k="${k}" class="${cls}${key === k ? ` sorted${asc ? " asc" : ""}` : ""}">${html}</th>`;
    let h = `<thead><tr>${th("__name", "縣市")}` + cases.map(c => th(c.id, `<span class="yr">${c.round.date.slice(0, 7).replace("-", "/")}</span><span class="ty ref-th${c.id === S.rCase ? " on" : ""}" title="${c.topic.replace(/"/g, "&quot;")}">${c.kind === "修憲複決" ? "修憲" : c.no} ${c.short}</span>`)).join("") +
      th("avg", "平均", "sum") + `</tr></thead><tbody>`;
    for (const r of [rows[0], ...body]) {
      h += `<tr class="${r.k === NATION ? "nation " : ""}${r.k === S.cR ? "sel" : ""}" data-c="${r.k}"><td>${r.k}</td>`;
      r.cells.forEach((v, j) => {
        if (v == null) { h += `<td class="cell na">—</td>`; return; }
        const bg = sc.f(v);
        h += `<td class="cell" data-k="${cases[j].id}" style="background:${bg};color:${inkFor(bg)}"><span class="pv">${rFmt(v)}</span></td>`;
      });
      h += `<td class="sum base">${rFmt(r.avg)}</td></tr>`;
    }
    const t = $("#refTbl"); t.innerHTML = h + "</tbody>";
    t.querySelectorAll("th").forEach(el => el.onclick = () => {
      const k = el.dataset.k;
      if (key === k) S.rSort.asc = !S.rSort.asc; else S.rSort = { key: k, asc: k === "__name" };
      if (cases.some(c => c.id === k)) S.rCase = k;
      update();
    });
    t.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => setCounty(S.cR === tr.dataset.c ? NATION : tr.dataset.c));
    t.querySelectorAll("td.cell[data-k]").forEach(td => {
      td.onmousemove = ev => {
        const c = cases.find(x => x.id === td.dataset.k); const k = td.parentElement.dataset.c; const r = rRow(c, k);
        showTip(ev, `<b>${k}｜${dateTxt(c.round.date)} ${caseNo(c)} ${c.short}</b><div class="row"><span>投票率</span><b>${rTurn(c, k).toFixed(2)}%</b></div>` +
          (c.round.el ? `<div class="row"><span>同日選舉投票率</span><b>${rElTurn(c, k).toFixed(2)}%</b></div>` : "") +
          `<div class="row"><span>同意率</span><b>${rAgree(c, k).toFixed(1)}%</b></div><div class="row"><span>同意佔選舉人</span><b>${rAgreeE(c, k).toFixed(1)}%</b></div>` +
          `<div class="muted">同意 ${fmtN(r.agree)}／不同意 ${fmtN(r.disagree)}・投票 ${fmtN(r.voters)}／選舉人 ${fmtN(r.electors)}</div>`);
      };
      td.onmouseleave = hideTip;
    });
    $("#refTblNote").textContent = m === "gap" ? "只列與選舉同日的公投；數值＝公投投票率－同日選舉投票率（百分點）。"
      : m === "agree" ? "同意率＝同意 ÷（同意＋不同意）；綠＝同意多於不同意，褐＝不同意較多。" : "指標可在上方地圖切換：投票率／同意率／同意佔選舉人／公投−同日選舉。";
  }

  /* ---------- 搖擺鄉鎮（縣市長選舉，各鄉鎮市區得票率變化） ---------- */
  let SW = null, swLoading = false;
  const SW_GROUPS = {
    party: [
      { id: "KMT", name: "國民黨", color: "#1f2fb0", of: ["KMT"] },
      { id: "DPP", name: "民進黨", color: "#0f9a4a", of: ["DPP"] },
      { id: "TPP", name: "民眾黨", color: "#1aa6b0", of: ["TPP"] },
      { id: "IND", name: "無黨籍", color: "#5c5420", of: ["IND", "INDB", "INDG", "INDW"] },
      { id: "OTH", name: "其他", color: "#8a8f98", of: ["OTH", "PFP", "NP", "NPSU", "NPP", "TSU", "TSP"] },
    ],
    bloc: [
      { id: "B", name: "泛藍", color: "#1f2fb0", of: ["KMT", "PFP", "NP", "NPSU", "INDB"] },
      { id: "G", name: "泛綠", color: "#0f9a4a", of: ["DPP", "TSU", "NPP", "TSP", "INDG"] },
      { id: "W", name: "泛白", color: "#1aa6b0", of: ["TPP", "INDW"] },
      { id: "IND", name: "無黨籍（未知）", color: "#5c5420", of: ["IND"] },
      { id: "OTH", name: "其他", color: "#8a8f98", of: ["OTH"] },
    ],
  };
  const SW_BINS = [5, 10, 20, 30, 50];
  const SW_LABELS = ["0~5", "5~10", "10~20", "20~30", "30~50", "50~100"];
  const swGroups = () => SW_GROUPS[S.wGroup];
  const swGroupOf = code => swGroups().find(g => g.of.includes(code)) || swGroups()[swGroups().length - 1];
  const swShade = (color, d) => d3.interpolateLab("#f1f1ef", color)([0.2, 0.35, 0.5, 0.65, 0.82, 1][d3.bisect(SW_BINS, d)]);
  function loadSwing() {
    if (SW || swLoading) return;
    swLoading = true;
    Promise.all([fetch("data/swing.json").then(r => r.json()), townTopo ? townTopo : fetch("data/towns-10t.json").then(r => r.json())])
      .then(([d, t]) => { SW = d; townTopo = t; update(); })
      .catch(err => { $("#swKpis").innerHTML = `<p>資料載入失敗：${err}</p>`; });
  }
  const swEl = id => SW.elections.find(e => e.id === id);
  /** 某場選舉某鄉鎮（或整個縣市／全國）的各陣營得票：{electors, valid, by:{gid: votes}} */
  function swTown(e, county, tc) {
    const c = e.counties[county]; const t = c && c.towns[tc]; if (!t) return null;
    const by = {};
    c.cands.forEach((k, i) => { const g = swGroupOf(k.party === "IND" && k.lean ? "IND" + k.lean : k.party).id; by[g] = (by[g] || 0) + t[3][i]; });
    return { electors: t[0], voters: t[1], valid: t[2], by };
  }
  function swSum(list) {
    const out = { electors: 0, voters: 0, valid: 0, by: {} };
    for (const x of list) if (x) {
      out.electors += x.electors; out.voters += x.voters; out.valid += x.valid;
      for (const [g, v] of Object.entries(x.by)) out.by[g] = (out.by[g] || 0) + v;
    }
    return out;
  }
  const swShare = (x, g) => x && x.valid ? (x.by[g] || 0) / x.valid * 100 : 0;
  const swLead = x => Object.entries(x.by).sort((a, b) => b[1] - a[1])[0]?.[0];
  /** 兩場之間的變化：gain 模式＝增幅最大的陣營；margin 模式＝綠減藍差距變化 */
  function swDelta(a, b) {
    const ids = swGroups().map(g => g.id);
    const d = Object.fromEntries(ids.map(g => [g, swShare(b, g) - swShare(a, g)]));
    const top = ids.reduce((x, y) => d[y] > d[x] ? y : x);
    const [G, B] = S.wGroup === "bloc" ? ["G", "B"] : ["DPP", "KMT"];
    const ran = g => (a.by[g] || 0) + (b.by[g] || 0) > 0;   // 兩屆都沒人參選 → 藍綠差距無意義
    return { d, top, gain: d[top], margin: ran(G) && ran(B) ? d[G] - d[B] : null, flip: swLead(a) !== swLead(b), from: swLead(a), to: swLead(b) };
  }
  function swRows() {
    const A = swEl(S.wFrom), B = swEl(S.wTo);
    const rows = [];
    for (const [tc, [county, town]] of Object.entries(SW.towns)) {
      const a = swTown(A, county, tc), b = swTown(B, county, tc);
      if (!a || !b) continue;
      rows.push({ tc, county, town, a, b, ...swDelta(a, b) });
    }
    return rows;
  }
  function swFill(r) {
    if (S.wMode === "margin") {
      if (r.margin == null) return "#b9b9b9";
      const [G, B] = S.wGroup === "bloc" ? ["G", "B"] : ["DPP", "KMT"];
      const g = swGroups().find(x => x.id === (r.margin >= 0 ? G : B));
      return swShade(g.color, Math.abs(r.margin));
    }
    if (r.gain <= 0) return "#7a7a7a";
    return swShade(swGroups().find(g => g.id === r.top).color, r.gain);
  }
  function swTip(r) {
    const A = swEl(S.wFrom), B = swEl(S.wTo);
    const gs = swGroups().filter(g => r.a.by[g.id] || r.b.by[g.id]);
    const ca = SW_CANDS(A, r.county), cb = SW_CANDS(B, r.county);
    return `<b>${r.county}${r.town}</b>` +
      `<div class="row"><span></span><span class="muted">${A.year}　→　${B.year}</span></div>` +
      gs.map(g => `<div class="row"><span><i class="dot" style="background:${g.color}"></i>${g.name}</span>` +
        `<b>${swShare(r.a, g.id).toFixed(1)}% → ${swShare(r.b, g.id).toFixed(1)}%　<span style="color:${r.d[g.id] >= 0 ? g.color : "#b91c1c"}">${r.d[g.id] >= 0 ? "+" : ""}${r.d[g.id].toFixed(1)}</span></b></div>`).join("") +
      `<div class="row"><span>投票率</span><b>${fmtPct(r.a.voters / r.a.electors)} → ${fmtPct(r.b.voters / r.b.electors)}</b></div>` +
      (r.flip ? `<div class="muted">領先翻轉：${swName(r.from)} → ${swName(r.to)}</div>` : "") +
      `<div class="muted">${A.year}：${ca}<br>${B.year}：${cb}</div>`;
  }
  const swCode = k => k.party === "IND" && k.lean ? "IND" + k.lean : k.party;
  /** 該縣市實際當選人（得票最高者） */
  function swWinner(e, county) {
    const c = e.counties[county];
    return c.cands.map((k, i) => [k, d3.sum(Object.values(c.towns), t => t[3][i])]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const swName = id => (swGroups().find(g => g.id === id) || {}).name || id;
  function SW_CANDS(e, county) {
    const c = e.counties[county]; if (!c) return "";
    const tot = c.cands.map((k, i) => [k, d3.sum(Object.values(c.towns), t => t[3][i])]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return tot.map(([k]) => `${k.name}（${k.party === "OTH" ? k.partyName : k.party === "IND" ? indName(k.lean ? "IND" + k.lean : "IND") : PARTY_NAME[k.party]}）`).join("、");
  }

  function renderSwHead() {
    if (!SW) { $("#swKpis").innerHTML = `<p class="note">載入中…</p>`; loadSwing(); return; }
    const ids = SW.elections.map(e => e.id);
    if (!ids.includes(S.wFrom)) S.wFrom = ids[ids.length - 2];
    if (!ids.includes(S.wTo)) S.wTo = ids[ids.length - 1];
    if (S.wFrom === S.wTo) S.wFrom = ids[Math.max(0, ids.indexOf(S.wTo) - 1)];
    const pairs = ids.slice(1).map((t, i) => [ids[i] + ">" + t, `${ids[i].slice(1)} → ${t.slice(1)}`]).concat([[ids[0] + ">" + ids[ids.length - 1], `${ids[0].slice(1)} → ${ids[ids.length - 1].slice(1)}`]]);
    segInto($("#swPair"), pairs, S.wFrom + ">" + S.wTo, v => { [S.wFrom, S.wTo] = v.split(">"); update(); });
    segInto($("#swGroup"), [["bloc", "依陣營（無黨籍併入傾向）"], ["party", "依政黨"]], S.wGroup, v => { S.wGroup = v; update(); });
    segInto($("#swMode"), [["gain", "增幅最大的一方"], ["margin", "藍綠差距變化"]], S.wMode, v => { S.wMode = v; update(); });
    const A = swEl(S.wFrom), B = swEl(S.wTo);
    $("#swTitle").textContent = `${A.year} → ${B.year} 縣市長選舉・鄉鎮市區搖擺`;
    const rows = swRows();
    const sa = swSum(rows.map(r => r.a)), sb = swSum(rows.map(r => r.b));
    const seats = e => { const m = {}; for (const c of Object.keys(e.counties)) { const w = swGroupOf(swCode(swWinner(e, c))).id; m[w] = (m[w] || 0) + 1; } return m; };
    const ka = seats(A), kb = seats(B);
    const gs = swGroups().filter(g => sa.by[g.id] || sb.by[g.id]);
    let h = gs.map(g => {
      const d = swShare(sb, g.id) - swShare(sa, g.id);
      return `<div class="kpi sw-kpi" style="border-top:4px solid ${g.color}"><div class="k-title" style="color:${g.color}">${g.name}</div>` +
        `<div class="kline small"><span>${A.year}</span><b>${swShare(sa, g.id).toFixed(2)}%・${fmtN(sa.by[g.id] || 0)}・${ka[g.id] || 0} 席</b></div>` +
        `<div class="kline small"><span>${B.year}</span><b>${swShare(sb, g.id).toFixed(2)}%・${fmtN(sb.by[g.id] || 0)}・${kb[g.id] || 0} 席</b></div>` +
        `<div class="k-foot">得票率 <b style="color:${d >= 0 ? g.color : "#b91c1c"}">${d >= 0 ? "+" : ""}${d.toFixed(2)}</b> 個百分點・${S.wMode === "gain" ? `增幅最大的鄉鎮 <b>${rows.filter(r => r.top === g.id && r.gain > 0).length}</b> 個` : `得票率上升的鄉鎮 <b>${rows.filter(r => r.d[g.id] > 0).length}</b> 個`}</div></div>`;
    }).join("");
    const flips = rows.filter(r => r.flip);
    h += `<div class="kpi"><div class="k-title">領先翻轉的鄉鎮市區・${flips.length} / ${rows.length}</div>` +
      `<div class="k-list">${d3.rollups(flips, v => v.length, r => r.from + ">" + r.to).sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [f, t] = k.split(">"); return `<span>${swName(f)} → <i class="dot" style="background:${swGroups().find(g => g.id === t)?.color}"></i>${swName(t)} <b>${n}</b></span>`; }).join("") || "無"}</div>` +
      `<div class="k-foot">投票率 ${fmtPct(sa.voters / sa.electors)} → ${fmtPct(sb.voters / sb.electors)}</div></div>`;
    $("#swKpis").innerHTML = h;
  }

  function renderSwMap() {
    if (!SW) return;
    const rows = swRows(); const by = new Map(rows.map(r => [r.tc, r]));
    const focus = S.cW && S.cW !== NATION ? S.cW : null;
    $("#swMapTitle").textContent = focus ? `${focus}・鄉鎮市區搖擺` : "全國・鄉鎮市區搖擺";
    const el = $("#swMap"); const w = el.clientWidth || 500, h = el.clientHeight || 600;
    let feats = topojson.feature(townTopo, townTopo.objects.towns).features;
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("*").remove();
    let pathOf;
    if (focus) {
      feats = feats.filter(f => norm(f.properties.COUNTYNAME) === focus);
      const p = d3.geoPath(d3.geoMercator().fitExtent([[8, 8], [w - 8, h - 8]], { type: "FeatureCollection", features: feats }));
      pathOf = () => p;
    } else {
      const OUTER = { "09007": "連江縣", "09020": "金門縣" };
      const iw = Math.min(104, w * 0.23), ih = Math.min(80, h * 0.16);
      const boxes = { "09007": [6, 6, iw, ih], "09020": [6, 12 + ih, iw, ih] };
      const paths = { main: d3.geoPath(d3.geoMercator().fitExtent([[iw * 0.58, 6], [w - 6, h - 6]], { type: "FeatureCollection", features: feats.filter(f => !OUTER[f.properties.COUNTYCODE]) })) };
      for (const [code, [bx, bby, bw, bh]] of Object.entries(boxes))
        paths[code] = d3.geoPath(d3.geoMercator().fitExtent([[bx + 8, bby + 16], [bx + bw - 8, bby + bh - 6]], { type: "FeatureCollection", features: feats.filter(f => f.properties.COUNTYCODE === code) }));
      pathOf = code => paths[code] || paths.main;
      drawInsets(svg, { boxes, OUTER });
    }
    svg.append("g").selectAll("path").data(feats).join("path").attr("class", d => "town" + (by.get(d.properties.TOWNCODE)?.flip && S.wFlip ? " flip" : ""))
      .attr("d", d => pathOf(d.properties.COUNTYCODE)(d))
      .attr("fill", d => { const r = by.get(d.properties.TOWNCODE); return r ? swFill(r) : "#ddd"; })
      .on("mousemove", (ev, d) => { const r = by.get(d.properties.TOWNCODE); if (r) showTip(ev, swTip(r)); })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { S.cW = focus ? NATION : norm(d.properties.COUNTYNAME); hideTip(); update(); });
    const byCounty = d3.group(feats, f => f.properties.COUNTYCODE);
    svg.append("g").selectAll("path").data([...byCounty].map(([code]) => ({ code,
      geom: topojson.merge(townTopo, townTopo.objects.towns.geometries.filter(g => g.properties.COUNTYCODE === code)) })))
      .join("path").attr("class", "cborder").attr("d", d => pathOf(d.code)(d.geom));
    if (S.wFlip) svg.selectAll("path.town.flip").raise();
    // 圖例
    let lg;
    if (S.wMode === "margin") {
      const [G, B] = S.wGroup === "bloc" ? ["G", "B"] : ["DPP", "KMT"];
      lg = [B, G].map(id => { const g = swGroups().find(x => x.id === id);
        return `<div class="sw-lg-col"><b style="color:${g.color}">往${g.name}</b>${SW_LABELS.map((l, i) => `<span><i style="background:${swShade(g.color, [2, 7, 15, 25, 40, 60][i])}"></i>+${l}</span>`).join("")}</div>`; }).join("");
    } else {
      const used = new Set(rows.filter(r => r.gain > 0).map(r => r.top));
      lg = swGroups().filter(g => used.has(g.id)).map(g =>
        `<div class="sw-lg-col"><b style="color:${g.color}">${g.name}</b>${SW_LABELS.map((l, i) => `<span><i style="background:${swShade(g.color, [2, 7, 15, 25, 40, 60][i])}"></i>+${l}</span>`).join("")}</div>`).join("");
    }
    $("#swLegend").innerHTML = lg;
    $("#swLegendNote").innerHTML = (S.wMode === "margin"
      ? "顏色＝兩大陣營得票率差距（綠−藍）往哪邊移動、移動幾個百分點；灰＝兩屆都只有一方參選。"
      : "顏色＝該鄉鎮得票率增加最多的一方，深淺＝增加幾個百分點（得票率＝佔有效票）。") +
      ` 點鄉鎮${focus ? "回到全國" : "放大該縣市"}。`;
    const fb = $("#swFlipBtn"); fb.innerHTML = ""; fb.append(pill("標出領先翻轉的鄉鎮", { checked: S.wFlip, role: "checkbox", onClick: () => { S.wFlip = !S.wFlip; update(); } }));
    const cs = $("#swCounty"); cs.innerHTML = [NATION, ...COUNTIES].map(c => `<option ${c === (S.cW || NATION) ? "selected" : ""}>${c}</option>`).join("");
    cs.onchange = () => { S.cW = cs.value; update(); };
    // 搖擺最大的鄉鎮
    const list = focus ? rows.filter(r => r.county === focus) : rows;
    const [G, B] = S.wGroup === "bloc" ? ["G", "B"] : ["DPP", "KMT"];
    const top = (arr, n = 8) => arr.slice(0, n).map(r => `<div class="sw-row" data-tc="${r.tc}"><span>${focus ? "" : `<small class="muted">${r.county}</small>`}${r.town}${r.flip ? ` <small class="rtag" style="background:${swGroups().find(g => g.id === r.to)?.color}">翻</small>` : ""}</span><b>${r.margin >= 0 ? "+" : ""}${r.margin.toFixed(1)}</b></div>`).join("");
    const gG = swGroups().find(g => g.id === G), gB = swGroups().find(g => g.id === B);
    $("#swTop").innerHTML =
      `<h3 style="color:${gG.color}">最往${gG.name}擺</h3>${top(list.filter(r => r.margin > 0).sort((a, b) => b.margin - a.margin)) || `<p class="note">無</p>`}` +
      `<h3 style="color:${gB.color}">最往${gB.name}擺</h3>${top(list.filter(r => r.margin < 0).sort((a, b) => a.margin - b.margin)) || `<p class="note">無</p>`}` +
      `<p class="note">數字＝${gG.name}減${gB.name}的得票率差距變化（百分點）。「翻」＝領先的一方換人。兩屆都只有一方參選的縣市（如金門、連江）不列入。</p>`;
  }

  function renderSwTable() {
    if (!SW) return;
    const A = swEl(S.wFrom), B = swEl(S.wTo);
    const rows = swRows();
    const [G, Bk] = S.wGroup === "bloc" ? ["G", "B"] : ["DPP", "KMT"];
    const gG = swGroups().find(g => g.id === G), gB = swGroups().find(g => g.id === Bk);
    $("#swTblTitle").textContent = `各縣市 ${A.year} → ${B.year}`;
    const data = COUNTIES.map((c, i) => {
      const rs = rows.filter(r => r.county === c); if (!rs.length) return null;
      const a = swSum(rs.map(r => r.a)), b = swSum(rs.map(r => r.b));
      const dG = swShare(b, G) - swShare(a, G), dB = swShare(b, Bk) - swShare(a, Bk);
      const both = [G, Bk].every(g => (a.by[g] || 0) + (b.by[g] || 0) > 0);
      return { c, i, a, b, dG, dB, m: both ? dG - dB : null, toG: rs.filter(r => r.margin > 0).length, n: rs.length, flips: rs.filter(r => r.flip).length,
        wa: swGroupOf(swCode(swWinner(A, c))).id, wb: swGroupOf(swCode(swWinner(B, c))).id };
    }).filter(Boolean);
    const key = S.wSort.key, asc = S.wSort.asc;
    data.sort((x, y) => { if (key !== "__order" && (x[key] == null || y[key] == null)) return x[key] == null ? 1 : -1; const p = key === "__order" ? x.i - y.i : (x[key] - y[key]); return asc ? p : -p; });
    const th = (k, t) => `<th data-k="${k}" class="${key === k ? `sorted${asc ? " asc" : ""}` : ""}">${t}</th>`;
    const sc = v => { const g = v >= 0 ? gG : gB; return swShade(g.color, Math.abs(v)); };
    const cellD = v => v == null ? `<td class="na" title="兩屆都只有一方參選">—</td>` : `<td style="background:${sc(v)};color:${inkFor(sc(v))}">${v >= 0 ? "+" : ""}${v.toFixed(1)}</td>`;
    const dot = id => `<i class="dot" style="background:${swGroups().find(g => g.id === id)?.color}"></i>${swName(id)}`;
    let h = `<thead><tr>${th("__order", "縣市")}<th>${A.year} 當選</th><th>${B.year} 當選</th>${th("dB", `${gB.name} Δ`)}${th("dG", `${gG.name} Δ`)}${th("m", "差距變化（綠−藍）")}${th("toG", `往${gG.name}的鄉鎮`)}${th("flips", "翻轉鄉鎮")}</tr></thead><tbody>`;
    for (const r of data) {
      const wa = swWinner(A, r.c), wb = swWinner(B, r.c);
      h += `<tr data-c="${r.c}" class="${S.cW === r.c ? "on" : ""}"><td>${r.c}</td><td>${dot(r.wa)} <small class="muted">${wa.name}</small></td><td>${dot(r.wb)} <small class="muted">${wb.name}</small>${r.wa !== r.wb ? ` <small class="rtag" style="background:${swGroups().find(g => g.id === r.wb)?.color}">翻</small>` : ""}</td>` +
        `<td>${r.dB >= 0 ? "+" : ""}${r.dB.toFixed(1)}</td><td>${r.dG >= 0 ? "+" : ""}${r.dG.toFixed(1)}</td>${cellD(r.m)}<td>${r.toG} / ${r.n}</td><td>${r.flips || ""}</td></tr>`;
    }
    $("#swTbl").innerHTML = h + "</tbody>";
    $("#swTbl").querySelectorAll("th[data-k]").forEach(t => t.onclick = () => { const k = t.dataset.k; S.wSort = { key: k, asc: S.wSort.key === k ? !S.wSort.asc : k === "__order" }; update(); });
    $("#swTbl").querySelectorAll("tr[data-c]").forEach(t => t.onclick = () => { S.cW = t.dataset.c; update(); document.querySelector("#c-swMap").scrollIntoView({ behavior: "smooth" }); });
  }

  /* ---------- tooltip ---------- */
  function showTip(ev, html) {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
    tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
  }
  function hideTip() { tip.hidden = true; }

  /* ---------- 主流程 ---------- */
  const RENDER = {
    centralKpi: renderCentralKpi, localHead: renderLocalHead, midterm: renderMidterm, localBase: renderLocalBase,
    chartCard: renderChartCard, seats: renderSeats, cands: renderCands,
    compare: () => { renderControls(); renderMap(); renderTable(); },
    townsHead: renderTownsHead, townsMap: renderTownsMap, townsCounty: renderTownsCounty,
    turnHead: renderTurnHead, turnTrend: renderTurnTrend, turnMap: renderTurnMap, turnTable: renderTurnTable,
    swHead: renderSwHead, swMap: renderSwMap, swTable: renderSwTable, refHead: renderRefHead, refCases: renderRefCases, refLocal: renderRefLocal, refMap: renderRefMap, refTable: renderRefTable,
  };
  function update() {
    hideTip();
    renderTabs(); layout();
    for (const k of VIEWS[S.view].layout) RENDER[k] && RENDER[k]();
    if (VIEWS[S.view].layout.includes("evo")) renderEvo(false);
    writeHash();
  }

  Promise.all([fetch("data/elections.json").then(r => r.json()), fetch("data/counties-10t.json").then(r => r.json()),
    fetch("data/seats.json").then(r => r.json()).catch(() => null)])
    .then(([d, t, st]) => {
      topo = t; COUNTIES = d.counties; SEATS = st;
      E = d.elections.sort((a, b) => a.year - b.year || TYPES[a.type].rank - TYPES[b.type].rank);
      E.forEach(e => e.__nation = nationRow(e));
      E.forEach(e => { if (e.provisional && !e.provisional.done) e.label += "（開票中）"; });
      S.sel = new Set(E.map(e => e.id));
      readHash();
      update();
      addEventListener("hashchange", () => {
        const before = S.view;
        readHash();
        if (S.view !== before) { stopEvo(); EVO.idx = -1; }
        update();
      });
      let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(update, 150); });
      matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", update);
    })
    .catch(err => { $("#main").insertAdjacentHTML("afterbegin", `<p class="card">資料載入失敗：${err}</p>`); console.error(err); });
})();
