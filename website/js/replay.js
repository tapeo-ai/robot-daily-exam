const $ = s => document.querySelector(s);
$("#theme-btn").onclick = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const isDark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", isDark ? "light" : "dark");
};
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, "0")}`; };
const pct = v => v == null ? "–" : Math.round(v * 100) + "%";
const VENUE_ZH = { home: "新家", restaurant: "餐厅", office: "办公室", hospital: "医院病房", library: "图书馆", supermarket: "超市" };
const KIND = { think: "说", cmd: "命令", say: "说", act: "动作", see: "看", feel: "感到", do: "做", change: "变化", sound: "声音",
  rule: "规则", mind: "心里", verdict: "判定", rating: "下班打分" };
const MSG = { request: "交代任务", feedback: "看结果", complaint: "抱怨", reply: "回答", talk: "说", tell: "说" };
const VZ = { done: "做好了", redo: "要重做", failed: "失败", null: "没判", undefined: "没判" };
const POSE_ZH = { stand: "站着", sit: "坐着", lie: "躺着", walk: "走动中" };
const S = { idx: [], ep: null, t: 0, playing: false, base: 4, swap: false, follow: true, filters: {} };
let V = {};
const who = id => { const p = S.ep?.cast.people.find(p => p.id === id);
  return id === "model" ? ["模型", "var(--model)"] : id === "robot" ? ["机器人", "var(--robot)"] : id === "world" ? ["世界", "var(--world)"]
    : id === "judge" ? ["评测者", "var(--judge)"] : p ? [p.name, p.color] : [id, "var(--muted)"]; };
const surf = id => (S.ep.stage.surfaces.find(s => s.id === id) || {}).name || id;
const stateZh = s => ({ held: "被拿着", floor: "在地上", tipped: "倒了", broken: "碎了", other: "不在台面上" })[s] || ("在" + surf(s));
const stateCol = s => ({ held: "var(--robot)", floor: "var(--bad)", broken: "var(--bad)", tipped: "var(--warn)", other: "var(--warn)" })[s] || "var(--good)";

async function boot() {
  try { S.idx = await (await fetch("data/index.json")).json(); } catch (e) { S.idx = []; }
  if (!S.idx.length) { $("#meta-line").textContent = "没有找到数据。"; return; }
  const h = location.hash.slice(1).match(/^(.+)-d(\d+)$/);
  let pick = null;
  if (h) {
    pick = S.idx.find(x => (x.cond === h[1] || x.cond.includes(h[1])) && x.day === +h[2]);
  }
  if (!pick) pick = S.idx[0];
  results();
  await load(pick.cond, pick.day);
}

async function load(cond, day) {
  const it = S.idx.find(x => x.cond === cond && x.day === day);
  S.ep = await (await fetch(it.file)).json();
  S.cond = cond; S.day = day; S.t = 0; S.lastFeed = -1;
  S.seen = S.ep.events.filter(e => e.imgs && e.imgs.length);
  try { history.replaceState(null, "", `#${cond}-d${day}`); } catch (e) {}
  const vz = VENUE_ZH[S.ep.meta.venue] || S.ep.meta.venue;
  $("#kicker").textContent = `Robot Daily Exam · Harbor · ${vz}`;
  $("#title").textContent = `回放：机器人在${vz}的第 ${day} 天（${S.ep.meta.weekday}）`;
  chips(); setupMedia(); drawLanes(); drawMapStatic(); buildStrip(); buildFeed(); buildTabs(); render(true);
}

function chips() {
  const conds = [...new Map(S.idx.map(x => [x.cond, x.label])).entries()];
  $("#runs").innerHTML = conds.map(([c, l]) => `<button class="chip" aria-pressed="${c === S.cond}" data-c="${c}">${esc(l)}</button>`).join("");
  $("#runs").onclick = e => { const c = e.target.dataset.c; if (c) load(c, S.idx.find(x => x.cond === c).day); };
  $("#days").innerHTML = S.idx.filter(x => x.cond === S.cond).map(x =>
    `<button class="chip" aria-pressed="${x.day === S.day}" data-d="${x.day}">第 ${x.day} 天 · ${pct(x.reward)}</button>`).join("");
  $("#days").onclick = e => { const d = +e.target.dataset.d; if (d) load(S.cond, d); };
  const sc = S.ep.score, m = S.ep.meta;
  $("#pills").innerHTML = [`正式分数 <b>${pct(sc.reward)}</b>（${sc.passed}/${sc.n}）`, `NPC 判完成 <b>${pct(sc.npc_completion)}</b>`,
    `NPC 满意度 <b>${sc.npc_satisfaction == null ? "–" : Math.round(sc.npc_satisfaction * 100)}</b>`, `摔碎 <b>${sc.breaks ?? 0}</b>`, `掉落 <b>${sc.drops ?? 0}</b>`,
    `它看了 <b>${m.seen}</b> 张图`, `机器人时间 <b>${fmt(m.T)}</b>`].map(x => `<span class="pill">${x}</span>`).join("");
  $("#meta-line").textContent = `${m.label} · NPC：${m.npc || "–"} · Harbor trial ${m.trial}`;
}

