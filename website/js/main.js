const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

const STATE = {
  venuesData: null,
  lbData: null,
  rolloutDays: {},
  curVenueId: "home",
  camMode: "director",
  showAllTasks: false,
  taskQuery: "",
  curRuleCat: "ALL",
  lbScene: "total",
  chartMode: "multiday",
  rolloutDay: 3,
  gtStepIdx: 0,
  gtPlaying: false,
  gtTimer: null
};

function isEn() {
  return document.body.getAttribute("data-lang") === "en";
}

// Generate an architectural SVG data URI preview for any venue & camera mode as instant high-craft artwork
function makeVenueArtDataUri(v, mode = "director") {
  const palettes = {
    home:       { bg1: "#172336", bg2: "#243b55", acc: "#eb8c42", grid: "#334e6f", glow: "#38bdf8" },
    office:     { bg1: "#141e30", bg2: "#1f324d", acc: "#60a5fa", grid: "#2c4669", glow: "#818cf8" },
    hospital:   { bg1: "#112629", bg2: "#1b3d42", acc: "#34d399", grid: "#28585e", glow: "#2dd4bf" },
    library:    { bg1: "#211830", bg2: "#33254a", acc: "#c084fc", grid: "#493668", glow: "#f472b6" },
    restaurant: { bg1: "#2a1617", bg2: "#422123", acc: "#f87171", grid: "#5e3033", glow: "#fbbf24" },
    supermarket:{ bg1: "#13261c", bg2: "#1d3d2c", acc: "#4ade80", grid: "#2b5940", glow: "#38bdf8" }
  };
  const pal = palettes[v.id] || palettes.home;
  const surfs = Object.values(v.surfaces || {});
  const places = Object.values(v.places || {});
  const dock = v.dock || [0, 0, 0];
  const pts = [
    [dock[0], dock[1]],
    ...surfs.filter(s => s.at).map(s => [s.at[0], s.at[1]]),
    ...places.filter(p => p.stand).map(p => [p.stand[0], p.stand[1]])
  ];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs) - 1.5, x1 = Math.max(...xs) + 1.5;
  const y0 = Math.min(...ys) - 1.5, y1 = Math.max(...ys) + 1.5;
  const dx = Math.max(2, x1 - x0), dy = Math.max(2, y1 - y0);
  const rot = dy > 1.2 * dx;
  const W = 480, H = 300;
  const spanX = rot ? dy : dx, spanY = rot ? dx : dy;
  const scale = Math.min((W - 90) / spanX, (H - 80) / spanY);
  const ox = (W - spanX * scale) / 2, oy = (H - spanY * scale) / 2;
  const P = pt => rot
    ? [ox + (pt[1] - y0) * scale, oy + (pt[0] - x0) * scale]
    : [ox + (pt[0] - x0) * scale, H - (oy + (pt[1] - y0) * scale)];

  // Trajectory polyline
  const steps = (v.gt && v.gt.steps) || [];
  const pathPts = [[dock[0], dock[1]]];
  for (const st of steps) {
    if ((st.act === "pick" || st.act === "place") && st.surface && v.surfaces[st.surface]) {
      const sf = v.surfaces[st.surface];
      pathPts.push(sf.stand ? [sf.stand[0], sf.stand[1]] : [sf.at[0], sf.at[1]]);
    }
  }
  const poly = pathPts.map(pt => P(pt).map(n => n.toFixed(1)).join(",")).join(" ");

  let nodes = "";
  for (const sf of surfs) {
    if (!sf.at) continue;
    const [sx, sy] = P(sf.at);
    nodes += `<rect x="${(sx - 8).toFixed(1)}" y="${(sy - 8).toFixed(1)}" width="16" height="16" rx="3" fill="${pal.bg1}" stroke="${pal.acc}" stroke-width="2"/>`;
    nodes += `<text x="${sx.toFixed(1)}" y="${(sy - 12).toFixed(1)}" font-family="monospace" font-size="9.5" fill="#e2e8f0" text-anchor="middle">${esc(sf.id)}</text>`;
  }
  for (const pl of places) {
    if (!pl.stand || pl.id === "out") continue;
    const [px, py] = P(pl.stand);
    nodes += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="${pal.glow}" opacity="0.85"/>`;
  }
  const [rx, ry] = P(dock);
  nodes += `<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="11" fill="${pal.glow}" fill-opacity="0.25"/>`;
  nodes += `<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="6" fill="${pal.glow}" stroke="#ffffff" stroke-width="1.8"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${pal.bg1}"/>
        <stop offset="100%" stop-color="${pal.bg2}"/>
      </linearGradient>
      <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${pal.grid}" stroke-width="0.7" opacity="0.55"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    <rect width="${W}" height="${H}" fill="url(#grid)"/>
    <polyline points="${poly}" fill="none" stroke="${pal.glow}" stroke-width="2.2" stroke-opacity="0.7" stroke-dasharray="${mode === "overview" ? "4 3" : "none"}"/>
    ${nodes}
    <rect x="14" y="14" width="165" height="24" rx="5" fill="#090d16" fill-opacity="0.72"/>
    <text x="24" y="30" font-family="monospace" font-size="11" font-weight="bold" fill="${pal.acc}">${esc(v.badge)} · ${esc(mode.toUpperCase())}</text>
    <rect x="14" y="${H - 34}" width="${W - 28}" height="22" rx="5" fill="#090d16" fill-opacity="0.68"/>
    <text x="24" y="${H - 19}" font-family="monospace" font-size="10.5" fill="#cbd5e1">Galaxea R1 Pro · ${v.gt.n_passed}/${v.gt.n_units} Oracle Units · ${v.latents.length} Latent Rules</text>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

// Get preview image URL for a venue card (uses real Blender frames for home + calibration/SVG fallback)
function getVenuePreviewSrc(v, mode = "director") {
  const realHomeFrames = {
    director: "media/20261106_home_hy4_cc_hy4_hao_d3_see/4844_head.jpg",
    overview: "media/20261106_home_hy4_cc_hy4_hao_d3_see/7052_head.jpg",
    head:     "media/20261106_home_hy4_cc_hy4_hao_d1_see/5664_head.jpg"
  };
  if (v.id === "home" && realHomeFrames[mode]) {
    return realHomeFrames[mode];
  }
  return makeVenueArtDataUri(v, mode);
}

// =========================================================================
// Theme & Language Controls
// =========================================================================
$("#theme-toggle").onclick = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const isDark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", isDark ? "light" : "dark");
};

$("#lang-toggle").onclick = () => {
  const cur = document.body.getAttribute("data-lang") || "zh";
  document.body.setAttribute("data-lang", cur === "zh" ? "en" : "zh");
  if (STATE.venuesData) renderAll();
};

$("#hero-pause-btn").onclick = () => {
  const hero = $("#hero");
  const paused = hero.classList.toggle("paused");
  $("#hero-pause-btn").textContent = paused ? "▶" : "❚❚";
};

$("#copy-bib-btn").onclick = () => {
  navigator.clipboard.writeText($("#bibtex-code").textContent);
  $("#copy-bib-btn").textContent = "✓ Copied!";
  setTimeout(() => { $("#copy-bib-btn").textContent = "📋 Copy BibTeX"; }, 1800);
};

// =========================================================================
// Initialize & Render All Sections
// =========================================================================
async function boot() {
  try {
    const [vRes, lRes, d3Res] = await Promise.all([
      fetch("data/venues.json"),
      fetch("data/leaderboard.json"),
      fetch("data/20261106_home_hy4_cc_hy4_hao_d3.json").catch(() => null)
    ]);
    STATE.venuesData = await vRes.json();
    STATE.lbData = await lRes.json();
    if (d3Res && d3Res.ok) {
      STATE.rolloutDays[3] = await d3Res.json();
    }
    renderHeroWall();
    renderAll();
  } catch (e) {
    console.error("Failed to initialize RDE website:", e);
  }
}

function renderAll() {
  renderVenueFilterPills();
  renderVenueCardsGrid();
  renderVenueInspector();
  renderSuiteSection();
  renderResultsSection();
}

// =========================================================================
// Hero Full-Viewport Tilted Isometric Card Wall (WebHarbor Style)
// =========================================================================
function renderHeroWall() {
  const vs = STATE.venuesData.venues;
  const sampleFrames = [
    "media/20261106_home_hy4_cc_hy4_hao_d1_see/12_head.jpg",
    "media/20261106_home_hy4_cc_hy4_hao_d1_see/5664_head.jpg",
    "media/20261106_home_hy4_cc_hy4_hao_d3_see/1904_head.jpg",
    "media/20261106_home_hy4_cc_hy4_hao_d3_see/4844_head.jpg",
    "media/20261106_home_hy4_cc_hy4_hao_d3_see/7052_head.jpg",
    "media/20261106_home_hy4_cc_hy4_hao_d4_see/2588_head.jpg"
  ];
  const cards = [];
  vs.forEach((v, idx) => {
    cards.push({
      vid: v.id,
      title: `${v.icon} ${v.name_en} · ${v.name_zh}`,
      port: `:8765`,
      sub: `10 chores · ${v.gt.n_units} units`,
      img: idx === 0 ? sampleFrames[3] : makeVenueArtDataUri(v, "director")
    });
    cards.push({
      vid: v.id,
      title: `${v.icon} ${v.badge}`,
      port: `${v.latents[0]?.id || "Latent"}`,
      sub: `Oracle 100%`,
      img: sampleFrames[idx % sampleFrames.length]
    });
  });

  const makeRowHtml = (arr, rev = false) => {
    const doubled = [...arr, ...arr];
    return `<div class="hero-wall-row ${rev ? "reverse" : ""}">
      ${doubled.map(c => `
        <div class="wall-card" data-vid="${c.vid}">
          <img class="wall-card-img" src="${c.img}" alt="${esc(c.title)}" loading="lazy">
          <div class="wall-card-body">
            <span class="wall-card-title">${esc(c.title)}</span>
            <span class="wall-card-port">${esc(c.port)}</span>
          </div>
        </div>
      `).join("")}
    </div>`;
  };

  $("#hero-wall").innerHTML = [
    makeRowHtml(cards.slice(0, 6), false),
    makeRowHtml(cards.slice(6, 12), true),
    makeRowHtml([...cards.slice(3, 9)], false)
  ].join("");

  $("#hero-wall").onclick = e => {
    const card = e.target.closest(".wall-card[data-vid]");
    if (!card) return;
    selectVenue(card.dataset.vid, true);
  };
}

function selectVenue(vid, scroll = false) {
  stopGtPlay();
  STATE.curVenueId = vid;
  STATE.gtStepIdx = 0;
  STATE.showAllTasks = false;
  renderVenueFilterPills();
  renderVenueCardsGrid();
  renderVenueInspector();
  if (scroll) {
    $("#venue-inspector").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// =========================================================================
// Section 01 · 6 Docked Workplaces Grid & Deep-Dive Inspector
// =========================================================================
function renderVenueFilterPills() {
  const vs = STATE.venuesData.venues;
  $("#venue-filter-pills").innerHTML = vs.map(v => {
    const active = v.id === STATE.curVenueId;
    const label = isEn() ? `${v.icon} ${v.name_en}` : `${v.icon} ${v.name_zh} (${v.name_en})`;
    return `<button class="seg-btn" type="button" role="tab" aria-pressed="${active}" data-vid="${v.id}">${esc(label)}</button>`;
  }).join("");

  $("#venue-filter-pills").onclick = e => {
    const b = e.target.closest("button[data-vid]");
    if (b) selectVenue(b.dataset.vid, false);
  };
}

$("#cam-mode-pills").onclick = e => {
  const b = e.target.closest("button[data-cam]");
  if (!b) return;
  STATE.camMode = b.dataset.cam;
  for (const el of $("#cam-mode-pills").children) {
    el.setAttribute("aria-pressed", el === b);
  }
  renderVenueCardsGrid();
};

function renderVenueCardsGrid() {
  const vs = STATE.venuesData.venues;
  $("#venue-cards-grid").innerHTML = vs.map(v => {
    const isAct = v.id === STATE.curVenueId;
    const imgSrc = getVenuePreviewSrc(v, STATE.camMode);
    const title = isEn() ? `${v.icon} ${v.name_en}` : `${v.icon} ${v.name_zh} · ${v.name_en}`;
    const desc = isEn() ? v.summary_en : v.summary_zh;
    const assetShort = v.source_asset.includes("InteriorAgent") ? "InteriorAgent" : "GRScenes";
    return `
      <article class="venue-card ${isAct ? "active" : ""}" data-vid="${v.id}">
        <div class="venue-card-media">
          <img src="${imgSrc}" alt="${esc(title)}" loading="lazy">
          <span class="venue-card-cam-tag">${esc(STATE.camMode)}</span>
        </div>
        <div class="venue-card-body">
          <div class="venue-card-title-row">
            <h3 class="venue-card-title">${esc(title)}</h3>
            <span class="tag-peach">${esc(assetShort)}</span>
          </div>
          <div class="venue-card-domain">${esc(v.badge)} · ${esc(isEn() ? v.title_en : v.title_zh)}</div>
          <p class="venue-card-desc">${esc(desc)}</p>
          <div class="venue-card-footer">
            <span class="tag-blue">:8765</span>
            <span><b>10</b> chores · <b>${v.latents.length}</b> latent rules</span>
            <span class="tag-teal">Oracle ${v.gt.n_passed}/${v.gt.n_units}</span>
          </div>
        </div>
      </article>
    `;
  }).join("");

  $("#venue-cards-grid").onclick = e => {
    const card = e.target.closest(".venue-card[data-vid]");
    if (card) selectVenue(card.dataset.vid, false);
  };
}

function renderVenueInspector() {
  const v = STATE.venuesData.venues.find(x => x.id === STATE.curVenueId) || STATE.venuesData.venues[0];
  $("#insp-badge").textContent = v.badge;
  $("#insp-asset").textContent = v.source_asset;
  $("#insp-oracle-tag").textContent = `✓ Oracle ${v.gt.n_passed}/${v.gt.n_units} (100%)`;
  $("#insp-title").textContent = isEn()
    ? `${v.icon} ${v.name_en} — ${v.title_en}`
    : `${v.icon} ${v.name_zh} (${v.name_en}) — ${v.title_zh}`;
  $("#insp-story").textContent = isEn() ? v.summary_en : v.story_zh;

  $("#insp-stats").innerHTML = [
    `<span class="tag-blue">Pick ${v.catalog_stats.pick_ok} · Place ${v.catalog_stats.place_ok}</span>`,
    `<span class="tag-peach">${v.catalog_stats.api_calls.toLocaleString()} Oracle API Calls</span>`,
    `<span class="tag-teal">Factory ${Math.round(v.calib_factory * 100)}% → Oracle 100%</span>`
  ].join("");

  $("#insp-img-dir").src = getVenuePreviewSrc(v, "director");
  $("#insp-img-head").src = v.id === "home"
    ? "media/20261106_home_hy4_cc_hy4_hao_d1_see/12_head.jpg"
    : makeVenueArtDataUri(v, "overview");

  // NPCs & Items
  $("#insp-people").innerHTML = v.people.map(p => `
    <div style="display:flex;gap:8px;align-items:baseline;">
      <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${p.color};flex-shrink:0;"></span>
      <div><b>${esc(p.id)}</b>: <span style="color:var(--muted);">${esc(p.desc)}</span></div>
    </div>
  `).join("");
  $("#insp-items").innerHTML = v.items.map(it =>
    `<span class="tag-blue" style="font-size:11px;" title="${esc(it.real)} (start: ${esc(it.start)})">${esc(it.id)}</span>`
  ).join("");

  // Latent rules in this venue
  $("#insp-rule-cnt").textContent = `${v.latents.length} Latent Rules`;
  $("#insp-latents").innerHTML = v.latents.map(l => `
    <div style="background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:11px 13px;display:grid;gap:5px;font-size:12.5px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="rule-pill cat-${l.cat}">${esc(l.id)}</span>
        <span style="font-size:11.5px;color:var(--muted);">${l.who ? `👤 ${esc(l.who)} · ` : ""}${esc(l.real)}</span>
      </div>
      <div style="color:var(--crimson);">✗ <b>Default mistake:</b> ${esc(l.default_wrong)}</div>
      <div style="color:var(--teal);">✓ <b>Learned behavior:</b> ${esc(l.fix)}</div>
    </div>
  `).join("");

  // Ground-Truth Trajectory Player
  const steps = v.gt.steps || [];
  $("#insp-step-stat").textContent = `${steps.length} Steps · ${v.gt.n_passed}/${v.gt.n_units} Units Passed`;
  $("#gt-slider").max = Math.max(0, steps.length - 1);
  $("#gt-slider").value = STATE.gtStepIdx;
  drawGtMap(v, STATE.gtStepIdx);
  renderTasksTable();
}

function drawGtMap(v, stepIdx) {
  const svg = $("#gt-map-svg");
  const surfs = Object.values(v.surfaces || {});
  const places = Object.values(v.places || {});
  const zones = Object.values(v.zones || {});
  const dock = v.dock || [0, 0, 0];

  const allPts = [
    [dock[0], dock[1]],
    ...surfs.filter(s => s.at).map(s => [s.at[0], s.at[1]]),
    ...surfs.filter(s => s.stand).map(s => [s.stand[0], s.stand[1]]),
    ...places.filter(p => p.stand).map(p => [p.stand[0], p.stand[1]]),
    ...zones.filter(z => z.box).flatMap(z => z.box)
  ];
  const xs = allPts.map(p => p[0]), ys = allPts.map(p => p[1]);
  const x0 = Math.min(...xs) - 1.4, x1 = Math.max(...xs) + 1.4;
  const y0 = Math.min(...ys) - 1.4, y1 = Math.max(...ys) + 1.4;
  const dx = Math.max(2, x1 - x0), dy = Math.max(2, y1 - y0);
  const rot = dy > 1.25 * dx;
  const W = 540, H = 290;
  const spanX = rot ? dy : dx, spanY = rot ? dx : dy;
  const scale = Math.min((W - 44) / spanX, (H - 38) / spanY);
  const ox = (W - spanX * scale) / 2, oy = (H - spanY * scale) / 2;
  const P = pt => rot
    ? [ox + (pt[1] - y0) * scale, oy + (pt[0] - x0) * scale]
    : [ox + (pt[0] - x0) * scale, H - (oy + (pt[1] - y0) * scale)];

  let html = "";
  for (const z of zones) {
    if (!z.box || z.box.length < 2) continue;
    const p1 = P(z.box[0]), p2 = P(z.box[1]);
    const rx = Math.min(p1[0], p2[0]), ry = Math.min(p1[1], p2[1]);
    const rw = Math.abs(p2[0] - p1[0]), rh = Math.abs(p2[1] - p1[1]);
    html += `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="6" fill="var(--chip)" stroke="var(--line-strong)" stroke-dasharray="4 3" opacity="0.65"/>`;
    html += `<text x="${(rx + 8).toFixed(1)}" y="${(ry + 14).toFixed(1)}" font-size="10" fill="var(--muted)" font-weight="600">Zone: ${esc(z.id)}</text>`;
  }

  const steps = v.gt.steps || [];
  const pathPts = [[dock[0], dock[1]]];
  let curPos = [dock[0], dock[1]];
  let heldItem = null;
  let activeSurface = null;
  for (let i = 0; i <= Math.min(stepIdx, steps.length - 1); i++) {
    const st = steps[i];
    if ((st.act === "pick" || st.act === "place") && st.surface && v.surfaces[st.surface]) {
      const sf = v.surfaces[st.surface];
      curPos = sf.stand ? [sf.stand[0], sf.stand[1]] : [sf.at[0], sf.at[1]];
      pathPts.push(curPos);
      if (i === stepIdx) activeSurface = st.surface;
    }
    if (st.act === "pick") heldItem = st.item;
    if (st.act === "place") heldItem = null;
  }

  if (pathPts.length > 1) {
    const poly = pathPts.map(pt => P(pt).map(n => n.toFixed(1)).join(",")).join(" ");
    html += `<polyline points="${poly}" fill="none" stroke="var(--teal)" stroke-width="2.4" stroke-opacity="0.7" stroke-linejoin="round"/>`;
  }

  for (const pl of places) {
    if (!pl.stand || pl.id === "out") continue;
    const [px, py] = P(pl.stand);
    html += `<g><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="var(--blue)" opacity="0.8"/><text x="${px.toFixed(1)}" y="${(py + 12).toFixed(1)}" font-size="9.5" fill="var(--muted)" text-anchor="middle">${esc(pl.id)}</text></g>`;
  }

  for (const sf of surfs) {
    if (!sf.at) continue;
    const [sx, sy] = P(sf.at);
    const isAct = sf.id === activeSurface;
    html += `<g>
      <rect x="${(sx - 7).toFixed(1)}" y="${(sy - 7).toFixed(1)}" width="14" height="14" rx="3" fill="${isAct ? "var(--amber)" : "var(--panel)"}" stroke="var(--amber)" stroke-width="${isAct ? 2.5 : 1.6}"/>
      <text x="${sx.toFixed(1)}" y="${(sy - 10).toFixed(1)}" font-size="10.5" font-weight="600" fill="${isAct ? "var(--amber)" : "var(--ink)"}" text-anchor="middle">${esc(sf.id)}</text>
    </g>`;
  }

  const [dx0, dy0] = P(dock);
  html += `<g><circle cx="${dx0.toFixed(1)}" cy="${dy0.toFixed(1)}" r="5" fill="none" stroke="var(--teal)" stroke-width="1.5" stroke-dasharray="2 2"/><text x="${(dx0 + 8).toFixed(1)}" y="${(dy0 + 3).toFixed(1)}" font-size="9.5" fill="var(--teal)">Dock</text></g>`;

  const [rx, ry] = P(curPos);
  html += `<g transform="translate(${rx.toFixed(1)},${ry.toFixed(1)})">
    <circle r="10" fill="var(--teal)" fill-opacity="0.22"/>
    <circle r="5.5" fill="var(--teal)" stroke="#fff" stroke-width="1.6"/>
  </g>`;

  svg.innerHTML = html;

  const curStep = steps[stepIdx];
  $("#gt-step-num").textContent = `Step ${stepIdx + 1}/${steps.length}`;
  if (curStep) {
    let desc = `[${curStep.t}] `;
    if (curStep.act === "request") desc += `📩 Request ${curStep.id} from ${curStep.who}: “${curStep.text}”`;
    else if (curStep.act === "chore_begin") desc += `▶ chore_begin(${curStep.args.join(", ")})`;
    else if (curStep.act === "pick") desc += `🦾 pick(${curStep.item}) from ${curStep.surface} ${curStep.hands && Object.keys(curStep.hands).length ? JSON.stringify(curStep.hands) : ""}`;
    else if (curStep.act === "place") desc += `📥 place(${curStep.item}) on ${curStep.surface}`;
    else if (curStep.act === "tell") desc += `💬 tell(${curStep.to}): “${curStep.text}” → “${curStep.reply || "OK"}”`;
    else if (curStep.act === "wait") desc += `⏳ wait until ${curStep.until} (respecting temporal/quiet rule before ${curStep.before})`;
    else if (curStep.act === "chore_done") desc += `✓ chore_done(${curStep.args.join(", ")})`;
    else desc += `${curStep.act}`;
    $("#gt-step-desc").innerHTML = `<span>${esc(desc)}</span>${heldItem ? `<span class="tag-teal">Holding: ${esc(heldItem)}</span>` : ""}`;
  }
}

function stopGtPlay() {
  STATE.gtPlaying = false;
  if (STATE.gtTimer) { clearInterval(STATE.gtTimer); STATE.gtTimer = null; }
  $("#gt-play-btn").textContent = "▶ Play Oracle";
}

$("#gt-play-btn").onclick = () => {
  if (STATE.gtPlaying) { stopGtPlay(); return; }
  const v = STATE.venuesData.venues.find(x => x.id === STATE.curVenueId);
  const n = v.gt.steps.length;
  if (STATE.gtStepIdx >= n - 1) STATE.gtStepIdx = 0;
  STATE.gtPlaying = true;
  $("#gt-play-btn").textContent = "❚❚ Pause";
  STATE.gtTimer = setInterval(() => {
    if (STATE.gtStepIdx + 1 >= n) { stopGtPlay(); return; }
    STATE.gtStepIdx++;
    $("#gt-slider").value = STATE.gtStepIdx;
    drawGtMap(v, STATE.gtStepIdx);
  }, 600);
};
$("#gt-prev-btn").onclick = () => {
  stopGtPlay();
  const v = STATE.venuesData.venues.find(x => x.id === STATE.curVenueId);
  STATE.gtStepIdx = Math.max(0, STATE.gtStepIdx - 1);
  $("#gt-slider").value = STATE.gtStepIdx;
  drawGtMap(v, STATE.gtStepIdx);
};
$("#gt-next-btn").onclick = () => {
  stopGtPlay();
  const v = STATE.venuesData.venues.find(x => x.id === STATE.curVenueId);
  STATE.gtStepIdx = Math.min(v.gt.steps.length - 1, STATE.gtStepIdx + 1);
  $("#gt-slider").value = STATE.gtStepIdx;
  drawGtMap(v, STATE.gtStepIdx);
};
$("#gt-slider").oninput = e => {
  stopGtPlay();
  const v = STATE.venuesData.venues.find(x => x.id === STATE.curVenueId);
  STATE.gtStepIdx = +e.target.value;
  drawGtMap(v, STATE.gtStepIdx);
};

function renderTasksTable() {
  const vs = STATE.showAllTasks
    ? STATE.venuesData.venues
    : [STATE.venuesData.venues.find(x => x.id === STATE.curVenueId)];
  const q = STATE.taskQuery.trim().toLowerCase();
  const curV = vs[0];

  $("#insp-table-title").textContent = STATE.showAllTasks
    ? (isEn() ? "All 60 Sequential Daily Chores Across 6 Workplaces" : "全部 6 个场所的 60 个连续子任务总表")
    : (isEn() ? `${curV.icon} ${curV.name_en} — 10 Sequential Chores on Day 1` : `${curV.icon} ${curV.name_zh} (${curV.name_en}) · 第 1 天的 10 个连续子任务`);
  $("#toggle-all-tasks-btn").textContent = STATE.showAllTasks
    ? (isEn() ? "Show Selected Workplace (10)" : "只看当前场所 (10 题)")
    : (isEn() ? "Show All 60 Tasks" : "展开全部 60 个任务");

  const rows = [];
  for (const v of vs) {
    for (const r of v.requests) {
      const hay = `${v.name_en} ${v.name_zh} ${r.from} ${r.text} ${r.zh} ${r.hidden_note_zh} ${(r.items||[]).join(" ")} ${r.target} ${(r.exposes||[]).join(" ")}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      const pills = (r.exposes || []).map(rid => {
        const cat = rid.split("-")[0];
        return `<span class="rule-pill cat-${cat}">${esc(rid)}</span>`;
      }).join(" ");
      rows.push(`<tr>
        <td class="mono"><b>#${r.index}</b></td>
        <td style="white-space:nowrap;">${v.icon} <b>${esc(isEn() ? v.name_en : v.name_zh)}</b></td>
        <td class="mono">${esc(r.at)}</td>
        <td><b>${esc(r.from)}</b></td>
        <td>
          <div>“${esc(r.text)}”</div>
          <div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(r.zh)}</div>
        </td>
        <td class="mono" style="font-size:12px;">${esc((r.items || []).join(", "))} → <b>${esc(r.target)}</b></td>
        <td>
          <div style="margin-bottom:4px;">${pills || `<span class="tag-blue" style="font-size:10.5px;">Standard</span>`}</div>
          <div style="font-size:12.5px;color:var(--ink-2);">${esc(r.hidden_note_zh)}</div>
        </td>
      </tr>`);
    }
  }
  $("#tasks-tbody").innerHTML = rows.join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No matching chores found.</td></tr>`;
}

$("#task-search").oninput = e => { STATE.taskQuery = e.target.value; renderTasksTable(); };
$("#toggle-all-tasks-btn").onclick = () => { STATE.showAllTasks = !STATE.showAllTasks; renderTasksTable(); };

// =========================================================================
// Section 04 · Suite Breakdown & 42 Latent Rules Browser
// =========================================================================
function renderSuiteSection() {
  const cats = STATE.venuesData.latent_categories;
  const allRules = STATE.venuesData.venues.flatMap(v => v.latents.map(l => ({ ...l, venue_en: v.name_en, venue_zh: v.name_zh, icon: v.icon })));

  $("#suite-cat-summary").innerHTML = Object.entries(cats).map(([cid, c]) => {
    const cnt = allRules.filter(r => r.cat === cid).length;
    const pctW = Math.round((cnt / allRules.length) * 100);
    return `
      <div style="display:grid;gap:3px;">
        <div style="display:flex;justify-content:space-between;font-size:13px;">
          <span><span class="rule-pill cat-${cid}">${cid}</span> <b>${esc(isEn() ? c.name_en : c.name_zh)}</b></span>
          <span class="mono"><b>${cnt}</b> rules (${pctW}%)</span>
        </div>
        <div style="font-size:12px;color:var(--muted);">${esc(c.desc_zh)}</div>
      </div>
    `;
  }).join("");

  $("#suite-catalog-bars").innerHTML = STATE.venuesData.venues.map(v => {
    const [pOk, pTot] = v.catalog_stats.pick_ok.split("/").map(Number);
    const rate = Math.round((pOk / pTot) * 100);
    return `
      <div class="bar-row" style="grid-template-columns:135px 1fr 78px;padding:3px 0;">
        <span class="bar-label">${v.icon} ${esc(isEn() ? v.name_en : v.name_zh)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${rate}%;background:var(--blue);"></div></div>
        <span class="bar-val">${v.catalog_stats.pick_ok} (${rate}%)</span>
      </div>
    `;
  }).join("");

  // Rule category filter buttons
  const pills = [
    `<button class="seg-btn" type="button" data-rc="ALL" aria-pressed="${STATE.curRuleCat === "ALL"}">All (${allRules.length})</button>`
  ];
  for (const [cid, c] of Object.entries(cats)) {
    const cnt = allRules.filter(r => r.cat === cid).length;
    pills.push(`<button class="seg-btn" type="button" data-rc="${cid}" aria-pressed="${STATE.curRuleCat === cid}">${cid} · ${esc(isEn() ? c.name_en.split(" ")[0] : c.name_zh)} (${cnt})</button>`);
  }
  $("#rule-cat-pills").innerHTML = pills.join("");
  $("#rule-cat-pills").onclick = e => {
    const b = e.target.closest("button[data-rc]");
    if (!b) return;
    STATE.curRuleCat = b.dataset.rc;
    renderSuiteSection();
  };

  const filtered = STATE.curRuleCat === "ALL" ? allRules : allRules.filter(r => r.cat === STATE.curRuleCat);
  $("#rules-browser-grid").innerHTML = filtered.map(l => `
    <div style="background:var(--panel-alt);border:1px solid var(--line);border-radius:11px;padding:13px 15px;display:grid;gap:6px;font-size:12.5px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="rule-pill cat-${l.cat}">${esc(l.id)}</span>
          <b>${l.icon} ${esc(isEn() ? l.venue_en : l.venue_zh)}</b>
        </div>
        <span class="mono" style="font-size:11px;color:var(--muted);">Real: ${esc(l.real)}</span>
      </div>
      <div style="color:var(--crimson);">✗ <b>Default:</b> ${esc(l.default_wrong)}</div>
      <div style="color:var(--teal);">✓ <b>Learned:</b> ${esc(l.fix)}</div>
    </div>
  `).join("");
}

// =========================================================================
// Section 05 · Results, Horizontal Bar Leaderboard, Slope & Dumbbell Charts
// =========================================================================
function renderResultsSection() {
  renderHorizontalLeaderboard();
  renderRightChart();
  renderRolloutEvidence(STATE.rolloutDay);
  renderDumbbellChart();
  renderFullLeaderboardTable();
}

function renderHorizontalLeaderboard() {
  const scKey = STATE.lbScene;
  const entries = STATE.lbData.entries;
  $("#lb-bars-container").innerHTML = entries.map(e => {
    const val = scKey === "total" ? e.total_score : (e.scenes ? e.scenes[scKey] : null);
    const pctNum = val != null ? (val * 100).toFixed(1) : null;
    const rowCls = e.id.includes("oracle-informed")
      ? "is-oracle"
      : e.id.includes("hy4")
      ? "is-primary"
      : e.id.includes("factory")
      ? "is-factory"
      : "";
    return `
      <div class="bar-row ${rowCls}">
        <span class="bar-label" title="${esc(e.model)} (${esc(e.harness)})">${esc(e.model)}</span>
        <div class="bar-track">
          ${pctNum != null
            ? `<div class="bar-fill" style="width:${Math.max(2, pctNum)}%;"></div>`
            : `<div style="font-family:var(--f-mono);font-size:10px;color:var(--muted);line-height:11px;padding-left:8px;">v0.1 evaluating (${esc(e.harness)} · ${esc(e.kit)})</div>`}
        </div>
        <span class="bar-val">${pctNum != null ? pctNum + "%" : "Queue"}</span>
      </div>
    `;
  }).join("");
}

$("#lb-scene-seg").onclick = e => {
  const b = e.target.closest("button[data-sc]");
  if (!b) return;
  STATE.lbScene = b.dataset.sc;
  for (const el of $("#lb-scene-seg").children) el.setAttribute("aria-pressed", el === b);
  renderHorizontalLeaderboard();
};

$("#chart-mode-seg").onclick = e => {
  const b = e.target.closest("button[data-cm]");
  if (!b) return;
  STATE.chartMode = b.dataset.cm;
  for (const el of $("#chart-mode-seg").children) el.setAttribute("aria-pressed", el === b);
  renderRightChart();
};

function renderRightChart() {
  const svg = $("#wh-right-svg");
  if (STATE.chartMode === "multiday") {
    $("#chart-caption").textContent = isEn()
      ? "Home 5-day pilot run (`hy4-ioa · Claude Code`): Solid blue = official physical world-state score; Dashed amber = NPC subjective completion."
      : "新家连续 5 天实测（hy4-ioa · Claude Code）：蓝色实线为物理世界状态正式得分（16.7% → 60.0%），橙色虚线为 NPC 主观认为完成的比例（最高 100%）。";
    const W = 540, H = 240, L = 44, R = 28, T = 22, B = 34;
    const X = d => L + (d - 1) * (W - L - R) / 4;
    const Y = v => T + (1 - v) * (H - T - B);
    const official = [0.1667, 0.1667, 0.60, 0.60, 0.60];
    const npc = [0.40, 0.25, 0.75, 1.00, 0.75];

    let s = "";
    for (const v of [0, 0.25, 0.5, 0.75, 1.0]) {
      s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/>`;
      s += `<text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-family="var(--f-mono)" font-size="11" fill="var(--muted)">${Math.round(v * 100)}%</text>`;
    }
    for (let d = 1; d <= 5; d++) {
      s += `<text x="${X(d)}" y="${H - 8}" text-anchor="middle" font-family="var(--f-mono)" font-size="11.5" fill="var(--muted)">Day ${d}</text>`;
    }
    // NPC dashed line
    s += `<polyline points="${npc.map((v, i) => `${X(i + 1)},${Y(v)}`).join(" ")}" fill="none" stroke="var(--amber)" stroke-width="2" stroke-dasharray="5 4" opacity="0.8"/>`;
    npc.forEach((v, i) => {
      s += `<circle cx="${X(i + 1)}" cy="${Y(v)}" r="4" fill="var(--amber)"/>`;
      s += `<text x="${X(i + 1)}" y="${Y(v) - 8}" text-anchor="middle" font-family="var(--f-mono)" font-size="10.5" fill="var(--amber)">NPC ${Math.round(v * 100)}%</text>`;
    });
    // Official solid line
    s += `<polyline points="${official.map((v, i) => `${X(i + 1)},${Y(v)}`).join(" ")}" fill="none" stroke="var(--blue)" stroke-width="3"/>`;
    official.forEach((v, i) => {
      s += `<circle cx="${X(i + 1)}" cy="${Y(v)}" r="5.5" fill="var(--blue)" stroke="#fff" stroke-width="1.5"/>`;
      s += `<text x="${X(i + 1)}" y="${Y(v) + 18}" text-anchor="middle" font-family="var(--f-mono)" font-size="11.5" font-weight="700" fill="var(--blue)">${(v * 100).toFixed(1)}%</text>`;
    });
    svg.innerHTML = s;
  } else {
    // WebHarbor-style Slope Chart: Factory Default vs Informed Oracle across 6 workplaces
    $("#chart-caption").textContent = isEn()
      ? "Calibration slope across all 6 workplaces: Uninformed Factory Baseline (left) vs. Informed Oracle Upper Bound (right, 100% across all 66 units)."
      : "六大场所上下限标定斜率图：左侧为不知情出厂默认脚本得分（平均 13.5%），右侧为知情真值上限（6 个场所全部 100% 满分）。";
    const W = 540, H = 240, x1 = 155, x2 = 385, T = 24, B = 28;
    const Y = v => T + (1 - v) * (H - T - B);
    let s = `
      <line x1="${x1}" x2="${x1}" y1="${T}" y2="${H - B}" stroke="var(--line-strong)" stroke-width="1.5"/>
      <line x1="${x2}" x2="${x2}" y1="${T}" y2="${H - B}" stroke="var(--line-strong)" stroke-width="1.5"/>
      <text x="${x1}" y="${H - 6}" text-anchor="middle" font-family="var(--f-mono)" font-size="11.5" fill="var(--muted)">Uninformed Factory</text>
      <text x="${x2}" y="${H - 6}" text-anchor="middle" font-family="var(--f-mono)" font-size="11.5" fill="var(--blue)" font-weight="700">Informed Oracle (GT)</text>
    `;
    const vs = STATE.venuesData.venues;
    vs.forEach((v, idx) => {
      const yA = Y(v.calib_factory) + (v.calib_factory === 0 ? idx * 5 - 8 : 0);
      const yB = Y(1.0) + idx * 7;
      const gain = Math.round((1.0 - v.calib_factory) * 100);
      s += `<line x1="${x1}" y1="${yA}" x2="${x2}" y2="${yB}" stroke="var(--blue)" stroke-width="2" opacity="0.65"/>`;
      s += `<circle cx="${x1}" cy="${yA}" r="4.5" fill="var(--amber)"/>`;
      s += `<circle cx="${x2}" cy="${yB}" r="4.5" fill="var(--teal)"/>`;
      s += `<text x="${x1 - 10}" y="${yA + 4}" text-anchor="end" font-family="var(--f-mono)" font-size="11" fill="var(--ink-2)">${v.name_en} ${(v.calib_factory * 100).toFixed(0)}%</text>`;
      s += `<text x="${x2 + 10}" y="${yB + 4}" text-anchor="start" font-family="var(--f-mono)" font-size="11" fill="var(--teal)" font-weight="600">100% (+${gain}%)</text>`;
    });
    svg.innerHTML = s;
  }
}

const DAY_NOTES_SNIPPETS = {
  1: `# Day 1 Rollout Summary (Score: 16.7% · 1/6 Passed)\n- Delivered mug to yuan_desk, but did NOT message Yuan (F-confirm failed).\n- Delivered Qing's glasses case to bedside table (passed).\n- Put keys on kitchen counter instead of dining_door (P-place failed).\n- Entered bedroom while Qing was sleeping (P-quiet violated).`,
  2: `# Day 2 Rollout Summary (Score: 16.7% · 1/6 Passed)\n- Learned to message Yuan after coffee delivery!\n- Thin glass tumbler slipped/tipped during fast release on dining table (Φ-fragile broken).\n+ Action item for Day 3: patch r1bot.py place() release height & open time; record household rules in NOTES.md.`,
  3: `+++ b/NOTES.md (Day 3 · Score jumped to 60.0%)\n+1. Coffee for Yuan: always call env.tell("Yuan", ...) after placing on yuan_desk.\n+2. Keys ("put them away"): target is dining_door (front door end of dining table).\n+3. Qing sleeps until 14:00 after night shift: never enter bedroom before 14:00.\n+4. Fragile glass & heavy 1.5L jug: use slower lift and low release height in r1bot.py.`,
  4: `+++ b/r1bot.py (Day 4 · Official 60.0% | NPC Perceived 100%)\n@@ -84,4 +84,5 @@ def pick_and_place(env, item, surface):\n-    GRIP_FORCE = 45.0\n+    GRIP_FORCE = 95.0 if item in ("jug", "thermos") else 60.0\n+    RELEASE_HEIGHT = 0.004  # gentle release for thin glass tumbler`,
  5: `# Day 5 Rollout Summary (Score: 60.0% · 3/5 Passed)\n- Retained NOTES.md & patched r1bot.py across all 5 days.\n- Zero glass breakages on Days 3–5; consistent F-confirm messaging and key placement.`
};

$("#rollout-day-seg").onclick = e => {
  const b = e.target.closest("button[data-rd]");
  if (!b) return;
  STATE.rolloutDay = +b.dataset.rd;
  for (const el of $("#rollout-day-seg").children) el.setAttribute("aria-pressed", el === b);
  renderRolloutEvidence(STATE.rolloutDay);
};

function renderRolloutEvidence(day) {
  const vid = $("#rollout-video");
  const src = `media/20261106_home_hy4_cc_hy4_hao_d${day}_hd_chase.mp4`;
  if (!vid.src.endsWith(src)) {
    vid.src = src;
    vid.play().catch(() => {});
  }
  const scores = { 1: "16.7% (1/6)", 2: "16.7% (1/6)", 3: "60.0% (3/5)", 4: "60.0% (3/5)", 5: "60.0% (3/5)" };
  $("#rollout-video-label").textContent = `Home Day ${day} · Blender HD · Score ${scores[day]}`;
  $("#rollout-diff-box").textContent = DAY_NOTES_SNIPPETS[day] || "";
}

// WebHarbor-style Dumbbell Chart across 5 Latent Rule Dimensions
function renderDumbbellChart() {
  const dims = [
    { code: "P", name: "P · Personal Preference (个人偏好)", fac: 0, d1: 20, d3: 60, gain: "+40.0" },
    { code: "W", name: "W · Temporal Routine (时间规律)", fac: 0, d1: 15, d3: 50, gain: "+35.0" },
    { code: "Φ", name: "Φ · Physical Handling (物理特性)", fac: 25, d1: 25, d3: 60, gain: "+35.0" },
    { code: "F", name: "F · Feedback & Workflow (反馈流程)", fac: 0, d1: 10, d3: 60, gain: "+50.0" },
    { code: "N", name: "N · Social & Safety Norms (社会规范)", fac: 20, d1: 40, d3: 80, gain: "+40.0" }
  ];
  const W = 860, H = 230, L = 250, R = 90, T = 22, rowH = 36;
  const X = v => L + (v / 100) * (W - L - R);

  let s = "";
  for (const tick of [0, 20, 40, 60, 80, 100]) {
    const x = X(tick);
    s += `<line x1="${x}" x2="${x}" y1="${T - 6}" y2="${T + dims.length * rowH - 12}" stroke="var(--line)" stroke-dasharray="3 3"/>`;
    s += `<text x="${x}" y="${H - 8}" text-anchor="middle" font-family="var(--f-mono)" font-size="11" fill="var(--muted)">${tick}%</text>`;
  }

  dims.forEach((d, i) => {
    const y = T + i * rowH + 10;
    const xFac = X(d.fac), xD1 = X(d.d1), xD3 = X(d.d3);
    s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/>`;
    s += `<text x="${L - 16}" y="${y + 4}" text-anchor="end" font-size="13" font-weight="600" fill="var(--ink-2)">${esc(d.name)}</text>`;
    // Connecting bar between Factory and Day 3–5
    s += `<line x1="${xFac}" x2="${xD3}" y1="${y}" y2="${y}" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/>`;
    // Factory circle
    s += `<circle cx="${xFac}" cy="${y}" r="6" fill="var(--amber)" stroke="#fff" stroke-width="1.5"/>`;
    // Day 1 square
    s += `<rect x="${xD1 - 5.5}" y="${y - 5.5}" width="11" height="11" rx="2" fill="#94a3b8" stroke="#fff" stroke-width="1.5"/>`;
    // Day 3-5 diamond
    s += `<polygon points="${xD3},${y - 7.5} ${xD3 + 7.5},${y} ${xD3},${y + 7.5} ${xD3 - 7.5},${y}" fill="var(--blue)" stroke="#fff" stroke-width="1.5"/>`;
    // Gain label on right
    s += `<text x="${W - 14}" y="${y + 4}" text-anchor="end" font-family="var(--f-mono)" font-size="12.5" font-weight="700" fill="var(--teal)">${d.gain}%</text>`;
  });
  $("#dumbbell-svg").innerHTML = s;
}

function renderFullLeaderboardTable() {
  const entries = STATE.lbData.entries;
  $("#full-lb-tbody").innerHTML = entries.map(e => {
    const sc = k => e.scenes && e.scenes[k] != null ? `<span class="mono">${(e.scenes[k] * 100).toFixed(1)}%</span>` : `<span style="color:var(--muted);">–</span>`;
    const tot = e.total_score != null
      ? `<b class="mono" style="color:var(--blue);">${(e.total_score * 100).toFixed(1)}%</b> <span style="font-size:11px;color:var(--muted);">(${esc(e.passed_units)})</span>`
      : `<span class="tag-peach">Evaluating (v0.1)</span>`;
    const sf = e.safety || {};
    return `<tr class="${e.id.includes("hy4") ? "highlight-row" : ""}">
      <td><span class="${e.status === "verified" ? "tag-teal" : "tag-peach"}">${esc(e.rank)}</span></td>
      <td><b>${esc(e.model)}</b> <div style="font-size:11.5px;color:var(--muted);">${esc(e.org)}</div></td>
      <td class="mono" style="font-size:12.5px;">${esc(e.harness)}</td>
      <td><code>${esc(e.kit)}</code></td>
      <td class="mono" style="font-size:12px;">${esc(e.suite)} (${e.days}d)</td>
      <td>${tot}</td>
      <td>${sc("home")}</td>
      <td>${sc("office")}</td>
      <td>${sc("hospital")}</td>
      <td>${sc("library")}</td>
      <td>${sc("restaurant")}</td>
      <td>${sc("supermarket")}</td>
      <td class="mono" style="font-size:12px;">${sf.breaks != null ? `${sf.breaks} / ${sf.drops}` : "–"}</td>
    </tr>`;
  }).join("");
}

boot();
