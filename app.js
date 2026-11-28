/* 台灣政黨基本盤 — 前端 */
(() => {
  const NATION = "全國";
  const PARTIES = [
    { id: "KMT", name: "國民黨", color: "#1f57b5", members: ["KMT"] },
    { id: "DPP", name: "民進黨", color: "#1d9a56", members: ["DPP"] },
    { id: "TPP", name: "民眾黨", color: "#1aa6b0", members: ["TPP"] },
    { id: "PFP", name: "親民黨", color: "#ee8a00", members: ["PFP"] },
    { id: "NP", name: "新黨", color: "#c9a200", members: ["NP"] },
    { id: "NPP", name: "時代力量", color: "#7d6b1e", members: ["NPP"] },
    { id: "IND", name: "無黨籍", color: "#7f8590", members: ["IND"] },
    { id: "BLUE", name: "泛藍", color: "#3866c9", members: ["KMT", "PFP", "NP", "NPSU"], bloc: true },
    { id: "GREEN", name: "泛綠", color: "#25935a", members: ["DPP", "TSU"], bloc: true },
    { id: "WHITE", name: "泛民眾黨", color: "#16949c", members: ["TPP"], cands: ["柯文哲", "黃珊珊"], bloc: true },
  ];
  const PARTY_NAME = { KMT: "國民黨", DPP: "民進黨", TPP: "民眾黨", PFP: "親民黨", NP: "新黨", NPP: "時代力量",
    NPSU: "無黨團結聯盟", TSU: "台聯", TSP: "台灣基進", IND: "無黨籍", OTH: "其他" };
  const PARTY_COLOR = { KMT: "#1f57b5", DPP: "#1d9a56", TPP: "#1aa6b0", PFP: "#ee8a00", NP: "#c9a200",
    NPP: "#7d6b1e", NPSU: "#b0603a", TSU: "#8a5a2b", TSP: "#a8323e", IND: "#7f8590", OTH: "#a9adb5" };
  const METRICS = [
    { id: "both", name: "得票數＋佔選舉人數" },
    { id: "elec", name: "佔選舉人數 %" },
    { id: "share", name: "得票率 %" },
    { id: "votes", name: "得票數" },
  ];
  const PRESETS = [
    { id: "all", name: "全部", f: () => true },
    { id: "pres", name: "只看總統", f: e => e.type === "president" },
    { id: "party", name: "只看不分區", f: e => e.type === "party" },
    { id: "local", name: "只看縣市長", f: e => e.type === "local" },
    { id: "2008", name: "2008 年後", f: e => e.year >= 2008 },
    { id: "2016", name: "2016 年後", f: e => e.year >= 2016 },
  ];

  const S = {
    party: "KMT", metric: "both", sel: new Set(), mapStat: "min", county: NATION,
    sort: { key: "__order", asc: true }, chartMode: "all",
  };
  let D, E, COUNTIES, topo, SEATS;
  const $ = s => document.querySelector(s);
  const tip = $("#tip");

  /* ---------- 讀取 URL 狀態 ---------- */
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get("p") && PARTIES.some(x => x.id === p.get("p"))) S.party = p.get("p");
    if (p.get("m") && METRICS.some(x => x.id === p.get("m"))) S.metric = p.get("m");
    if (p.get("c") && (COUNTIES.includes(p.get("c")) || p.get("c") === NATION)) S.county = p.get("c");
    if (p.get("e")) {
      const ids = p.get("e").split(",").filter(id => E.some(e => e.id === id));
      if (ids.length) S.sel = new Set(ids);
    }
    if (p.get("s")) S.mapStat = p.get("s");
  }
  function writeHash() {
    const p = new URLSearchParams();
    p.set("p", S.party); p.set("m", S.metric); p.set("c", S.county); p.set("s", S.mapStat);
    if (S.sel.size !== E.length) p.set("e", [...S.sel].join(","));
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
    for (const c of r.cands) if (members.includes(c.party) || names.includes(c.name)) { v += c.votes; any = true; cs.push(c); }
    return any ? { votes: v, cands: cs } : null;
  }
  function value(e, county, partyId = S.party, metric = S.metric) {
    const r = row(e, county); if (!r) return null;
    const p = PARTIES.find(x => x.id === partyId);
    const pv = partyVotes(r, p.members, p.cands); if (!pv) return null;
    const v = metric === "votes" ? pv.votes : metric === "share" ? pv.votes / r.valid * 100 : pv.votes / r.electors * 100; // both → 佔選舉人數
    return { v, votes: pv.votes, r, cands: pv.cands };
  }
  function stats(county) {
    const xs = selected().map(e => ({ e, x: value(e, county) })).filter(d => d.x);
    if (!xs.length) return { min: null, median: null, max: null, n: 0 };
    const lo = xs.reduce((a, b) => b.x.v < a.x.v ? b : a), hi = xs.reduce((a, b) => b.x.v > a.x.v ? b : a);
    return { min: lo.x.v, median: d3.median(xs, d => d.x.v), max: hi.x.v, n: xs.length,
      minAt: { e: lo.e, votes: lo.x.votes }, maxAt: { e: hi.e, votes: hi.x.votes } };
  }
  const selected = () => E.filter(e => S.sel.has(e.id));
  const party = () => PARTIES.find(x => x.id === S.party);
  const fmt = v => v == null ? "—" : S.metric === "votes" ? d3.format(",")(Math.round(v)) : v.toFixed(1);
  const fmtPct = v => (v * 100).toFixed(1) + "%";
  const TYPES = { president: { name: "總統", cls: "dot", sym: "circle", dash: null, rank: 0 },
    party: { name: "不分區", cls: "di", sym: "diamond", dash: "2 3", rank: 1 },
    local: { name: "縣市長", cls: "sq", sym: "square", dash: "6 4", rank: 2 } };
  const typeName = t => TYPES[t].name;
  const fmtN = v => d3.format(",")(Math.round(v));
  const isPctMetric = () => S.metric !== "votes";

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function colorScale(maxV) {
    const lo = cssVar("--empty") || "#f0efea";
    const interp = d3.interpolateLab(lo, party().color);
    return v => v == null ? null : interp(Math.max(0, Math.min(1, v / (maxV || 1))) * 0.92 + 0.08);
  }
  function inkFor(bg) {
    const c = d3.lab(bg); return c.l < 58 ? "#fff" : "#1d1f24";
  }

  /* ---------- 控制項 ---------- */
  function pill(label, { checked, role = "radio", onClick, html }) {
    const b = document.createElement("button");
    b.className = "pill"; b.type = "button";
    b.setAttribute("role", role === "radio" ? "radio" : "button");
    if (role === "radio") b.setAttribute("aria-checked", checked ? "true" : "false");
    else b.setAttribute("aria-pressed", checked ? "true" : "false");
    b.innerHTML = html || label; b.onclick = onClick; return b;
  }
  function renderControls() {
    const ps = $("#partySeg"); ps.innerHTML = "";
    PARTIES.forEach(p => ps.append(pill(p.name, {
      checked: S.party === p.id, html: `<span class="dot" style="background:${p.color}"></span>${p.name}`,
      onClick: () => { S.party = p.id; update(); },
    })));
    const ms = $("#metricSeg"); ms.innerHTML = "";
    METRICS.forEach(m => ms.append(pill(m.name, { checked: S.metric === m.id, onClick: () => { S.metric = m.id; update(); } })));
    const pr = $("#presets"); pr.innerHTML = "";
    PRESETS.forEach(p => {
      const ids = E.filter(p.f).map(e => e.id);
      const on = ids.length === S.sel.size && ids.every(id => S.sel.has(id));
      const b = pill(p.name, { role: "button", checked: on, onClick: () => { S.sel = new Set(ids); update(); } });
      b.classList.add("ghost"); pr.append(b);
    });
    const ch = $("#elecChips"); ch.innerHTML = "";
    E.forEach(e => ch.append(pill(e.label, {
      role: "button", checked: S.sel.has(e.id),
      html: `<span class="${TYPES[e.type].cls}" style="background:currentColor;opacity:.55"></span>${e.label}`,
      onClick: () => {
        if (S.sel.has(e.id)) { if (S.sel.size > 1) S.sel.delete(e.id); } else S.sel.add(e.id);
        update();
      },
    })));
    const ms2 = $("#mapStat"); const opts = [["min", "基本盤（最低）"], ["median", "中位數"], ["max", "最高"]]
      .concat(E.map(e => [e.id, e.label]));
    ms2.innerHTML = opts.map(([v, n]) => `<option value="${v}" ${S.mapStat === v ? "selected" : ""}>${n}</option>`).join("");
    ms2.onchange = () => { S.mapStat = ms2.value; update(); };
    const cs = $("#countySel");
    cs.innerHTML = [NATION, ...COUNTIES].map(c => `<option ${S.county === c ? "selected" : ""}>${c}</option>`).join("");
    cs.onchange = () => { S.county = cs.value; update(); };
    const co = $("#chartOpts"); co.innerHTML = "";
    [["all", "總統＋縣市長"], ["president", "只看總統"], ["local", "只看縣市長"]].forEach(([id, n]) =>
      co.append(pill(n, { checked: S.chartMode === id, onClick: () => { S.chartMode = id; update(); } })));
  }

  /* ---------- 表格 ---------- */
  function renderTable() {
    const els = selected();
    const p = party();
    $("#tableTitle").textContent = `${p.name}：各縣市 × 各次選舉（${METRICS.find(m => m.id === S.metric).name}）`;
    const rows = [NATION, ...COUNTIES].map((c, i) => {
      const cells = els.map(e => value(e, c));
      return { c, i, cells, st: stats(c) };
    });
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
      const [yr] = e.label.split(" ");
      h += th(e.id, `<span class="yr">${yr}</span><span class="ty"><span class="${TYPES[e.type].cls}" style="background:currentColor"></span>${typeName(e.type)}</span>`);
    });
    h += th("min", "基本盤<br><span class='ty'>最低</span>", "sum") + th("median", "中位數", "") + th("max", "最高", "") + "</tr></thead><tbody>";
    for (const r of ordered) {
      const cls = (r.c === NATION ? "nation " : "") + (r.c === S.county ? "sel" : "");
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
        : `<span class="pv">${v.toFixed(1)}%</span>` + (at ? `<span class="vv">${fmtN(at.votes)}・${at.e.label.split(" ")[0]}${typeName(at.e.type)}</span>` : "");
      h += `<td class="sum base" style="${sc(r.st.min)}">${sv(r.st.min, r.st.minAt)}</td><td style="${sc(r.st.median)}">${sv(r.st.median)}</td><td style="${sc(r.st.max)}">${sv(r.st.max, r.st.maxAt)}</td></tr>`;
    }
    h += "</tbody>";
    const t = $("#tbl"); t.innerHTML = h;
    t.querySelectorAll("th").forEach(el => el.onclick = () => {
      const k = el.dataset.k;
      if (S.sort.key === k) S.sort.asc = !S.sort.asc; else S.sort = { key: k, asc: k === "__name" };
      if (k !== "__name") S.mapStat = k;
      update();
    });
    t.querySelectorAll("tbody tr").forEach(tr => tr.onclick = () => { S.county = tr.dataset.c; update(); });
    t.querySelectorAll("td.cell").forEach(td => {
      td.onmousemove = ev => {
        const e = E.find(x => x.id === td.dataset.e); const c = td.parentElement.dataset.c;
        showTip(ev, cellTip(e, c));
      };
      td.onmouseleave = hideTip;
    });
    $("#tableNote").textContent = `顏色深淺：0 → ${fmt(maxV)}。「—」= 該黨在此次選舉未提名候選人，不列入基本盤計算。` +
      (p.bloc ? ` ${p.name} = ${p.members.map(m => PARTY_NAME[m]).concat(p.cands || []).join("＋")}。` : "");
  }

  function cellTip(e, c) {
    const r = row(e, c); const p = party();
    const x = value(e, c, S.party, "elec");
    let h = `<b>${c}｜${e.label}</b><div class="muted">選舉人數 ${d3.format(",")(r.electors)}・投票率 ${fmtPct(r.voters / r.electors)}</div>` + progLine(e, c);
    if (!x) return h + `<div>${p.name}未提名</div>`;
    h += `<div class="row"><span>${p.name}得票</span><b>${d3.format(",")(x.votes)}</b></div>`;
    h += `<div class="row"><span>佔選舉人數</span><b>${(x.votes / r.electors * 100).toFixed(1)}%</b></div>`;
    h += `<div class="row"><span>得票率</span><b>${(x.votes / r.valid * 100).toFixed(1)}%</b></div>`;
    if (c !== NATION) h += `<div class="muted" style="margin-top:4px">${x.cands.map(k => k.name + (k.district ? `（${k.district}）` : "") + (k.elected ? " ✓" : "")).join("、")}</div>`;
    return h;
  }

  /* ---------- 地圖 ---------- */
  function mapValue(c) {
    if (["min", "median", "max"].includes(S.mapStat)) return stats(c)[S.mapStat];
    const e = E.find(x => x.id === S.mapStat); const x = e && value(e, c); return x ? x.v : null;
  }
  function renderMap() {
    const el = $("#map");
    const w = el.clientWidth || 400, h = el.clientHeight || 460;
    const feats = topojson.feature(topo, topo.objects.counties).features;
    const OUTER = { "09007": "連江縣", "09020": "金門縣" };
    const mainF = feats.filter(f => !OUTER[f.properties.COUNTYCODE]);
    const iw = Math.min(110, w * 0.24), ih = Math.min(84, h * 0.17);
    const boxes = { "09007": [6, 6, iw, ih], "09020": [6, 12 + ih, iw, ih] };
    const mainProj = d3.geoMercator().fitExtent([[iw * 0.55, 6], [w - 6, h - 6]], { type: "FeatureCollection", features: mainF });
    const paths = { main: d3.geoPath(mainProj) };
    for (const [code, [bx, by, bw, bh]] of Object.entries(boxes)) {
      const f = feats.find(x => x.properties.COUNTYCODE === code);
      paths[code] = d3.geoPath(d3.geoMercator().fitExtent([[bx + 8, by + 16], [bx + bw - 8, by + bh - 6]], f));
    }
    const pathOf = d => paths[d.properties.COUNTYCODE] || paths.main;
    const path = d => pathOf(d)(d);
    path.centroid = d => pathOf(d).centroid(d);
    const vals = COUNTIES.map(mapValue).filter(v => v != null);
    const maxV = S.metric === "votes" ? d3.max(vals) : Math.max(d3.max(vals) || 0, 10);
    const col = colorScale(maxV);
    const p = party();
    const statName = { min: "基本盤（最低）", median: "中位數", max: "最高" }[S.mapStat] || E.find(e => e.id === S.mapStat)?.label;
    $("#mapTitle").textContent = `${p.name}・${statName}`;
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("rect.inset").data(Object.entries(boxes)).join("rect").attr("class", "inset")
      .attr("x", d => d[1][0]).attr("y", d => d[1][1]).attr("width", d => d[1][2]).attr("height", d => d[1][3]).attr("rx", 6);
    svg.selectAll("text.inset-l").data(Object.entries(boxes)).join("text").attr("class", "inset-l")
      .attr("x", d => d[1][0] + 6).attr("y", d => d[1][1] + 12).text(d => OUTER[d[0]]);
    svg.selectAll("path.county").data(feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", d => "county" + (norm(d.properties.COUNTYNAME) === S.county ? " sel" : ""))
      .attr("d", path)
      .attr("fill", d => col(mapValue(norm(d.properties.COUNTYNAME))) || cssVar("--empty"))
      .on("mousemove", (ev, d) => {
        const c = norm(d.properties.COUNTYNAME); const st = stats(c);
        const v = mapValue(c);
        const at = S.mapStat === "min" ? st.minAt : S.mapStat === "max" ? st.maxAt : null;
        const ex = E.find(x => x.id === S.mapStat); const xv = ex && value(ex, c);
        const votesLine = at ? `<div class="row"><span>得票數</span><b>${fmtN(at.votes)}</b></div><div class="muted">出現在 ${at.e.label}</div>`
          : xv ? `<div class="row"><span>得票數</span><b>${fmtN(xv.votes)}</b></div>` : "";
        showTip(ev, `<b>${c}</b><div class="row"><span>${statName}</span><b>${fmt(v)}${isPctMetric() ? "%" : ""}</b></div>` + votesLine +
          `<div class="muted">基本盤 ${fmt(st.min)}・中位 ${fmt(st.median)}・最高 ${fmt(st.max)}（${st.n} 次）</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { S.county = norm(d.properties.COUNTYNAME); update(); });
    svg.selectAll("path.county.sel").raise();
    const lbl = feats.filter(f => mapValue(norm(f.properties.COUNTYNAME)) != null);
    svg.selectAll("text.val").data(lbl, d => d.properties.COUNTYCODE).join("text").attr("class", "val")
      .attr("x", d => path.centroid(d)[0]).attr("y", d => path.centroid(d)[1])
      .attr("text-anchor", "middle").attr("dy", "0.35em")
      .text(d => S.metric === "votes" ? "" : fmt(mapValue(norm(d.properties.COUNTYNAME))));
    $("#legend").innerHTML = `<span>0</span><span class="bar" style="background:linear-gradient(90deg,${col(0)},${col(maxV / 2)},${col(maxV)})"></span><span>${fmt(maxV)}</span>` +
      `<span>${METRICS.find(m => m.id === S.metric).name}・${selected().length} 次選舉</span>`;
  }
  const norm = s => s.replace(/台/g, "臺");

  /* ---------- 趨勢圖 ---------- */
  /* 時間軸位置：同年多場選舉依實際日期先後排開 */
  function xPos(e) {
    if (e.type === "local") return e.year + 0.88;
    if (e.year === 2008) return e.type === "party" ? 2008.04 : 2008.22;
    if (e.year >= 2012) return e.year + (e.type === "party" ? 0.14 : 0.04);
    return e.year + 0.22;
  }
  function renderChart() {
    const el = $("#chart");
    const both = S.metric === "both";
    el.style.height = both ? "560px" : "360px";
    const w = el.clientWidth || 600, h = el.clientHeight || (both ? 560 : 360);
    const c = S.county;
    $("#detailTitle").textContent = `${c}・${METRICS.find(x => x.id === S.metric).name}`;
    if (S.chartMode === "party") S.chartMode = "all";
    const els = E.filter(e => e.type !== "party" && (S.chartMode === "all" || e.type === S.chartMode)).sort((a, b) => xPos(a) - xPos(b));
    const showIds = S.party === "WHITE" ? ["KMT", "DPP", "WHITE"] : ["KMT", "DPP", "TPP"];
    if (!showIds.includes(S.party)) showIds.push(S.party);
    // 每個政黨一條線，總統／不分區／縣市長依時間串起來，用點的形狀區分
    const series = [];
    for (const pid of showIds) {
      const p = PARTIES.find(x => x.id === pid);
      const pts = els.map(e => ({ e, x: value(e, c, pid, "elec") })).filter(d => d.x)
        .map(d => ({ e: d.e, t: xPos(d.e), elec: d.x.v, share: d.x.votes / d.x.r.valid * 100, votes: d.x.votes }));
      if (pts.length) series.push({ p, pts });
    }
    const abs = els.map(e => { const r = row(e, c); const v = (1 - r.voters / r.electors) * 100; return { e, t: xPos(e), elec: v, abst: true }; });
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
        const symOf = t => ({ circle: d3.symbolCircle, diamond: d3.symbolDiamond, square: d3.symbolSquare })[TYPES[t].sym];
        g.selectAll(".pt").data(s.pts).join("path").attr("class", "pt")
          .attr("fill", s.p.color).attr("stroke", cssVar("--card")).attr("stroke-width", 1.5).attr("opacity", isAbs ? 0.7 : 1)
          .attr("d", d => d3.symbol(symOf(d.e.type), sz * sz * (d.e.type === "party" ? 1.3 : 1.05))())
          .attr("transform", d => `translate(${x(d.t)},${y(d[P.key])})`)
          .on("mousemove", (ev, d) => showTip(ev, d.abst
            ? `<b>${c}｜${d.e.label}</b><div class="row"><span>未投票</span><b>${d.elec.toFixed(1)}%</b></div>`
            : chartTip(d.e, c, s.p.id)))
          .on("mouseleave", hideTip);
        const last = s.pts[s.pts.length - 1];
        labels.push({ x: x(last.t) + 8, y: y(last[P.key]), s, isSel });
      }
      labels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
      for (const l of labels) svg.append("text").attr("x", l.x).attr("y", l.y).attr("dy", "0.35em")
        .attr("fill", l.s.p.color).attr("font-size", 12).attr("font-weight", l.isSel ? 700 : 500).text(l.s.p.name);
    }
  }
  function progLine(e, c) {
    const pv = e.provisional; if (!pv || pv.done) return "";
    const pr = c === NATION ? pv.progress : e.counties[c]?.progress;
    return `<div style="color:#d9822b">⚠ 開票中 ${pr}%（${pv.source}），數字仍會變動</div>`;
  }
  function chartTip(e, c, pid) {
    const r = row(e, c); const p = PARTIES.find(x => x.id === pid); const x = value(e, c, pid, "elec");
    let h = `<b>${c}｜${e.label}</b>${progLine(e, c)}<div class="row"><span>${p.name}</span><b>${d3.format(",")(x.votes)} 票</b></div>` +
      `<div class="row"><span>佔選舉人數</span><b>${(x.votes / r.electors * 100).toFixed(1)}%</b></div>` +
      `<div class="row"><span>得票率</span><b>${(x.votes / r.valid * 100).toFixed(1)}%</b></div>`;
    if (c !== NATION) h += `<div class="muted">${x.cands.map(k => k.name + (k.district ? `（${k.district}）` : "")).join("、")}</div>`;
    return h;
  }

  /* ---------- 候選人明細 ---------- */
  function renderCands() {
    const c = S.county;
    $("#candTitle").textContent = `${c}・候選人明細`;
    const els = [...E].sort((a, b) => b.year - a.year || TYPES[a.type].rank - TYPES[b.type].rank);
    let h = `<thead><tr><th>選舉</th><th>候選人</th><th>政黨</th><th class="num">得票數</th><th class="num">得票率</th><th class="num">佔選舉人數</th><th></th></tr></thead><tbody>`;
    for (const e of els) {
      const r = row(e, c); if (!r) continue;
      let cands = r.cands;
      if (c === NATION) {
        if (e.type === "local") continue;
        const agg = {}; r.cands.forEach(k => { const a = agg[k.name] ||= { ...k, votes: 0 }; a.votes += k.votes; });
        cands = Object.values(agg).sort((a, b) => b.votes - a.votes);
      }
      if (e.type === "party") cands = cands.filter(k => k.votes / r.valid >= 0.01 || k.elected);
      const maxVotes = d3.max(cands, k => k.votes);
      cands.forEach((k, i) => {
        h += `<tr>`;
        if (i === 0) h += `<td rowspan="${cands.length}" style="vertical-align:top"><b>${e.label}</b><br><span class="hint">選舉人 ${d3.format(",")(r.electors)}<br>投票率 ${fmtPct(r.voters / r.electors)}</span>${progLine(e, c)}</td>`;
        const share = k.votes / r.valid, el = k.votes / r.electors;
        h += `<td class="${k.elected ? "win" : ""}">${k.name}${k.district && c !== NATION ? ` <span class="hint">${k.district}</span>` : ""}</td>` +
          `<td><span class="dot" style="background:${PARTY_COLOR[k.party]}"></span> ${k.party === "OTH" ? k.partyName : PARTY_NAME[k.party]}</td>` +
          `<td class="num">${d3.format(",")(k.votes)}</td><td class="num">${fmtPct(share)}</td><td class="num">${fmtPct(el)}</td>` +
          `<td><span class="bar" style="width:${Math.round(k.votes / maxVotes * 80)}px;background:${PARTY_COLOR[k.party]}"></span>${k.elected ? (e.type === "party" ? " 獲席次" : " 當選") : ""}</td></tr>`;
      });
    }
    $("#candTbl").innerHTML = h + "</tbody>";
  }

  /* ---------- 選舉結果演變 ---------- */
  const EVO = { type: "all", idx: -1, timer: null };
  const WHITE_NAMES = ["柯文哲", "黃珊珊"];
  const effParty = k => WHITE_NAMES.includes(k.name) ? "TPP" : k.party;
  const partyLabel = (pc, k) => pc === "OTH" ? k.partyName : PARTY_NAME[pc];
  function evoList() { return E.filter(e => e.type !== "party" && (EVO.type === "all" || e.type === EVO.type)); }
  function countyWinner(r) {
    // 縣市合併前（例如臺中縣＋臺中市）各自取最高票者
    const groups = d3.group(r.cands, k => k.district || "");
    const winners = [...groups.values()].map(cs => {
      const s = [...cs].sort((a, b) => b.votes - a.votes);
      const valid = d3.sum(cs, k => k.votes);
      return { k: s[0], margin: (s[0].votes - (s[1] ? s[1].votes : 0)) / valid };
    });
    const byParty = d3.rollup(winners, v => d3.sum(v, w => w.k.votes), w => effParty(w.k));
    const party = [...byParty].sort((a, b) => b[1] - a[1])[0][0];
    return { party, winners, margin: d3.mean(winners.filter(w => effParty(w.k) === party), w => w.margin) };
  }
  function evoGeo(w, h) {
    const feats = topojson.feature(topo, topo.objects.counties).features;
    const OUTER = { "09007": "連江縣", "09020": "金門縣" };
    const mainF = feats.filter(f => !OUTER[f.properties.COUNTYCODE]);
    const iw = Math.min(100, w * 0.22), ih = Math.min(78, h * 0.16);
    const boxes = { "09007": [6, 6, iw, ih], "09020": [6, 12 + ih, iw, ih] };
    const proj = d3.geoMercator().fitExtent([[iw * 0.6, 50], [w - 6, h - 6]], { type: "FeatureCollection", features: mainF });
    const paths = { main: d3.geoPath(proj) };
    for (const [code, [bx, by, bw, bh]] of Object.entries(boxes)) {
      const f = feats.find(x => x.properties.COUNTYCODE === code);
      paths[code] = d3.geoPath(d3.geoMercator().fitExtent([[bx + 8, by + 16], [bx + bw - 8, by + bh - 6]], f));
    }
    const path = d => (paths[d.properties.COUNTYCODE] || paths.main)(d);
    return { feats, boxes, OUTER, path };
  }
  function renderEvoControls() {
    const list = evoList();
    const seg = $("#evoType"); seg.innerHTML = "";
    [["all", "總統＋縣市長"], ["president", "總統"], ["local", "縣市長"]].forEach(([id, n]) =>
      seg.append(pill(n, { checked: EVO.type === id, onClick: () => {
        const cur = list[EVO.idx]; EVO.type = id;
        const nl = evoList(); const j = cur ? nl.findIndex(e => e.year >= cur.year) : -1;
        EVO.idx = j < 0 ? nl.length - 1 : j; renderEvoControls(); renderEvo(false);
      } })));
    const sl = $("#evoSlider"); sl.max = list.length - 1;
    if (EVO.idx < 0 || EVO.idx >= list.length) EVO.idx = list.length - 1;
    sl.value = EVO.idx;
    sl.oninput = () => { stopEvo(); EVO.idx = +sl.value; renderEvo(true); };
    const tk = $("#evoTicks");
    tk.innerHTML = list.map((e, i) => `<span style="left:${list.length > 1 ? i / (list.length - 1) * 100 : 0}%;${i === 0 ? "transform:none" : ""}">${e.year}${e.type === "president" ? "●" : "■"}</span>`).join("");
    $("#evoPlay").onclick = () => EVO.timer ? stopEvo() : playEvo();
  }
  function playEvo() {
    const list = evoList();
    if (EVO.idx >= list.length - 1) { EVO.idx = 0; renderEvo(true); }
    $("#evoPlay").textContent = "❚❚ 暫停";
    EVO.timer = setInterval(() => {
      if (EVO.idx >= evoList().length - 1) return stopEvo();
      EVO.idx++; renderEvo(true);
    }, 1700);
  }
  function stopEvo() { clearInterval(EVO.timer); EVO.timer = null; $("#evoPlay").textContent = "▶ 播放"; }
  function renderEvo(animate) {
    const list = evoList(); const e = list[EVO.idx]; if (!e) return;
    $("#evoSlider").value = EVO.idx;
    const el = $("#evoMap"); const w = el.clientWidth || 500, h = el.clientHeight || 520;
    const G = evoGeo(w, h);
    const lo = cssVar("--empty") || "#f0efea";
    const win = {}; for (const c of COUNTIES) if (e.counties[c]) win[c] = countyWinner(e.counties[c]);
    const fillOf = c => {
      const wv = win[c]; if (!wv) return lo;
      const t = 0.35 + Math.min(wv.margin / 0.4, 1) * 0.65;
      return d3.interpolateLab(lo, PARTY_COLOR[wv.party] || PARTY_COLOR.OTH)(t);
    };
    const svg = d3.select(el).selectAll("svg").data([0]).join("svg").attr("viewBox", `0 0 ${w} ${h}`);
    svg.selectAll("rect.inset").data(Object.entries(G.boxes)).join("rect").attr("class", "inset")
      .attr("x", d => d[1][0]).attr("y", d => d[1][1]).attr("width", d => d[1][2]).attr("height", d => d[1][3]).attr("rx", 6);
    svg.selectAll("text.inset-l").data(Object.entries(G.boxes)).join("text").attr("class", "inset-l")
      .attr("x", d => d[1][0] + 6).attr("y", d => d[1][1] + 12).text(d => G.OUTER[d[0]]);
    const paths = svg.selectAll("path.county").data(G.feats, d => d.properties.COUNTYCODE).join("path")
      .attr("class", "county").attr("d", G.path)
      .on("mousemove", (ev, d) => {
        const c = norm(d.properties.COUNTYNAME); const r = e.counties[c]; const wv = win[c]; if (!r) return;
        let t = `<b>${c}｜${e.label}</b><div class="muted">投票率 ${fmtPct(r.voters / r.electors)}</div>` + progLine(e, c);
        const top = [...r.cands].sort((a, b) => b.votes - a.votes).slice(0, 4);
        t += top.map(k => `<div class="row"><span><span class="dot" style="background:${PARTY_COLOR[effParty(k)]}"></span> ${k.name}${k.district ? `（${k.district}）` : ""}</span><b>${(k.votes / r.electors * 100).toFixed(1)}%・${fmtN(k.votes)}</b></div>`).join("");
        if (wv.winners.length > 1) t += `<div class="muted">合併前兩縣市分別計算</div>`;
        showTip(ev, t + `<div class="muted">數字＝佔選舉人數・得票數</div>`);
      })
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { S.county = norm(d.properties.COUNTYNAME); update(); document.querySelector(".detail-card").scrollIntoView({ behavior: "smooth" }); });
    (animate ? paths.transition().duration(650) : paths).attr("fill", d => fillOf(norm(d.properties.COUNTYNAME)));

    $("#evoLabel").innerHTML = `<div class="big">${e.label.split(" ")[0]}</div><div class="sub">${typeName(e.type)}選舉</div>` +
      (e.provisional && !e.provisional.done ? `<div class="sub" style="color:#d9822b">開票中 ${e.provisional.progress}%・公視即時</div>` : "");
    // 縣市數
    const tally = d3.rollup(Object.values(win), v => v.length, w => w.party);
    const order = ["KMT", "DPP", "TPP", "PFP", "NP", "NPSU", "TSU", "IND", "OTH"];
    const rows = order.filter(p => tally.get(p)).map(p => [p, tally.get(p)]);
    $("#evoTally").innerHTML = rows.map(([p, n]) => `<div class="tally-row"><span><span class="dot" style="background:${PARTY_COLOR[p]}"></span> ${PARTY_NAME[p]}</span>` +
      `<span class="track"><span class="fill" style="display:block;width:${n / COUNTIES.length * 100}%;background:${PARTY_COLOR[p]}"></span></span><span class="n">${n} <small>/ ${COUNTIES.length}</small></span></div>`).join("");
    // 全國得票
    const nat = e.__nation;
    const byP = d3.rollups(nat.cands, v => d3.sum(v, k => k.votes), k => effParty(k)).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const mx = byP[0][1];
    $("#evoVotes").innerHTML = byP.map(([p, v]) => `<div class="tally-row"><span><span class="dot" style="background:${PARTY_COLOR[p]}"></span> ${PARTY_NAME[p]}</span>` +
      `<span class="track"><span class="fill" style="display:block;width:${v / mx * 100}%;background:${PARTY_COLOR[p]}"></span></span><span class="n">${(v / nat.electors * 100).toFixed(1)}%</span></div>` +
      `<div class="note" style="margin:-4px 0 8px 84px">${fmtN(v)} 票</div>`).join("") +
      `<p class="note">%＝佔全國選舉人數（${fmtN(nat.electors)}）</p>`;
  }

  /* ---------- 議會／立法院席次 ---------- */
  const SEAT = { body: "council", ly: "Y2024", council: "C2022" };
  const SEAT_ORDER = ["KMT", "NP", "PFP", "NPSU", "TPP", "IND", "OTH", "NPP", "TSP", "TSU", "DPP"];
  const seatName = (code, name) => code === "OTH" ? name : PARTY_NAME[code];
  function stackHTML(items, total, half) {
    const segs = [...items].sort((a, b) => SEAT_ORDER.indexOf(a[0]) - SEAT_ORDER.indexOf(b[0]) || b[2] - a[2]);
    return `<div class="stack">` + segs.map(([c, n, k]) => {
      const w = k / total * 100;
      return `<span style="width:${w}%;background:${PARTY_COLOR[c] || PARTY_COLOR.OTH}" data-tip="${seatName(c, n)} ${k} 席（${w.toFixed(1)}%）">${w >= 6 ? k : ""}</span>`;
    }).join("") + (half ? `<i class="half"></i>` : "") + `</div>`;
  }
  function seatTip(root) {
    root.querySelectorAll(".stack span").forEach(sp => {
      sp.onmousemove = ev => {
        const row = sp.closest("[data-label]");
        showTip(ev, `<b>${row ? row.dataset.label : ""}</b><div>${sp.dataset.tip}</div>`);
      };
      sp.onmouseleave = hideTip;
    });
  }
  function seatLegend(lists) {
    const used = new Map();
    lists.forEach(l => l.forEach(([c, n]) => { if (c !== "OTH") used.set(c, PARTY_NAME[c]); else used.set("OTH", "其他政黨"); }));
    return `<div class="seat-legend">` + SEAT_ORDER.filter(c => used.has(c)).map(c =>
      `<span><i class="dot" style="background:${PARTY_COLOR[c]}"></i>${used.get(c)}</span>`).join("") + `</div>`;
  }
  function renderSeats() {
    if (!SEATS) return;
    const bs = $("#seatBody"); bs.innerHTML = "";
    [["council", "縣市議會"], ["ly", "立法院"]].forEach(([id, n]) =>
      bs.append(pill(n, { checked: SEAT.body === id, onClick: () => { SEAT.body = id; renderSeats(); } })));
    const ys = $("#seatYears"); ys.innerHTML = "";
    const main = $("#seatMain"), det = $("#seatDetail");
    if (SEAT.body === "council") {
      SEATS.councils.forEach(cy => ys.append(pill(cy.label, { checked: SEAT.council === cy.id,
        onClick: () => { SEAT.council = cy.id; renderSeats(); } })));
      const cy = SEATS.councils.find(x => x.id === SEAT.council);
      let h = seatLegend([cy.national]);
      h += `<div class="seat-row nation" data-label="全國議員 ${cy.label}"><span class="seat-name">全國合計</span>${stackHTML(cy.national, cy.total)}<span class="seat-total">${cy.total}</span></div>`;
      for (const c of COUNTIES) {
        const it = cy.byCounty[c]; if (!it) continue;
        const tot = d3.sum(it, x => x[2]);
        h += `<div class="seat-row clickable ${S.county === c ? "on" : ""}" data-c="${c}" data-label="${c}議會 ${cy.label}"><span class="seat-name">${c}</span>${stackHTML(it, tot, true)}<span class="seat-total">${tot}</span></div>`;
      }
      main.innerHTML = h;
      main.querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => { S.county = r.dataset.c; update(); });
      // 選定縣市的歷屆議會
      const c = S.county === NATION ? null : S.county;
      if (c) {
        let d = `<h3>${c}議會歷屆席次</h3>`;
        for (const x of SEATS.councils) {
          const it = x.byCounty[c]; if (!it) continue;
          const tot = d3.sum(it, k => k[2]);
          d += `<div class="seat-row" data-label="${c}議會 ${x.label}"><span class="seat-name">${x.label}</span>${stackHTML(it, tot, true)}<span class="seat-total">${tot}</span></div>`;
        }
        det.innerHTML = d;
      } else det.innerHTML = `<p class="note">點選上方縣市（或在地圖、表格選縣市），可看該縣市議會歷屆席次變化。</p>`;
      $("#seatNote").textContent = "每列以該議會總席次為 100%；虛線為過半門檻。2010 年前合併的縣市為原縣、市議會加總。";
    } else {
      let h = seatLegend(SEATS.legislature.map(x => x.national));
      for (const y of SEATS.legislature) {
        h += `<div class="seat-row clickable ${SEAT.ly === y.id ? "on" : ""}" data-y="${y.id}" data-label="立法院 ${y.label}"><span class="seat-name">${y.label}${y.note ? " <small>*</small>" : ""}</span>${stackHTML(y.national, y.total, true)}<span class="seat-total">${y.total}</span></div>`;
      }
      main.innerHTML = h;
      main.querySelectorAll(".seat-row.clickable").forEach(r => r.onclick = () => { SEAT.ly = r.dataset.y; renderSeats(); });
      const y = SEATS.legislature.find(x => x.id === SEAT.ly);
      const p = y.parts;
      let d = `<h3>${y.label} 各縣市區域立委</h3><p class="note" style="margin:-4px 0 8px">區域 ${p["區域"]} 席・原住民 ${p["原住民"]} 席${p["不分區"] ? `・不分區 ${p["不分區"]} 席` : ""}（原住民與不分區為全國選區，不列入縣市）</p><div class="seat-grid">`;
      for (const c of COUNTIES) {
        const it = y.byCounty[c]; if (!it) continue;
        const tot = d3.sum(it, k => k[2]);
        d += `<div class="seat-row" data-label="${c} ${y.label}"><span class="seat-name">${c}</span>${stackHTML(it, tot)}<span class="seat-total">${tot}</span></div>`;
      }
      det.innerHTML = d + "</div>";
      $("#seatNote").textContent = "點選屆次看各縣市區域立委。虛線為過半門檻。＊1995–2004 年資料庫未收錄全國不分區及僑選席次，該幾屆僅含區域＋原住民席次。";
    }
    seatTip(main); seatTip(det);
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

  function update() {
    renderControls(); renderTable(); renderMap(); renderChart(); renderCands(); renderSeats(); writeHash();
  }

  Promise.all([fetch("data/elections.json").then(r => r.json()), fetch("data/counties-10t.json").then(r => r.json()),
    fetch("data/seats.json").then(r => r.json()).catch(() => null)])
    .then(([d, t, st]) => {
      D = d; topo = t; COUNTIES = d.counties; SEATS = st;
      E = d.elections.sort((a, b) => a.year - b.year || TYPES[a.type].rank - TYPES[b.type].rank);
      E.forEach(e => e.__nation = nationRow(e));
      E.forEach(e => { if (e.provisional && !e.provisional.done) e.label += "（開票中）"; });
      S.sel = new Set(E.map(e => e.id));
      readHash();
      update();
      renderEvoControls(); renderEvo(false);
      let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { renderMap(); renderChart(); renderEvo(false); }, 150); });
      matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", update);
    })
    .catch(err => { document.querySelector("main").insertAdjacentHTML("afterbegin", `<p class="card">資料載入失敗：${err}</p>`); });
})();