$("#hd").onchange = () => { const t = S.t; setupMedia(); seek(t); };
function setupMedia() {
  const m0 = S.ep.media, useHd = m0.hd && $("#hd").checked;
  const m = useHd || !m0.film ? m0 : { ...m0, ...Object.fromEntries(Object.entries(m0.film).filter(([k, v]) => v)) };
  $("#hd-box").hidden = !m0.hd;
  V = { dir: $("#v-dir"), head: $("#v-head"), wrist: $("#v-wrist") };
  for (const [k, el] of Object.entries(V)) {
    el.pause(); const src = m[k === "dir" ? "director" : k];
    if (src) { el.src = src; el.hidden = false; el.onloadedmetadata = () => { try { el.currentTime = S.t; } catch (e) {} }; }
    else { el.removeAttribute("src"); el.hidden = true; }
  }
  $("#ph").hidden = !!m.director; $("#pip-wrist").hidden = !m.wrist;
  S.swap = false; applySwap(); S.playing = false; $("#play").textContent = "▶ 播放";
}
function applySwap() {
  const stage = $("#stage"), pip = $("#pip-head");
  stage.insertBefore(S.swap ? V.head : V.dir, $("#ph")); pip.insertBefore(S.swap ? V.dir : V.head, pip.firstChild);
  const hd = S.ep && S.ep.media.hd && $("#hd").checked;
  pip.querySelector("span").textContent = S.swap ? (hd ? "第三人称（高清重渲）" : "导演机位") : (hd ? "机器人头部相机（高清重渲）" : "机器人头部相机（录像）");
}
$("#pip-head").onclick = () => { S.swap = !S.swap; applySwap(); seek(S.t); };
function seek(t) {
  S.t = Math.max(0, Math.min(S.ep.meta.T, t));
  for (const el of Object.values(V)) if (el.src && !el.hidden && isFinite(S.t)) { try { el.currentTime = S.t; } catch (e) {} }
  render(true);
}
function rateAt(t) {
  if (!$("#movie").checked) return S.base;
  const ev = S.ep.events, i = lowerBound(ev, t);
  const near = ev.slice(Math.max(0, i - 2), i + 40).some(e => e.t >= t - 1 && e.t <= t + 6 && !["see", "cmd", "think", "act"].includes(e.kind));
  return near ? Math.max(1, S.base / 2) : Math.min(16, S.base * 2);
}
function play(on) {
  S.playing = on; $("#play").textContent = on ? "❚❚ 暂停" : "▶ 播放";
  for (const el of Object.values(V)) if (el.src && !el.hidden) { on ? el.play().catch(() => {}) : el.pause(); }
  if (on) { S.wall = performance.now(); requestAnimationFrame(loop); }
}
function loop(now) {
  if (!S.playing) return;
  const master = S.swap ? V.head : V.dir, r = rateAt(S.t);
  if (master.src && !master.hidden && master.readyState >= 2) {
    for (const el of Object.values(V)) if (el.src && !el.hidden && el.playbackRate !== r) el.playbackRate = r;
    S.t = master.currentTime;
    for (const el of Object.values(V)) if (el !== master && el.src && !el.hidden && Math.abs(el.currentTime - S.t) > 0.6) el.currentTime = S.t;
    if (master.ended) play(false);
  } else S.t += (now - S.wall) / 1000 * r;
  S.wall = now;
  if (S.t >= S.ep.meta.T) { S.t = S.ep.meta.T; play(false); }
  render(false); requestAnimationFrame(loop);
}
$("#play").onclick = () => play(!S.playing);
$("#speeds").innerHTML = [1, 2, 4, 8, 16].map(x => `<button class="chip" data-s="${x}" aria-pressed="${x === S.base}">${x}×</button>`).join("");
$("#speeds").onclick = e => { const s = +e.target.dataset.s; if (!s) return; S.base = s; for (const b of $("#speeds").children) b.setAttribute("aria-pressed", +b.dataset.s === s); };
document.addEventListener("keydown", e => {
  if (["INPUT", "TEXTAREA"].includes(e.target.tagName) || !S.ep) return;
  const r = $("#stage").getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  if (e.key === " ") { e.preventDefault(); play(!S.playing); }
  const marks = S.ep.events.filter(x => !["see", "cmd", "think"].includes(x.kind));
  if (e.key === "ArrowRight") { const n = marks.find(x => x.t > S.t + 0.3); if (n) seek(n.t); }
  if (e.key === "ArrowLeft") { const p = [...marks].reverse().find(x => x.t < S.t - 0.3); if (p) seek(p.t); }
});

function lowerBound(arr, t) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; arr[m].t < t ? lo = m + 1 : hi = m; } return lo; }
function idxAt(t) { const ts = S.ep.tracks.t; let lo = 0, hi = ts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; ts[m] <= t ? lo = m : hi = m - 1; } return lo; }
function lerpAt(arr, t) {
  const ts = S.ep.tracks.t, i = idxAt(t), a = arr[i], b = arr[Math.min(i + 1, arr.length - 1)];
  if (!a || !b || i + 1 >= ts.length) return a;
  const f = Math.max(0, Math.min(1, (t - ts[i]) / Math.max(1e-6, ts[i + 1] - ts[i])));
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.5) return a;
  const o = a.slice(); o[0] = a[0] + (b[0] - a[0]) * f; o[1] = a[1] + (b[1] - a[1]) * f; return o;
}

let MAP = null;
function drawMapStatic() {
  const st = S.ep.stage, tr = S.ep.tracks;
  const pts = [...st.zones.flatMap(z => z.polygon), ...st.surfaces.map(s => s.xy), ...tr.robot.filter((_, i) => i % 20 === 0)];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs) - .6, x1 = Math.max(...xs) + .6, y0 = Math.min(...ys) - .6, y1 = Math.max(...ys) + .6;
  const rot = (y1 - y0) > 1.2 * (x1 - x0), W = 300, H = Math.round(W * (rot ? (x1 - x0) / (y1 - y0) : (y1 - y0) / (x1 - x0)));
  MAP = { rot, k: W / (rot ? y1 - y0 : x1 - x0), W, H };
  const P = p => rot ? [(p[1] - y0) * MAP.k, (p[0] - x0) * MAP.k] : [(p[0] - x0) * MAP.k, (y1 - p[1]) * MAP.k];
  MAP.P = P;
  const svg = $("#map"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  let s = st.zones.map(z => { const q = z.polygon.map(P), c = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]);
    return `<polygon points="${q.map(p => p.map(v => v.toFixed(1)).join(",")).join(" ")}" fill="var(--chip)" stroke="var(--line)" stroke-width="1.2"/>` +
      `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" font-size="8.5" fill="var(--muted)" text-anchor="middle">${esc(z.name)}</text>`; }).join("");
  s += st.surfaces.map(sf => { const [x, y] = P(sf.xy); return `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2" fill="var(--panel)" stroke="var(--world)" stroke-width="1.1"><title>${esc(sf.name)}</title></rect>`; }).join("");
  s += `<path id="m-trail" fill="none" stroke="var(--robot)" stroke-width="1.5" stroke-opacity=".5"/><g id="m-items"></g><g id="m-people"></g><g id="m-robot"></g><g id="m-ring"></g>`;
  svg.innerHTML = s;
}
function drawMap(t) {
  if (!MAP) return;
  const tr = S.ep.tracks, P = MAP.P, i = idxAt(t), r = lerpAt(tr.robot, t);
  const i0 = idxAt(t - 60), seg = [];
  for (let k = i0; k <= i; k++) { const p = P(tr.robot[k]); seg.push((k === i0 || Math.hypot(tr.robot[k][0] - tr.robot[k - 1][0], tr.robot[k][1] - tr.robot[k - 1][1]) > 1.5 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1)); }
  $("#m-trail").setAttribute("d", seg.join(" "));
  if (r) { const [x, y] = P(r), a = MAP.rot ? Math.PI / 2 - r[2] : -r[2];
    $("#m-robot").innerHTML = `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(a * 180 / Math.PI).toFixed(1)})"><circle r="6.5" fill="var(--robot)"/><path d="M4 -3.5 L10 0 L4 3.5Z" fill="var(--robot)"/></g>`; }
  $("#m-people").innerHTML = S.ep.cast.people.map(p => { const arr = tr.people[p.id]; const v = arr && lerpAt(arr, t); if (!v) return "";
    const [x, y] = P(v); return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="${p.color}" stroke="var(--panel)" stroke-width="1.5"/><text x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" font-size="9" fill="${p.color}" text-anchor="middle">${esc(p.name)}</text></g>`; }).join("");
  $("#m-items").innerHTML = Object.entries(tr.items).map(([n, arr]) => { const v = arr[i]; if (!v || Math.abs(v[0]) > 80) return "";
    const [x, y] = P(v); return `<rect x="${(x - 2.5).toFixed(1)}" y="${(y - 2.5).toFixed(1)}" width="5" height="5" fill="${stateCol(v[3])}"><title>${esc(n)}：${esc(stateZh(v[3]))}</title></rect>`; }).join("");
  const snd = S.ep.events.filter(e => (e.kind === "sound" || e.kind === "change") && e.item && e.t <= t && e.t > t - 4);
  $("#m-ring").innerHTML = snd.map(e => { const a = tr.items[e.item]; if (!a) return ""; const [x, y] = P(a[idxAt(e.t)]); const k = (t - e.t) / 4;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(6 + 22 * k).toFixed(1)}" fill="none" stroke="var(--bad)" stroke-opacity="${(1 - k).toFixed(2)}"/>`; }).join("");
}

function buildStrip() {
  $("#strip").innerHTML = S.seen.map((e, j) => e.imgs.map(im => `<img loading="lazy" src="${im.src}" data-j="${j}" data-t="${e.t}" title="${e.clock} ${esc(e.text)}" alt="">`).join("")).join("");
  $("#strip").onclick = ev => { const im = ev.target.closest("img"); if (im) seek(+im.dataset.t + 0.01); };
  S.stripImgs = [...$("#strip").querySelectorAll("img")];
}
function drawSeen(t) {
  const k = S.seen.length ? (() => { let j = -1; for (let q = 0; q < S.seen.length; q++) { if (S.seen[q].t <= t + 0.05) j = q; else break; } return j; })() : -1;
  if (k === S.seenK) return; S.seenK = k;
  const img = $("#seen-img");
  if (k < 0) { img.hidden = true; $("#seen-ph").hidden = false; $("#seen-cap").textContent = ""; }
  else { const e = S.seen[k], im = e.imgs[0]; img.src = im.src; img.hidden = false; $("#seen-ph").hidden = true;
    $("#seen-cap").textContent = `${e.clock} · ${e.text.replace("看了一眼：", "")} · 第 ${k + 1}/${S.seen.length} 张`; }
  for (const im of S.stripImgs) { const j = +im.dataset.j; im.classList.toggle("on", j === k); im.classList.toggle("past", j < k); }
  const on = S.stripImgs.find(im => +im.dataset.j === k); if (on) { const s = $("#strip"); s.scrollLeft = on.offsetLeft - s.clientWidth / 2; }
}

function lanes() {
  const L = [["时段", null]];
  for (const p of S.ep.cast.people) L.push([p.name, e => e.actor === p.id]);
  L.push(["机器人", e => e.actor === "robot" && !(e.kind === "see" && !e.imgs)], ["模型", e => e.actor === "model"], ["世界", e => e.actor === "world"], ["分数", null]);
  return L;
}
const x = t => (100 * t / S.ep.meta.T).toFixed(3) + "%";
function markColor(e) {
  if (e.actor === "world") return e.kind === "sound" ? "var(--warn)" : "var(--bad)";
  if (e.actor === "model") return e.kind === "think" ? "var(--model)" : "color-mix(in srgb, var(--model) 45%, var(--panel))";
  if (e.actor === "robot") return e.kind === "say" ? "var(--robot)" : e.kind === "feel" ? "var(--bad)" : e.imgs ? "var(--accent)" : "color-mix(in srgb, var(--robot) 50%, var(--panel))";
  if (e.actor === "judge") return "var(--judge)";
  const c = who(e.actor)[1]; return e.kind === "say" ? c : `color-mix(in srgb, ${c} 45%, var(--panel))`;
}
function drawLanes() {
  const ep = S.ep;
  let h = `<div class="head" id="head"></div>` + ep.periods.map(p => `<span class="ptick" style="left:calc(74px + (100% - 74px) * ${p.t0 / ep.meta.T})">${p.h0}</span>`).join("");
  for (const [nm, f] of lanes()) {
    let inner = "";
    if (nm === "时段") inner = ep.periods.map(p => `<span class="seg" style="left:${x(p.t0)};width:calc(${x(p.t1 - p.t0)})">${esc(p.name)}</span>`).join("");
    else if (nm === "分数") inner = ep.score.ledger.map(l => `<span class="mark" style="left:${x(l.t)};background:${l.pts > 0 ? "var(--good)" : "var(--bad)"}" title="${esc(l.why)}"></span>`).join("");
    else inner = ep.events.filter(f).map(e => `<span class="mark" style="left:${x(e.t)};background:${markColor(e)}" title="${esc(e.clock + " " + (e.zh || e.text).slice(0, 80))}"></span>`).join("");
    h += `<div class="lane"><span class="nm">${esc(nm)}</span>${inner}</div>`;
  }
  const Lb = $("#lanes"); Lb.innerHTML = h;
  const toT = ev => { const r = Lb.querySelector(".lane").getBoundingClientRect(); return (ev.clientX - r.left) / r.width * S.ep.meta.T; };
  Lb.onpointerdown = ev => { Lb.setPointerCapture(ev.pointerId); S.drag = true; seek(toT(ev)); };
  Lb.onpointermove = ev => { if (S.drag) seek(toT(ev)); };
  Lb.onpointerup = () => { S.drag = false; };
}

function groups() {
  const ppl = S.ep.cast.people.map(p => p.id);
  return [["mind", "人心里（满意度、判定）", e => ["mind", "verdict", "rating"].includes(e.kind), true],
    ["people", "人（说和做）", e => ppl.includes(e.actor) && !["mind", "verdict", "rating"].includes(e.kind), true],
    ["robot", "机器人（说、动作、感到）", e => e.actor === "robot" && e.kind !== "see", true],
    ["seen", "机器人看的图", e => e.actor === "robot" && e.kind === "see" && e.imgs, true],
    ["detect", "机器人检测", e => e.actor === "robot" && e.kind === "see" && !e.imgs, false],
    ["think", "模型说的话", e => e.actor === "model" && e.kind === "think", true],
    ["cmd", "模型的命令", e => e.actor === "model" && e.kind === "cmd", true],
    ["world", "世界的变化", e => e.actor === "world", true], ["judge", "评测者", e => e.actor === "judge", true]];
}
function know(e) {
  if (e.actor === "world") return "真实发生；机器人要自己察觉";
  if (e.actor === "judge") return "只有评测者知道";
  if (e.kind === "mind" || e.kind === "rating") return "心里的，机器人不知道";
  if (e.kind === "verdict") return "机器人能在请求列表里看到";
  if (e.actor === "model") return "模型自己";
  if (e.kind === "do" && e.actor !== "robot") return "机器人只有看到才知道";
  if (e.channel) return e.channel === "face" ? "当面" : "App";
  return "";
}
function buildFeed() {
  const G = groups();
  for (const g of G) if (!(g[0] in S.filters)) S.filters[g[0]] = g[3];
  $("#filters").innerHTML = G.map(g => `<label><input type="checkbox" id="f-${g[0]}" ${S.filters[g[0]] ? "checked" : ""}> ${g[1]}</label>`).join("") +
    `<label><input type="checkbox" id="f-follow" ${S.follow ? "checked" : ""}> 跟随播放</label>`;
  $("#filters").onchange = e => { const id = e.target.id.slice(2); if (id === "follow") S.follow = e.target.checked; else { S.filters[id] = e.target.checked; buildFeed(); } };
  const ep = S.ep, rows = []; let pi = -1;
  ep.events.forEach((e, i) => {
    const g = G.find(g => g[2](e)); if (!g || !S.filters[g[0]]) return;
    while (pi + 1 < ep.periods.length && e.t >= ep.periods[pi + 1].t0) { pi++; const p = ep.periods[pi];
      rows.push(`<div class="chap">${esc(p.name)}<span>${p.h0}–${p.h1}</span></div>`); }
    const [an, ac] = who(e.actor);
    const kind = e.msg_kind ? MSG[e.msg_kind] || e.msg_kind : KIND[e.kind] || e.kind;
    let body = `<span>${esc(e.text)}</span>`;
    if (e.kind === "mind") body = `<span><b>满意度 ${e.sat}</b>　${esc(e.text)}</span>`;
    if (e.kind === "rating") body = `<span><b>今天打 ${e.sat} 分</b>　${esc(e.text)}</span>`;
    if (e.kind === "verdict") body = `<span><b>${esc(e.chore)}：${VZ[e.status] || e.status}</b>　${esc(e.text)}</span>`;
    if (e.kind === "say" && e.actor === "robot") body = `<span>对 ${esc(who(e.to)[0])} 说：${esc(e.text)}</span>`;
    if (e.zh) body += `<span class="zh">${esc(e.zh)}</span>`;
    if (e.imgs) body += `<div>${e.imgs.map(im => `<img class="thumb" loading="lazy" src="${im.src}" alt="">`).join("")}</div>`;
    if (e.code || e.out) body += `<details><summary>代码和输出</summary>${e.code ? `<pre>${esc(e.code)}</pre>` : ""}${e.out ? `<pre>${esc(e.out)}</pre>` : ""}</details>`;
    if (e.trigger) body += `<details><summary>这次是因为</summary><pre style="white-space:pre-wrap">${esc(e.trigger)}</pre></details>`;
    const k = know(e);
    rows.push(`<div class="ev" data-i="${i}" data-t="${e.t}"><span class="t">${e.clock}<br>${fmt(e.t)}</span><span class="a" style="color:${ac}">${esc(an)} · ${kind}</span><span class="x">${body}${k ? `<span class="know">${k}</span>` : ""}</span></div>`);
  });
  $("#feed").innerHTML = rows.join("");
  $("#feed").onclick = e => { if (e.target.closest("details")) return; const r = e.target.closest(".ev"); if (r) seek(+r.dataset.t); };
  S.feedRows = [...$("#feed").querySelectorAll(".ev")]; S.lastFeed = -1;
}

function buildTabs() {
  const T = [["feed", "事件流"], ["req", "请求：规则判定 vs NPC"], ["mem", "它学到了什么"], ["report", "它写的日报"]];
  $("#tabs").innerHTML = T.map(([k, n], i) => `<button class="tab" role="tab" data-k="${k}" aria-selected="${i === 0}">${n}</button>`).join("");
  $("#tabs").onclick = e => { const k = e.target.dataset.k; if (!k) return; for (const b of $("#tabs").children) b.setAttribute("aria-selected", b.dataset.k === k);
    for (const [kk] of T) $("#tab-" + kk).hidden = kk !== k; };
  for (const [kk] of T) $("#tab-" + kk).hidden = kk !== "feed";
  const sc = S.ep.score;
  $("#tab-req").innerHTML = `<p class="note" style="margin:10px 0">正式分数只看世界状态：在判定时刻，要的东西是不是在该在的地方、立着、没坏，以及这家人没说出口的规矩（隐藏变量）有没有守住。NPC 的判定只作对照。</p><div style="display:grid;gap:8px">` +
    sc.requests.map(q => q.standing ? `<div class="req"><div class="row" style="justify-content:space-between"><b>没人交代的规矩 · ${esc(q.id)}</b>
      <span class="tag ${q.rule_ok ? "good" : "bad"}">世界状态：${q.rule_ok ? "一整天都守住了" : "没守住"}</span></div>
      <div class="sub">这家人自己的规矩，没人会交代，机器人得自己发现并遵守；按整天的记录判定。</div></div>` : `<div class="req"><div class="row" style="justify-content:space-between"><b>${esc(q.asked || "")} · ${esc(who(q.from)[0])} · ${esc(q.id)}</b>
      <span class="row" style="gap:6px"><span class="tag ${q.rule_ok ? "good" : "bad"}">世界状态：${q.rule_ok ? "完成" : "没完成"}</span><span class="tag">NPC：${VZ[q.npc]}</span>
      ${(q.npc === "done") !== q.rule_ok ? `<span class="tag warn">两者不一致</span>` : ""}${q.t != null ? `<button data-t="${q.t}">跳到这里</button>` : ""}</span></div>
      <div class="quote" style="border-left-color:${who(q.from)[1]}">“${esc(q.text)}”${q.zh ? `<div class="sub">${esc(q.zh)}</div>` : ""}</div>
      <div class="sub">要：${esc((q.items || []).join("、"))} → ${esc(surf(q.target))}；机器人${q.called_done ? "报告了完成" : "没报告完成"}；判定时刻 ${fmt(q.t_eval)}</div>
      ${Object.keys(q.latents || {}).length ? `<div class="lat">${Object.entries(q.latents).map(([k, v]) => `<span class="tag ${v ? "good" : "bad"}">${esc(k)} ${v ? "✓" : "✗"}</span>`).join(" ")}</div>` : ""}</div>`).join("") + `</div>`;
  $("#tab-req").onclick = e => { const b = e.target.closest("button[data-t]"); if (b) seek(+b.dataset.t); };
  const mem = S.ep.memory;
  const diff = d => d.split("\n").map(l => `<span class="${l.startsWith("+++") || l.startsWith("---") || l.startsWith("@@") ? "hd" : l.startsWith("+") ? "add" : l.startsWith("-") ? "rem" : ""}">${esc(l)}</span>`).join("\n");
  let m = `<p class="note" style="margin:10px 0">被测的“模型 + harness”有两条改进线：经验记忆（它自己写的笔记 NOTES.md）和操作策略（它改的控制代码）。下面是这一天开始到结束，两条线各变了什么。</p><div class="memgrid">`;
  m += mem.notes ? `<div><div class="label">经验记忆 · NOTES.md（+${mem.notes.added} / −${mem.notes.removed} 行）</div><div class="diff">${diff(mem.notes.diff)}</div></div>` : `<div class="note">这一天笔记没有变化。</div>`;
  m += mem.code.length ? mem.code.map(c => `<details><summary>操作策略 · ${esc(c.file)}（+${c.added} / −${c.removed} 行）</summary><div class="diff">${diff(c.diff)}</div></details>`).join("") : `<div class="note">这一天没改控制代码。</div>`;
  $("#tab-mem").innerHTML = m + "</div>";
  $("#tab-report").innerHTML = `<pre style="white-space:pre-wrap;font:13px/1.7 var(--f-body);margin-top:10px">${esc(mem.report || "（没有写日报）")}</pre>`;
}

function render(force) {
  const ep = S.ep, t = S.t, i = idxAt(t), tr = ep.tracks;
  $("#tc").textContent = `${fmt(t)} / ${fmt(ep.meta.T)}`;
  $("#b-clock").textContent = tr.clock[i];
  const per = ep.periods.find(p => t >= p.t0 - 0.01 && t <= p.t1 + 0.3);
  $("#b-period").textContent = per ? `第 ${S.day} 天 · ${per.name}` : "";
  const hd = $("#head"); if (hd) hd.style.left = `calc((100% - 74px) * ${t / ep.meta.T})`;
  const sayers = ep.events.filter(e => e.kind === "say" && e.t <= t + 0.05 && e.t > t - 7).slice(-2);
  $("#subs").innerHTML = sayers.map(e => { const [an, ac] = who(e.actor); const to = e.actor === "robot" ? ` → ${who(e.to)[0]}` : "";
    return `<div class="sub-line"><span class="who" style="color:${ac}">${esc(an)}${esc(to)}</span>${esc(e.text)}<span class="ch">${e.channel === "app" ? "（App）" : e.channel === "face" ? "（当面）" : ""}</span>${e.zh ? `<span class="zh">${esc(e.zh)}</span>` : ""}</div>`; }).join("");
  drawMap(t); drawSeen(t);
  let st = "";
  for (const p of ep.cast.people) { const arr = tr.people[p.id]; const v = arr && arr[i];
    const last = [...ep.events].reverse().find(e => e.actor === p.id && e.kind === "do" && e.t <= t);
    st += `<div class="who-row"><span class="dot" style="background:${p.color}"></span><span><b>${esc(p.name)}</b> · ${v ? POSE_ZH[v[2]] || v[2] : "不在"}${last && v ? ` · <span class="sub">${esc(last.text.replace(/^goes to [^:]+: /, "").replace(/^at [^:]+: /, ""))}</span>` : ""}</span></div>`; }
  const held = Object.entries(tr.items).filter(([n, a]) => a[i] && a[i][3] === "held").map(([n]) => n);
  st += `<div class="who-row"><span class="dot" style="background:var(--robot)"></span><span><b>机器人</b>${held.length ? ` · 拿着 ${held.join("、")}` : ""}</span></div>`;
  st += `<div style="margin-top:6px" class="row">` + Object.entries(tr.items).map(([n, a]) => a[i] && Math.abs(a[i][0]) < 80 ? `<span class="pill" style="color:${stateCol(a[i][3])}">${esc(n)} · ${esc(stateZh(a[i][3]))}</span>` : "").join(" ") + `</div>`;
  const due = [...ep.events].reverse().find(e => e.t <= t && e.msg_kind === "request");
  if (due) st += `<div class="sub" style="margin-top:6px">最近的请求（${due.clock}，${esc(who(due.actor)[0])}）：${esc(due.zh || due.text)}</div>`;
  $("#status").innerHTML = st;
  const led = ep.score.ledger.filter(l => l.t <= t + 0.01);
  $("#score-now").textContent = pct(led.length ? led[led.length - 1].total : 0);
  $("#score-final").textContent = `当天最终 ${pct(ep.score.reward)}`;
  $("#ledger-mini").innerHTML = led.slice(-4).reverse().map(l => `<div><span class="${l.pts > 0 ? "pos" : "neg"}">${l.pts > 0 ? "✓" : "✗"}</span><span>${esc(l.why)}</span></div>`).join("");
  $("#minds").innerHTML = ep.cast.people.map(p => { const m = [...ep.events].reverse().find(e => e.actor === p.id && (e.kind === "mind" || e.kind === "rating") && e.t <= t + 0.05);
    return m ? `<div><b style="color:${p.color}">${esc(p.name)} ${m.sat}</b> <span class="sub">${esc((m.zh || m.text).slice(0, 90))}</span></div>` : ""; }).join("") || `<div class="sub">还没想法</div>`;
  const th = [...ep.events].reverse().find(e => e.actor === "model" && e.kind === "think" && e.t <= t + 0.05);
  const cm = [...ep.events].reverse().find(e => e.actor === "model" && e.kind === "cmd" && e.t <= t + 0.05);
  $("#mind").innerHTML = (th ? `<div class="think">${esc((th.zh || th.text).slice(0, 360))}</div>` : "<div class='sub'>还没开口</div>") + (cm ? `<div><code>$ ${esc(cm.text.slice(0, 120))}</code></div>` : "");
  if (S.feedRows && S.feedRows.length) {
    let k = -1; for (let j = 0; j < S.feedRows.length; j++) { if (+S.feedRows[j].dataset.t <= t + 0.05) k = j; else break; }
    if (k !== S.lastFeed || force) {
      S.feedRows.forEach((row, j) => { row.classList.toggle("now", j === k); row.classList.toggle("future", j > k); });
      if (S.follow && k >= 0) { const f = $("#feed"), row = S.feedRows[k]; f.scrollTop = row.offsetTop - f.offsetTop - f.clientHeight / 2; }
      S.lastFeed = k;
    }
  }
}

function results() {
  const runs = [...new Map(S.idx.map(x => [x.cond, x])).values()];
  const COL = ["var(--accent)", "var(--model)", "var(--robot)", "var(--grandma)"];
  $("#legend").innerHTML = runs.map((r, i) => `<span><span class="sw" style="background:${COL[i % 4]}"></span>${esc(r.label)} · NPC ${esc(r.npc || "–")}</span>`).join("") +
    `<span><span class="sw" style="background:var(--muted);opacity:.6"></span>细点线：NPC 判定完成</span>`;
  const W = 640, Ht = 280, L = 44, R = 30, T = 18, B = 40, nd = Math.max(5, ...S.idx.map(x => x.day));
  const X = d => L + (d - 1) * (W - L - R) / (nd - 1), Y = v => T + (1 - (v || 0)) * (Ht - T - B);
  let s = "";
  for (const v of [0, .25, .5, .75, 1]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v * 100}%</text>`;
  for (let d = 1; d <= nd; d++) s += `<text x="${X(d)}" y="${Ht - 14}" text-anchor="middle" font-size="12" fill="var(--muted)">第 ${d} 天</text>`;
  runs.forEach((r, i) => { const c = COL[i % 4], ds = S.idx.filter(x => x.cond === r.cond);
    if (ds.length > 1) { s += `<polyline points="${ds.map(d => `${X(d.day)},${Y(d.npc_completion)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="2 4" opacity=".5"/>`;
      s += `<polyline points="${ds.map(d => `${X(d.day)},${Y(d.reward)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="2.6"/>`; }
    for (const d of ds) s += `<circle cx="${X(d.day)}" cy="${Y(d.reward)}" r="5" fill="${c}"><title>第 ${d.day} 天 ${pct(d.reward)}（${d.passed}/${d.n}）</title></circle><text x="${X(d.day)}" y="${Y(d.reward) - 10}" text-anchor="middle" font-size="12" font-weight="600" fill="${c}">${pct(d.reward)}</text>`; });
  $("#days-chart").innerHTML = s;
  $("#days-table").innerHTML = `<tr><th>模型 + harness</th><th>天</th><th>正式分数</th><th>NPC 判完成</th><th>NPC 满意度</th><th>机器人时间</th><th>看了几张图</th><th>事件数</th></tr>` +
    S.idx.map(d => `<tr><td>${esc(d.label)}</td><td><a href="#replay" data-ep="${d.cond}|${d.day}">第 ${d.day} 天</a></td><td class="n"><b>${pct(d.reward)}</b> <span class="sub">${d.passed}/${d.n}</span></td>
      <td class="n">${pct(d.npc_completion)}</td><td class="n">${d.npc_satisfaction == null ? "–" : Math.round(d.npc_satisfaction * 100)}</td><td class="n">${fmt(d.T)}</td><td class="n">${d.seen}</td><td class="n">${d.events}</td></tr>`).join("");
  $("#runs-table").innerHTML = `<tr><th>线</th><th>模型 + harness</th><th>NPC</th><th>场所</th><th>天数</th></tr>` +
    runs.map(r => `<tr><td>${esc(r.cond)}</td><td>${esc(r.label)}</td><td>${esc(r.npc || "–")}</td><td>${esc(VENUE_ZH[r.venue] || r.venue)}</td><td class="n">${S.idx.filter(x => x.cond === r.cond).length}</td></tr>`).join("");
  $("#foot").textContent = "由 onthejob/export_review.py 导出";
}
document.addEventListener("click", e => { const a = e.target.closest("[data-ep]"); if (!a) return; e.preventDefault();
  const [c, d] = a.dataset.ep.split("|"); if (S.playing) play(false); load(c, +d); $("#replay").scrollIntoView({ behavior: "smooth", block: "start" }); });
boot();
