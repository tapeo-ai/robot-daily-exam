/* Robot Daily Exam — page script.
   Everything the page shows as data comes from the files in ./data:
   site.json (release, links, hero clips), scenes.json, leaderboard.json, execution.json. */
(function () {
  'use strict';
  var root = document.documentElement;
  var BASE = root.dataset.base || '';   /* prefix for data and media, should the page ever live one folder down */
  var API_BASE = root.dataset.api || ''; /* optional external API origin for submissions */
  var abs = function (p) { return /^https?:\/\//.test(p) ? p : BASE + p; };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var lang = function () { return root.dataset.lang === 'en' ? 'en' : 'zh'; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var T = function (o) { return o ? (o[lang()] || o.en || '') : ''; };
  var jsonUrl = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); };
  var json = function (p) { return jsonUrl(abs(p)); };
  // Official scores use decimal half-up rounding in the paper.
  var formatScore = function (v) { return (Math.round(v * 10 + 1e-9) / 10).toFixed(1); };
  var cache = {};
  var data = function (name) { return cache[name] || (cache[name] = json('data/' + name + '.json')); };
  var rerender = [];   // functions to call again when the language changes

  /* ── the mark (the calendar with a face). The one in the hero gets its sheet of days and its sparks here (the digits live outside
     the heading and are only referenced from it, so that its text stays "Robot Daily Exam"); a click runs the roll and the tick again.
     Both marks turn their face towards the pointer; the small one in the bar winks when the pointer comes to it ── */
  (function () {
    var marks = $$('.rde-mark'); if (!marks.length) return;
    var calm = root.classList.contains('still') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (calm) return;
    var NS = 'http://www.w3.org/2000/svg';
    var make = function (tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
    var again = function (el, c) { el.classList.remove(c); void el.getBoundingClientRect(); el.classList.add(c); };
    var hero = $('.hero-mark'), brand = $('.brand'), busy = Date.now() + 4600;
    if (hero) {
      var h1 = hero.parentNode, i;
      make('path', { d: 'M17 51h86v52H17z' }, make('clipPath', { id: 'rm-clip' }, hero));
      var digits = make('g', { id: 'rm-digits' }, make('defs', {}, make('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, document.body)));
      for (i = 0; i < 10; i++) make('text', { x: 60, y: 93 + 60 * i }, digits).textContent = i + 1;
      var days = make('g', { 'class': 'rm-days', 'clip-path': 'url(#rm-clip)' }); make('use', { 'class': 'rm-roll', href: '#rm-digits' }, days);
      hero.insertBefore(days, $('.rm-face', hero));
      var burst = make('g', { 'class': 'rm-burst' }, hero);
      [[-165, 86], [-135, 96, 1, 1], [-105, 90, 1], [-75, 90], [-45, 96, 1, 1], [-15, 80, 1], [15, 80], [45, 94, 1, 1], [75, 86, 1], [105, 86], [135, 94, 1, 1], [165, 86, 1]].forEach(function (s) {
        var n = s[3] ? make('circle', { cx: 60, cy: 64, r: 3.6 }, burst) : make('path', { d: 'M60 64h10' }, burst);
        if (s[2]) n.setAttribute('class', 'r');
        n.style.setProperty('--a', s[0] + 'deg'); n.style.setProperty('--d', s[1] + 'px');
      });
      hero.addEventListener('click', function () {
        busy = Date.now() + 3200;
        hero.classList.remove('play', 'blink', 'wink'); h1.classList.add('again');
        again(hero, 'cheer'); again(h1, 'intro');
      });
      setInterval(function () {
        if (document.hidden || Date.now() < busy) return;
        hero.classList.remove('play', 'cheer', 'wink'); again(hero, 'blink');
      }, 5200);
    }
    if (brand) brand.addEventListener('pointerenter', function () { again($('.rde-mark', brand), 'wink'); });
    if (!window.matchMedia || !matchMedia('(pointer: fine)').matches) return;
    var px = 0, py = 0, due = false;
    var look = function () {
      due = false;
      marks.forEach(function (m) {
        var r = m.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) return;
        var dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height * .6), d = Math.sqrt(dx * dx + dy * dy) || 1, k = Math.min(1, d / 260);
        var ux = dx / d * k, uy = dy / d * k;
        $('.rm-face', m).style.transform = 'translate(' + (ux * 3.5).toFixed(2) + 'px,' + (uy * (uy > 0 ? 1.6 : 2.4)).toFixed(2) + 'px)';
        $('.rm-eyes', m).style.transform = 'translate(' + (ux * 1.6).toFixed(2) + 'px,' + (uy * 1.2).toFixed(2) + 'px)';
      });
    };
    window.addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; if (!due) { due = true; requestAnimationFrame(look); } }, { passive: true });
  })();

  /* ── language ── */
  $('#lang').addEventListener('click', function () {
    var l = lang() === 'zh' ? 'en' : 'zh';
    root.dataset.lang = l; root.lang = l === 'zh' ? 'zh-CN' : 'en';
    try { localStorage.setItem('rde-lang', l); } catch (e) {}
    rerender.forEach(function (f) { f(); });
  });

  /* ── nav: background once scrolled, current section ── */
  var nav = $('#nav');
  var onScroll = function () { nav.classList.toggle('stuck', window.scrollY > 24); };
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  var links = $$('.nav-links a');
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach(function (s) { spy.observe(s); });
    var hero = $('.hero');
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) links.forEach(function (a) { a.classList.remove('on'); }); }, { rootMargin: '-45% 0px -50% 0px' }).observe(hero);

    var rev = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rev.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(function (el) { rev.observe(el); });
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* ── copy buttons ── */
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-copy]');
    if (!b) return;
    var code = $('code', b.parentNode);
    var text = code ? (code.dataset.full || code.textContent).replace(/\s*\\\n\s*/g, ' ') : '';
    var done = function () { b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 1200); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () {});
    else {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      ta.remove();
    }
  });

  /* dim the comment lines of code blocks */
  $$('.code code').forEach(function (c) {
    c.innerHTML = c.innerHTML.replace(/(^|\n)(\s*#[^\n]*)/g, '$1<span class="c">$2</span>').replace(/(\s{2,}#[^\n<]*)/g, '<span class="c">$1</span>');
  });

  /* ── site.json: release, links, hero ── */
  data('site').then(function (site) {
    $$('[data-tpl]').forEach(function (el) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) n.nodeValue = n.nodeValue.replace(/\{release\}/g, site.release);
    });
    $$('[data-link]').forEach(function (a) {
      var u = (site.links || {})[a.dataset.link];
      if (u) { a.href = u; return; }
      a.removeAttribute('href'); a.classList.add('soon'); a.setAttribute('aria-disabled', 'true');
      var soon = function () { a.dataset.soon = lang() === 'zh' ? '即将发布' : 'soon'; };
      soon(); rerender.push(soon);
    });
    return site;
  }).then(function (site) {
    return data('scenes').then(function (d) { initHero(site, d.scenes); initScenes(d.scenes, site.defaultQuality === 'hd' ? 'hd' : 'sd'); });
  }).catch(function (e) { console.error(e); });

  /* ── hero film: a loop of short clips, captioned with the request being served ── */
  function initHero(site, scenes) {
    var v = $('#hero-video'), cap = $('#hero-cap'), h = site.hero || {};
    if (!h.src) return;
    if (h.poster) v.poster = abs(h.poster);
    v.src = abs(h.src);
    var clips = h.clips || [], by = {}, cur = -1;
    scenes.forEach(function (s) { by[s.id] = s; });
    var show = function (force) {
      if (!clips.length) return;
      var t = v.currentTime, i = 0, acc = 0;
      for (; i < clips.length; i++) { acc += clips[i].dur; if (t < acc) break; }
      if (i >= clips.length) i = clips.length - 1;
      if (i === cur && !force) return;
      cur = i;
      var c = clips[i], s = by[c.scene]; if (!s) return;
      var r = s.requests[c.req];
      $('#hero-cap-clock').textContent = r.at;
      $('#hero-cap-scene').textContent = T(s.name);
      $('#hero-cap-text').textContent = (lang() === 'zh' ? '“' + r.zh + '”' : '“' + r.en + '”');
      cap.hidden = false;
    };
    v.addEventListener('timeupdate', function () { show(false); });
    v.addEventListener('loadeddata', function () { show(true); });
    rerender.push(function () { show(true); });
    /* play only while on screen */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
      }, { threshold: .15 }).observe(v);
    } else { v.autoplay = true; }
  }

  /* ── scenes: one film, one list of the day's ten requests ── */
  function initScenes(scenes, quality) {
    var tabs = $('#scene-tabs'), list = $('#day-list'), film = $('#film'), v = $('#scene-video');
    var clockEl = $('#film-clock'), fill = $('#film-fill'), buf = $('#film-buf'), track = $('#film-track');
    var cur = scenes[0], active = -1, loaded = null, hd = $('#film-hd');
    try { var q = localStorage.getItem('rde-quality'); if (q === 'hd' || q === 'sd') quality = q; } catch (e) {}
    var src = function () { return abs(typeof cur.video === 'string' ? cur.video : (cur.video[quality] || cur.video.sd || cur.video.hd)); };
    hd.setAttribute('aria-pressed', quality === 'hd');

    var drawTabs = function () {
      tabs.innerHTML = scenes.map(function (s, i) {
        return '<button class="tab" role="tab" type="button" data-id="' + s.id + '" aria-selected="' + (s === cur) + '"><i>' +
          ('0' + (i + 1)).slice(-2) + '</i><span>' + esc(T(s.name)) + '</span></button>';
      }).join('');
    };
    var drawDay = function () {
      $('#day-role').textContent = T(cur.role);
      $('#day-hours').textContent = cur.hours[0] + '–' + cur.hours[1];
      list.innerHTML = cur.requests.map(function (r, i) {
        return '<li><button class="req' + (r.t == null ? ' nofilm' : '') + '" type="button" data-i="' + i + '"' +
          (r.t == null ? ' title="' + (lang() === 'zh' ? '影片中没有这一段' : 'Not in the film') + '"' : '') + '><span class="req-t">' + r.at + '</span><span class="req-x">' +
          esc(lang() === 'zh' ? r.zh : r.en) + '</span><span class="req-who">' + esc(r.who) + '</span></button></li>';
      }).join('');
      active = -1; mark();
    };
    var clockAt = function (t) {
      var c = cur.clock || [], lo = 0, hi = c.length - 1, a = -1;
      while (lo <= hi) { var m = (lo + hi) >> 1; if (c[m][0] <= t) { a = m; lo = m + 1; } else hi = m - 1; }
      return a < 0 ? cur.requests[0].at : c[a][1];
    };
    var mark = function () {
      var t = v.currentTime || 0, i = -1;
      if (film.classList.contains('started')) {
        cur.requests.forEach(function (r, k) { if (r.t != null && t >= r.t - .05) i = k; });
      }
      clockEl.textContent = film.classList.contains('started') ? clockAt(t) : cur.requests[0].at;
      if (v.duration) { fill.style.width = (t / v.duration * 100) + '%'; track.setAttribute('aria-valuenow', Math.round(t / v.duration * 100)); }
      if (i === active) return;
      active = i;
      $$('.req', list).forEach(function (b, k) { b.classList.toggle('on', k === i); });
      /* keep the active request visible inside the list only; never scroll the page */
      var on = $('.req.on', list);
      if (on && list.scrollHeight > list.clientHeight + 2) {
        var top = on.offsetTop, bot = top + on.offsetHeight;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (bot > list.scrollTop + list.clientHeight) list.scrollTop = bot - list.clientHeight;
      }
    };
    var load = function () {
      if (loaded === cur.id) return;
      loaded = cur.id; v.src = src(); v.load();
    };
    var select = function (id, keepPlaying) {
      var s = scenes.filter(function (x) { return x.id === id; })[0];
      if (!s || s === cur) return;
      cur = s; loaded = null;
      film.classList.remove('started', 'playing');
      v.pause(); v.removeAttribute('src'); v.poster = BASE + cur.poster; v.load();
      fill.style.width = '0'; buf.style.width = '0';
      drawTabs(); drawDay();
      if (keepPlaying) { load(); play(); }
    };
    var play = function () { load(); film.classList.add('started'); var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    var toggle = function () { if (v.paused) play(); else v.pause(); };
    var seek = function (t) {
      load(); film.classList.add('started');
      var go = function () { v.currentTime = Math.max(0, Math.min(t, (v.duration || t + 1) - .1)); mark(); };
      if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true });
      play();
    };

    v.poster = BASE + cur.poster;
    drawTabs(); drawDay();
    rerender.push(function () { drawTabs(); drawDay(); });

    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      select(b.dataset.id, !v.paused);
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('.req'); if (!b) return;
      var r = cur.requests[+b.dataset.i];
      if (r.t != null) seek(r.t);
    });
    v.addEventListener('click', toggle);
    $('#film-big').addEventListener('click', play);
    $('#film-pp').addEventListener('click', toggle);
    v.addEventListener('play', function () { film.classList.add('playing'); });
    v.addEventListener('pause', function () { film.classList.remove('playing'); });
    v.addEventListener('timeupdate', mark);
    v.addEventListener('seeked', mark);
    v.addEventListener('progress', function () {
      if (v.duration && v.buffered.length) buf.style.width = (v.buffered.end(v.buffered.length - 1) / v.duration * 100) + '%';
    });
    /* HD / SD: swap the file, keep the place */
    hd.addEventListener('click', function () {
      quality = quality === 'hd' ? 'sd' : 'hd';
      hd.setAttribute('aria-pressed', quality === 'hd');
      try { localStorage.setItem('rde-quality', quality); } catch (e) {}
      if (!loaded) return;
      var t = v.currentTime, playing = !v.paused;
      v.src = src(); v.load();
      v.addEventListener('loadedmetadata', function () { v.currentTime = t; if (playing) play(); }, { once: true });
    });
    $('#film-fs').addEventListener('click', function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (film.requestFullscreen) film.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
    });
    /* scrub */
    var at = function (e) { var r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    var drag = false;
    track.addEventListener('pointerdown', function (e) { drag = true; track.setPointerCapture(e.pointerId); if (v.duration) { v.currentTime = at(e) * v.duration; mark(); } });
    track.addEventListener('pointermove', function (e) { if (drag && v.duration) { v.currentTime = at(e) * v.duration; mark(); } });
    track.addEventListener('pointerup', function () { drag = false; });
    track.addEventListener('keydown', function (e) {
      if (!v.duration) return;
      if (e.key === 'ArrowRight') { v.currentTime = Math.min(v.duration, v.currentTime + 5); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { v.currentTime = Math.max(0, v.currentTime - 5); e.preventDefault(); }
    });
    /* stop the film when the section leaves the screen */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (!es[0].isIntersecting && !v.paused) v.pause(); }, { threshold: 0 }).observe(film);
    }
  }

  /* ── overview: the exam as a grid, ten days across, ten requests down (SVG).
     A small robot goes down each day's column and every request ends in success or fail. Day 1 is slow:
     it lingers at each request while a panel shows the robot at it. Days 2–10 run straight down, each
     a little quicker than the one before, with more done. One timeline, pose(t), evaluated every frame. ── */
  Promise.all([data('scenes'), data('site')]).then(function (both) {
    var d = both[0], box = $('#g-in'), fig = $('#grid10'), nowEl = $('#g-now'), whatEl = $('#g-what');
    var reqs = d.scenes[0].requests, N = reqs.length, D = 10, a, k;
    /* site.json "overviewFigure" picks how the figure is drawn; ?fig=dots|flat|lanes|iso overrides it for
       one visit. 'dots' is the plain one, and the one in use: ten days across, ten requests down, a marker
       stepping through. The other three are later, busier drawings of one shared timeline (further down):
       'flat' (the grid with a robot, a panel for day 1 and success / fail), 'lanes' (a bar of time per
       day) and 'iso' (a floor seen with depth, the real robot on it). */
    var pick = /[?&]fig=(dots|flat|lanes|iso)\b/.exec(location.search), FIG = pick ? pick[1] : both[1].overviewFigure || 'dots';
    fig.classList.toggle('dots', FIG === 'dots');
    if (FIG === 'dots') {
      var gh = '<div class="g-body"><span></span>', gc, gr;
      for (gc = 1; gc <= D; gc++) gh += '<span class="g-d">D' + gc + '</span>';
      for (gr = 0; gr < N; gr++) {
        gh += '<span class="g-t">' + reqs[gr].at + '</span>';
        for (gc = 0; gc < D; gc++) gh += '<i data-n="' + (gc * N + gr) + '"></i>';
      }
      box.innerHTML = gh + '</div>';
      var gDots = [], gDays = $$('.g-d', box), gTimes = $$('.g-t', box), gn = 0, gTimer = null;
      var gStill = root.classList.contains('still') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      $$('i', box).forEach(function (el) { gDots[+el.dataset.n] = el; });
      var paint = function () {
        var day = Math.floor(gn / N), req = gn % N;
        gDots.forEach(function (el, i) { el.className = i < gn ? 'done' : i === gn ? 'now' : ''; });
        gDays.forEach(function (el, i) { el.classList.toggle('on', i === day); });
        gTimes.forEach(function (el, i) { el.classList.toggle('on', i === req); });
        nowEl.textContent = (lang() === 'zh' ? '第 ' + (day + 1) + ' 天 · ' : 'Day ' + (day + 1) + ' · ') + reqs[req].at;
      };
      var tick = function () { gn = (gn + 1) % (D * N); paint(); gTimer = setTimeout(tick, gn === D * N - 1 ? 2600 : gn % N === N - 1 ? 620 : 210); };
      if (gStill) gn = 34;
      paint(); rerender.push(paint);
      if (!gStill && 'IntersectionObserver' in window) {
        new IntersectionObserver(function (es) {
          clearTimeout(gTimer); gTimer = null;
          if (es[0].isIntersecting) gTimer = setTimeout(tick, 400);
        }, { threshold: .2 }).observe(box);
      }
      return;
    }
    var X = function (c) { return 98 + 53 * c; }, Y = function (r) { return 62 + 40 * r; }, YC = 462;
    var dayLb, timeLb, lines, dots, counts, countLb, lead, head, halo, bot, panel, imgs, flag, pLine, pAt, pTx, swapT = 0;
    var BOTSVG = '<g class="bot"><g class="g-bob"><path class="ar-bg" d="M7.6 13.6l-3 5.6 2.2 3.2M22.4 13.6l3 5.6-2.2 3.2"/>' +
      '<rect x="9.5" y="1.5" width="11" height="8.5" rx="3.6" class="bd"/><rect x="11.6" y="4.1" width="6.8" height="2.9" rx="1.45" class="ey"/>' +
      '<path class="bd" d="M10.4 11.6h9.2a2.2 2.2 0 0 1 2.2 2.2v6.4a2 2 0 0 1-2 2h-9.6a2 2 0 0 1-2-2v-6.4a2.2 2.2 0 0 1 2.2-2.2z"/>' +
      '<path class="ar" d="M7.6 13.6l-3 5.6 2.2 3.2M22.4 13.6l3 5.6-2.2 3.2"/>' +
      '<rect x="13" y="22.2" width="4" height="4.2" class="bd"/><path class="bd" d="M7.4 26.4h15.2a2.4 2.4 0 0 1 2.4 2.4v1.4a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 30.2v-1.4a2.4 2.4 0 0 1 2.4-2.4z"/></g></g>';
    var PANELHTML = '<div class="g-panel"><div class="g-pic"><img alt="" decoding="async"><img alt="" decoding="async"><span class="g-flag"></span></div><p><b></b><span></span></p></div>';
    if (FIG === 'flat') {
    var svg = '<svg viewBox="0 0 600 500" aria-hidden="true">';
    for (a = 0; a < D; a++) svg += '<text class="lb d" x="' + X(a) + '" y="26">D' + (a + 1) + '</text>';
    for (k = 0; k < N; k++) svg += '<text class="lb t" x="4" y="' + (Y(k) + 4) + '">' + reqs[k].at + '</text>';
    for (a = 0; a < D; a++) svg += '<line class="trk" x1="' + X(a) + '" y1="' + Y(0) + '" x2="' + X(a) + '" y2="' + Y(N - 1) + '"/>';
    for (a = 0; a < D; a++) svg += '<line class="ln" x1="' + X(a) + '" y1="' + Y(0) + '" x2="' + X(a) + '" y2="' + Y(0) + '"/>';
    for (a = 0; a < D; a++) for (k = 0; k < N; k++) svg += '<circle class="dt" cx="' + X(a) + '" cy="' + Y(k) + '"/>';
    svg += '<text class="ctl" x="4" y="' + (YC + 4) + '"></text>';
    for (a = 0; a < D; a++) svg += '<text class="ct" x="' + X(a) + '" y="' + (YC + 4) + '"></text>';
    svg += '<line class="lead" x1="0" y1="0" x2="0" y2="0"/><circle class="halo" r="10"/><circle class="head" r="3.6"/>' +
      BOTSVG + '</svg>';
    box.innerHTML = svg + PANELHTML;
    dayLb = $$('.lb.d', box); timeLb = $$('.lb.t', box); lines = $$('.ln', box); dots = $$('.dt', box); counts = $$('.ct', box); countLb = $('.ctl', box);
    lead = $('.lead', box); head = $('.head', box); halo = $('.halo', box); bot = $('.bot', box);
    panel = $('.g-panel', box); imgs = $$('img', panel); flag = $('.g-flag', panel); pLine = $('p', panel); pAt = $('p b', panel); pTx = $('p span', panel);
    }
    var still = root.classList.contains('still') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    /* which requests get done on which day. An illustration of what the exam is after (more done as the
       days go by, the hard ones last), not a result: 4 of 10 on day 1, all ten from day 9. */
    var DONE = [4, 5, 6, 7, 7, 8, 9, 9, 10, 10], HARD = [4, 2, 9, 6, 1, 7, 3, 8, 0, 5], OK = [];
    for (a = 0; a < D; a++) for (k = 0; k < N; k++) OK.push(HARD.indexOf(k) >= N - DONE[a]);

    /* the timeline, in seconds; rows as numbers (0 = the first request, -1 = above it) */
    var ease = function (u) { return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
    var sstep = function (lo, hi, x) { x = Math.max(0, Math.min(1, (x - lo) / (hi - lo))); return x * x * (3 - 2 * x); };
    var TOP = -0.75;
    /* day 1: one slow descent that never stops. It lingers at each request (down to about a third of
       its pace) and moves on, so the picture has time without the stop-and-go. rows → time, integrated once. */
    var TD = 14.2, END1 = 1.0, T1 = TD + END1, S1 = 0.004, TT1 = [0], NEAR = 0.4;
    var v1 = function (y) { var dd = y - Math.round(y); return (1 - .66 * Math.exp(-dd * dd / .05)) * (.08 + .92 * sstep(TOP, TOP + .5, y)) * (1 - .8 * sstep(N - 1 - .2, N - 1, y)); };
    for (var yy1 = TOP; yy1 < N - 1 - 1e-9; yy1 += S1) TT1.push(TT1[TT1.length - 1] + S1 / ((v1(yy1) + v1(Math.min(N - 1, yy1 + S1))) / 2));
    var K1 = TD / TT1[TT1.length - 1]; TT1 = TT1.map(function (x) { return x * K1; });
    var time1 = function (y) { return TT1[Math.max(0, Math.min(TT1.length - 1, Math.round((y - TOP) / S1)))]; };   /* when the robot is at row y */
    var HOP = 0.42, COL = [], C0 = [], tc = T1;                  /* days 2–10: straight down, 2.5 s for day 2 … 1.25 s for day 10 */
    for (a = 1; a < D; a++) { COL[a] = 2.5 * Math.pow(1.25 / 2.5, (a - 1) / (D - 2)); C0[a] = tc + HOP; tc += HOP + COL[a]; }
    var TF = tc, HOLD = 3.0, BACK = 1.1, TOTAL = TF + HOLD + BACK;
    /* down a column: gentle off the mark, steady, gentle onto the last dot */
    var run = function (u) { var e = .16; return u < e ? u * u / (2 * e) / (1 - e) : u > 1 - e ? 1 - (1 - u) * (1 - u) / (2 * e) / (1 - e) : (u - e / 2) / (1 - e); };
    var pose = function (t) {
      var o = { t: t, col: 0, gy: TOP, done: 0, now: -1, rest: false, flag: false, alpha: 1, mode: 'day1', panel: false, photo: 0 };
      if (t < T1) {
        if (t < TD) {
          var lo = 0, hi = TT1.length - 1;
          while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (TT1[mid] <= t) lo = mid; else hi = mid; }
          o.gy = TOP + (lo + (t - TT1[lo]) / (TT1[hi] - TT1[lo])) * S1;
        } else o.gy = N - 1;
        o.done = Math.max(0, Math.min(N, Math.floor(o.gy + 1e-3) + 1));          /* a request has its result once the robot is on it */
        var nx = Math.ceil(o.gy - 1e-3); o.now = nx <= N - 1 && nx - o.gy > 1e-3 && nx - o.gy <= NEAR ? nx : -1;   /* the one it is coming up to */
        o.photo = Math.max(0, Math.min(N - 1, Math.floor(o.gy + NEAR)));         /* the picture changes as it comes up to the next one */
        o.flag = o.gy >= o.photo - 1e-3;
        o.alpha = Math.min(1, t / .3);
        o.panel = t > .25 && t < T1 - .15;
      } else if (t < TF) {
        var c = 1; while (c < D - 1 && t >= C0[c] + COL[c]) c++;
        var u = (t - C0[c]) / COL[c];
        if (u < 0) {                                   /* the hop: out at the bottom of one day, in at the top of the next */
          var h = (t - (C0[c] - HOP)) / HOP;
          if (h < .5) { o.col = c - 1; o.gy = N - 1; o.done = N; o.alpha = 1 - sstep(0, .5, h) ; }
          else { o.col = c; o.gy = TOP; o.done = 0; o.alpha = sstep(.5, 1, h); }
        } else { o.col = c; o.gy = TOP + (N - 1 - TOP) * run(Math.min(1, u)); o.done = Math.max(0, Math.min(N, Math.floor(o.gy + 1e-4) + 1)); }
        o.mode = 'fast';
      } else if (t < TF + HOLD) {
        o.col = D - 1; o.gy = N - 1; o.done = N; o.mode = 'hold';
      } else {
        var b = (t - TF - HOLD) / BACK;
        o.col = D - 1; o.gy = N - 1; o.done = N; o.mode = 'back'; o.alpha = 1 - sstep(0, .4, b);
      }
      return o;
    };

    var seen = { L: -1, now: -2, col: -1, row: -1, photo: -1, res: -1, panel: null, label: null, what: null, mode: '', lineCol: -1 }, flip = 0;
    var renderFlat = function (o) {
      var back = o.mode === 'back', zh = lang() === 'zh';
      var x = X(o.col), y = Y(o.gy), W = box.clientWidth, sc = W / 600;
      /* the robot, hovering in the gap above the dot it is on, and the red point under it */
      bot.setAttribute('transform', 'translate(' + (x - 10.5).toFixed(2) + ' ' + (y - 9 - 25.2).toFixed(2) + ') scale(.7)');
      bot.style.opacity = o.alpha.toFixed(2);
      head.setAttribute('cx', x); head.setAttribute('cy', y.toFixed(2)); halo.setAttribute('cx', x); halo.setAttribute('cy', y.toFixed(2));
      var ha = o.mode === 'hold' || back ? 0 : o.alpha; head.style.opacity = ha.toFixed(2); halo.style.opacity = (ha * .16).toFixed(3);
      /* the line of the day so far */
      if (back !== (seen.mode === 'back')) fig.classList.toggle('clearing', back);
      if (!back) {
        for (var c = Math.max(0, Math.min(seen.lineCol, o.col)); c <= o.col; c++) {
          var yy = c < o.col ? Y(N - 1) : Y(Math.max(0, Math.min(N - 1, o.gy)));
          lines[c].setAttribute('y2', yy.toFixed(2)); lines[c].style.opacity = c < o.col || o.gy > 0 ? '' : 0;
        }
        seen.lineCol = o.col;
      }
      /* dots: everything before the robot has its result; in day 1 the one it rests on is red until it is known */
      var L = back ? 0 : o.col * N + o.done, nowAt = back ? -1 : o.now < 0 ? -1 : o.col * N + o.now;
      if (L !== seen.L || nowAt !== seen.now) {
        var lo = seen.L < 0 ? 0 : Math.max(0, Math.min(seen.L, L) - 1), hi = seen.L < 0 || L === 0 ? D * N : Math.min(D * N, Math.max(seen.L, L) + 1);
        for (var n = lo; n < hi; n++) { var cls = 'dt' + (n === nowAt ? ' now' : n < L ? (OK[n] ? ' done' : ' miss') : ''); if (dots[n].getAttribute('class') !== cls) dots[n].setAttribute('class', cls); }
        for (c = 0; c < D; c++) { var full = !back && L >= (c + 1) * N; counts[c].setAttribute('class', 'ct' + (full ? ' on' : '')); if (full && !counts[c].textContent) counts[c].textContent = DONE[c]; }
        countLb.setAttribute('class', 'ctl' + (!back && L >= N ? ' on' : ''));
        countLb.textContent = zh ? '成功' : 'success';
        seen.L = L; seen.now = nowAt;
      }
      if (o.col !== seen.col) { seen.col = o.col; dayLb.forEach(function (el, n) { el.setAttribute('class', 'lb d' + (n === o.col && !back ? ' on' : '')); }); }
      var row = Math.max(0, Math.min(N - 1, Math.round(o.gy)));
      if (row !== seen.row) { seen.row = row; timeLb.forEach(function (el, n) { el.setAttribute('class', 'lb t' + (n === row ? ' on' : '')); }); }
      /* day 1: the panel beside the column, level with the robot */
      if (o.panel !== seen.panel) { seen.panel = o.panel; panel.classList.toggle('on', o.panel); }
      if (o.mode === 'day1') {
        var ph = panel.offsetHeight, py = Math.max(8 * sc, Math.min(box.clientHeight - ph - 40 * sc, y * sc - ph / 2));
        panel.style.transform = 'translate3d(0,' + py.toFixed(1) + 'px,0)';
        lead.setAttribute('x1', x + 10); lead.setAttribute('x2', X(0) + 34.5); lead.setAttribute('y1', y.toFixed(2)); lead.setAttribute('y2', y.toFixed(2));
        if (o.photo !== seen.photo) {
          seen.photo = o.photo; var rq = reqs[o.photo];
          if (rq.thumb) { flip = 1 - flip; imgs[flip].src = BASE + rq.thumb; imgs[flip].classList.add('on'); imgs[1 - flip].classList.remove('on'); }
          var setText = function () { pAt.textContent = rq.at; pTx.textContent = T(rq.short) || ''; pLine.classList.remove('sw'); };
          clearTimeout(swapT); if (still || !pAt.textContent) setText(); else { pLine.classList.add('sw'); swapT = setTimeout(setText, 170); }
        }
      }
      lead.style.opacity = o.panel ? .55 : 0;
      var res = o.mode === 'day1' && o.flag ? (OK[o.photo] ? 1 : 2) : 0;
      if (res !== seen.res) {
        seen.res = res; panel.classList.toggle('is-miss', res === 2);
        flag.classList.toggle('on', res > 0); flag.classList.toggle('no', res === 2);
        if (res) flag.textContent = res === 1 ? (zh ? '成功' : 'success') : (zh ? '失败' : 'fail');
      }
      /* the line under the grid */
      var label = o.mode === 'hold' || back ? (zh ? '十天' : 'ten days') : (zh ? '第 ' + (o.col + 1) + ' 天 · ' : 'Day ' + (o.col + 1) + ' · ') + reqs[row].at;
      if (label !== seen.label) { seen.label = label; nowEl.textContent = label; }
      var what = o.mode === 'day1' && o.panel ? (T(reqs[o.photo].short) || '') : '';
      if (what !== seen.what) { seen.what = what; whatEl.textContent = what; }
      seen.mode = o.mode;
    };

    var t = still ? time1(4.004) : 0, last = 0, running = false, loaded = false;
    var resetFlat = function () { seen.L = -1; seen.now = -2; seen.col = -1; seen.row = -1; seen.photo = -1; seen.res = -1; seen.panel = null; seen.label = null; seen.what = null; seen.lineCol = -1; lines.forEach(function (el) { el.style.opacity = 0; el.setAttribute('y2', Y(0)); }); };

    /* ── the same exam drawn with depth. A floor of ten by ten squares seen from above and to the side
       (a square becomes a 2:1 diamond); the robot is a render of the real R1 Pro at that angle
       (tools/sprite.sh). A success leaves a green peg standing behind the robot, a fail a red ring lying
       flat. Day 1: a screen standing on the back edge shows the robot at each request. Days 2–10: the
       day's name hangs in the same plane, high enough for the robot to pass under it. Nothing keeps time of its own: every height and position is a
       function of pose(t). (u, v) are floor coordinates: u = day, v = request. ── */
    var isoView = function () {
      var A = 27, OX = 290, OY = 132, TH = 12, VH = OY + 10 * A + TH + 32;
      var BH = 116, BW = BH * 0.5333, FOOT = 0.8919;                 /* robot picture: height, width, how far down its floor point is */
      var SU = 2.6, SL = 8, SW = SL * A, PW = SW - 10, PH = PW * 9 / 16, SH = PH + 34, LIFT = 9;   /* the screen: starts at u = SU, SL squares long */
      var HP = 9, RX = 11, RY = 5.5;                                  /* a peg */
      var P = function (u, v) { return [OX + (u - v) * A, OY + (u + v) * A / 2]; };
      var pt = function (u, v, dy) { var p = P(u, v); return p[0].toFixed(1) + ' ' + (p[1] + (dy || 0)).toFixed(1); };
      var f1 = function (x) { return x.toFixed(1); }, f2 = function (x) { return x.toFixed(2); };
      var poly = function (cls, pts, more) { return '<polygon class="' + cls + '" points="' + pts.join(' ') + '"' + (more || '') + '/>'; };
      var post = function (u) { var q = P(u, 0); return '<line class="post" x1="' + f1(q[0]) + '" y1="' + f1(q[1] - LIFT - 1) + '" x2="' + f1(q[0]) + '" y2="' + f1(q[1]) + '"/>'; };
      var s, p, n, sp = P(SU, 0), gp = P(5, 0), cen = [];
      fig.classList.add('iso'); box.style.aspectRatio = '600 / ' + VH;
      s = '<svg viewBox="0 0 600 ' + VH + '" aria-hidden="true"><defs>' +
        '<filter id="g-blur" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="12"/></filter>' +
        '<filter id="g-blur2" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="3"/></filter>' +
        '<radialGradient id="g-shade"><stop offset="0" stop-color="#16150f" stop-opacity=".38"/><stop offset=".6" stop-color="#16150f" stop-opacity=".13"/><stop offset="1" stop-color="#16150f" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="g-peg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#16704a"/><stop offset=".4" stop-color="#1d8659"/><stop offset="1" stop-color="#0f5438"/></linearGradient>' +
        '<clipPath id="g-clip"><rect x="5" y="5" width="' + f1(PW) + '" height="' + f1(PH) + '" rx="5"/></clipPath></defs>';
      /* the floor: a slab with a little thickness and a soft shadow under it */
      s += poly('i-sh', [pt(0, 0, 34), pt(D, 0, 34), pt(D, N, 34), pt(0, N, 34)], ' filter="url(#g-blur)"') +
        poly('i-l', [pt(0, N), pt(D, N), pt(D, N, TH), pt(0, N, TH)]) + poly('i-r', [pt(D, N), pt(D, 0), pt(D, 0, TH), pt(D, N, TH)]) +
        poly('i-top', [pt(0, 0), pt(D, 0), pt(D, N), pt(0, N)]);
      for (a = 0; a < D; a++) s += poly('i-col', [pt(a, 0), pt(a + 1, 0), pt(a + 1, N), pt(a, N)]);
      for (k = 0; k < N; k++) s += poly('i-row', [pt(0, k), pt(D, k), pt(D, k + 1), pt(0, k + 1)]);
      for (a = 1; a < D; a++) s += '<path class="i-g" d="M' + pt(a, 0) + 'L' + pt(a, N) + 'M' + pt(0, a) + 'L' + pt(D, a) + '"/>';
      for (k = 0; k < N; k++) { p = P(D + .5, k + .5); s += '<text class="lb t" x="' + f1(p[0]) + '" y="' + f1(p[1] + TH + 2) + '">' + reqs[k].at + '</text>'; }
      for (a = 0; a < D; a++) { p = P(a + .5, N + .62); s += '<text class="lb d" x="' + f1(p[0]) + '" y="' + f1(p[1] + TH + 4) + '">D' + (a + 1) + '</text><text class="ct" x="' + f1(p[0]) + '" y="' + f1(p[1] + TH + 18) + '"></text>'; }
      /* day 1's screen and the later days' sign, both standing on the back edge */
      s += '<g class="i-scr"><path class="i-scs" filter="url(#g-blur2)" d="M' + pt(SU + .2, 0, 3) + 'L' + pt(SU + SL - .2, 0, 3) + '"/>' + post(SU + .5) + post(SU + SL - .5) +
        '<g transform="matrix(1 .5 0 1 ' + f1(sp[0]) + ' ' + f1(sp[1] - LIFT - SH) + ')"><rect class="fr" width="' + f1(SW) + '" height="' + f1(SH) + '" rx="8"/>' +
        '<rect class="ph" x="5" y="5" width="' + f1(PW) + '" height="' + f1(PH) + '" rx="5"/><g clip-path="url(#g-clip)">' +
        '<image x="5" y="5" width="' + f1(PW) + '" height="' + f1(PH) + '" preserveAspectRatio="xMidYMid slice"/><image x="5" y="5" width="' + f1(PW) + '" height="' + f1(PH) + '" preserveAspectRatio="xMidYMid slice"/></g>' +
        '<g class="fl" transform="translate(13 ' + f1(PH - 22) + ')"><rect height="19" rx="9.5"/><text x="9" y="13"></text></g>' +
        '<g class="tm" transform="translate(13 13)"><rect width="44" height="18" rx="9"/><text class="at" x="22" y="12.6"></text></g>' +
        '<text class="cp tx" x="11" y="' + f1(PH + 24) + '"></text></g></g>' +
        '<g class="i-sign" transform="matrix(1 .5 0 1 ' + f1(gp[0]) + ' ' + f1(gp[1] - BH * FOOT - 18) + ')"><text class="sn" x="3" y="-50"></text><text class="sd" y="0"></text></g>';
      /* the line of each day, then every request: a socket in the floor, and what it turns into */
      for (a = 0; a < D; a++) { p = P(a + .5, .5); s += '<line class="ln" x1="' + f2(p[0]) + '" y1="' + f2(p[1]) + '" x2="' + f2(p[0]) + '" y2="' + f2(p[1]) + '"/>'; }
      for (n = 0; n < D * N; n++) {
        p = P((n / N | 0) + .5, n % N + .5); cen[n] = [+p[0].toFixed(2), +p[1].toFixed(2)];
        s += '<ellipse class="sk" cx="' + cen[n][0] + '" cy="' + cen[n][1] + '" rx="4.4" ry="2.2"/>' + (OK[n] ?
          '<g class="pg"><path class="pb" fill="url(#g-peg)"/><ellipse class="pt" cx="' + cen[n][0] + '" rx="' + RX + '" ry="' + RY + '"/></g>' :
          '<ellipse class="rg" cx="' + cen[n][0] + '" cy="' + cen[n][1] + '"/>');
      }
      s += '<ellipse class="i-now" rx="13" ry="6.5"/><ellipse class="i-shd" rx="33" ry="16.5" fill="url(#g-shade)"/>' +
        '<image class="i-bot" href="' + BASE + 'media/grid/robot.png" width="' + f1(BW) + '" height="' + BH + '"/></svg>';
      box.innerHTML = s;
      var iDay = $$('.lb.d', box), iTime = $$('.lb.t', box), iCnt = $$('.ct', box), strips = $$('.i-col', box), rows = $$('.i-row', box), iLines = $$('.ln', box);
      var sock = $$('.sk', box), pegG = [], pegB = [], pegT = [], ring = [];
      sock.forEach(function (el, i) { var nx = el.nextElementSibling; if (OK[i]) { pegG[i] = nx; pegB[i] = nx.firstChild; pegT[i] = nx.lastChild; } else ring[i] = nx; });
      var nowM = $('.i-now', box), shd = $('.i-shd', box), rb = $('.i-bot', box);
      var scr = $('.i-scr', box), sImgs = $$('image', scr), sFlag = $('.fl', scr), sFlagR = $('.fl rect', scr), sFlagT = $('.fl text', scr), sAt = $('.at', scr), sTx = $('.tx', scr);
      var sign = $('.i-sign', box), sgD = $('.sd', sign), sgN = $('.sn', sign), flipI = 0;

      /* when each request's result shows: once the robot has moved on from it (it stands on the last one, so that one shows a moment after) */
      var show = [];
      (function () {
        var s2, o2, k2, i;
        for (i = 0; i < D * N; i++) show[i] = -1;
        for (s2 = 0; s2 <= TF; s2 += 1 / 240) {
          o2 = pose(s2);
          for (k2 = 0; k2 < N - 1 && k2 <= o2.gy - .55; k2++) { i = o2.col * N + k2; if (show[i] < 0) show[i] = s2; }
          if (o2.gy >= N - 1 - 1e-3) { i = o2.col * N + N - 1; if (show[i] < 0) show[i] = s2 + .3; }
        }
        for (i = 0; i < D * N; i++) if (show[i] < 0) show[i] = TF;
      })();
      var pop = function (u) { if (u <= 0) return 0; if (u >= 1) return 1; var w = u - 1; return 1 + 2.5 * w * w * w + 1.5 * w * w; };   /* up, a touch too far, and back */

      var S = { L: -1, col: -2, row: -1, photo: -1, res: -1, panel: null, sign: null, key: '', label: null, what: null, lineCol: -1 }, gl = [];
      var render = function (o) {
        var back = o.mode === 'back', hold = o.mode === 'hold', zh = lang() === 'zh', tt = o.t, c, q, g, h, e, i;
        /* the robot and its shadow; it steps onto the floor at the back edge and leaves once the ten days are done */
        q = P(o.col + .5, (o.gy < 0 ? o.gy * .28 / -TOP : o.gy) + .5);          /* its run-up fits on the first square */
        var ra = hold ? 1 - sstep(0, .7, tt - TF) : back ? 0 : o.alpha;
        rb.setAttribute('transform', 'translate(' + f2(q[0] - BW / 2) + ' ' + f2(q[1] - BH * FOOT) + ')'); rb.style.opacity = f2(ra);
        shd.setAttribute('cx', f2(q[0])); shd.setAttribute('cy', f2(q[1])); shd.style.opacity = f2(ra);
        /* the line of the day so far */
        if (back !== (seen.mode === 'back')) fig.classList.toggle('clearing', back);
        if (!back) {
          for (c = Math.max(0, Math.min(S.lineCol, o.col)); c <= o.col; c++) {
            q = P(c + .5, (c < o.col ? N - 1 : Math.max(0, Math.min(N - 1, o.gy))) + .5);
            iLines[c].setAttribute('x2', f2(q[0])); iLines[c].setAttribute('y2', f2(q[1])); iLines[c].style.opacity = c < o.col || o.gy > 0 ? '' : 0;
          }
          S.lineCol = o.col;
        }
        /* pegs and rings: each one's height is a function of the time since it showed */
        var sink = back ? 1 - sstep(0, .75, (tt - TF - HOLD) / BACK) : 1;
        for (i = 0; i < D * N; i++) {
          g = pop((tt - show[i]) / .42) * sink;
          if (g === gl[i]) continue;
          gl[i] = g; e = cen[i];
          if (pegG[i]) {
            h = HP * g;
            pegB[i].setAttribute('d', 'M' + (e[0] - RX) + ' ' + f2(e[1] - h) + 'V' + e[1] + 'A' + RX + ' ' + RY + ' 0 0 0 ' + (e[0] + RX) + ' ' + e[1] + 'V' + f2(e[1] - h) + 'Z');
            pegT[i].setAttribute('cy', f2(e[1] - h)); pegG[i].style.opacity = f2(Math.min(1, g * 4));
          } else { ring[i].setAttribute('rx', f2(9 * g)); ring[i].setAttribute('ry', f2(4.5 * g)); ring[i].style.opacity = f2(Math.min(1, g * 3)); }
          sock[i].style.opacity = g > .02 ? 0 : 1;
        }
        /* day 1: a ring on the floor at the request the robot is coming up to */
        var na = 0;
        if (o.mode === 'day1' && o.now >= 0) { na = sstep(NEAR, NEAR * .35, o.now - o.gy); e = cen[o.now]; nowM.setAttribute('cx', e[0]); nowM.setAttribute('cy', e[1]); }
        nowM.style.opacity = f2(na);
        var L = back ? 0 : o.col * N + o.done;
        if (L !== S.L) {
          S.L = L;
          for (c = 0; c < D; c++) { var full = !back && L >= (c + 1) * N; iCnt[c].setAttribute('class', 'ct' + (full ? ' on' : '')); if (full && !iCnt[c].textContent) iCnt[c].textContent = DONE[c]; }
        }
        var cc = back || hold ? -1 : o.col;
        if (cc !== S.col) { S.col = cc; iDay.forEach(function (el, j) { el.setAttribute('class', 'lb d' + (j === cc ? ' on' : '')); }); strips.forEach(function (el, j) { el.setAttribute('class', 'i-col' + (j === cc ? ' on' : '')); }); }
        var row = back || hold ? -1 : o.mode === 'day1' ? o.photo : Math.max(0, Math.min(N - 1, Math.round(o.gy)));   /* in day 1, the request on the screen */
        if (row !== S.row) { S.row = row; iTime.forEach(function (el, j) { el.setAttribute('class', 'lb t' + (j === row ? ' on' : '')); }); rows.forEach(function (el, j) { el.setAttribute('class', 'i-row' + (j === row && o.mode === 'day1' ? ' on' : '')); }); }
        /* day 1: the screen */
        if (o.panel !== S.panel) { S.panel = o.panel; scr.setAttribute('class', 'i-scr' + (o.panel ? ' on' : '') + (S.res === 2 ? ' is-miss' : '')); }
        if (o.mode === 'day1' && o.photo !== S.photo) {
          S.photo = o.photo; var rq = reqs[o.photo];
          if (rq.thumb) { flipI = 1 - flipI; sImgs[flipI].setAttribute('href', BASE + rq.thumb); sImgs[flipI].setAttribute('class', 'on'); sImgs[1 - flipI].setAttribute('class', ''); }
          sAt.textContent = rq.at; sTx.textContent = T(rq.short) || '';
        }
        var res = o.mode === 'day1' && o.flag ? (OK[o.photo] ? 1 : 2) : 0;
        if (res !== S.res) {
          S.res = res; scr.setAttribute('class', 'i-scr' + (o.panel ? ' on' : '') + (res === 2 ? ' is-miss' : ''));
          sFlag.setAttribute('class', 'fl' + (res ? ' on' : '') + (res === 2 ? ' no' : ''));
          if (res) { sFlagT.textContent = res === 1 ? (zh ? '成功' : 'SUCCESS') : (zh ? '失败' : 'FAIL'); sFlagR.setAttribute('width', f1(sFlagT.getComputedTextLength() + 18)); }
        }
        /* days 2–10: the day's name, and how many succeeded so far */
        var sOn = o.mode === 'fast' || hold;
        if (sOn !== S.sign) { S.sign = sOn; sign.setAttribute('class', 'i-sign' + (sOn ? ' on' : '')); }
        if (sOn) {
          var ok = 0; for (i = 0; i < o.done; i++) if (OK[o.col * N + i]) ok++;
          var key = o.col + ':' + ok;
          if (key !== S.key) { S.key = key; sgD.textContent = zh ? '第 ' + (o.col + 1) + ' 天' : 'Day ' + (o.col + 1); sgN.textContent = (zh ? '成功 ' : 'SUCCESS ') + ok + ' / ' + N; }
        }
        /* the line under the figure */
        var label = hold || back ? (zh ? '十天' : 'ten days') : (zh ? '第 ' + (o.col + 1) + ' 天 · ' : 'Day ' + (o.col + 1) + ' · ') + reqs[Math.max(0, row)].at;
        if (label !== S.label) { S.label = label; nowEl.textContent = label; }
        var what = o.mode === 'day1' && o.panel ? (T(reqs[o.photo].short) || '') : '';
        if (what !== S.what) { S.what = what; whatEl.textContent = what; }
        seen.mode = o.mode;
      };
      var reset = function () {
        S.L = -1; S.col = -2; S.row = -2; S.photo = -1; S.res = -1; S.panel = null; S.sign = null; S.key = ''; S.label = null; S.what = null; S.lineCol = -1; gl.length = 0;
        iLines.forEach(function (el, j) { var q = P(j + .5, .5); el.style.opacity = 0; el.setAttribute('x2', f2(q[0])); el.setAttribute('y2', f2(q[1])); });
      };
      return { render: render, reset: reset };
    };
    /* ── the exam as ten lanes, one per day. A day is one bar of time, left to right, and the ten requests
       sit on it at their times of day; they are the same ten every day, so each request is also a column
       down the lanes. The robot rides the day's bar. Day 1: an even share of time per request, slowing at
       each one while a panel under the bar shows it (the idle hours between requests go by quickly).
       Days 2–10: straight across at a steady pace, each day quicker than the one before. ── */
    var lanesView = function () {
      var XL = 46, XR = 560, W = XR - XL, Y0 = 32, PITCH = 46, BAR = 18, VH = Y0 + PITCH * (D - 1) + BAR + 10, SC = .8;
      var M0 = 390, M1 = 1290;                                      /* the bar is the day from 06:30 to 21:30, in minutes */
      var f1 = function (x) { return x.toFixed(1); }, f2 = function (x) { return x.toFixed(2); };
      var xm = reqs.map(function (rq) { var p = rq.at.split(':'); return XL + (+p[0] * 60 + +p[1] - M0) / (M1 - M0) * W; });
      var yb = function (r) { return Y0 + PITCH * r; };
      var clock = function (x) { var m = Math.round(M0 + (x - XL) / W * (M1 - M0)), h = m / 60 | 0; m -= h * 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; };
      /* day 1: where the robot is on the bar when the timeline has it at request number g (0 = the first, TOP =
         the start of the day). A monotone curve through the ten requests, so its speed has no corners. */
      var kx = [TOP], ky = [XL + 3], dl = [], mm = [], i, nk;
      for (i = 0; i < N; i++) { kx.push(i); ky.push(xm[i]); }
      nk = kx.length;
      for (i = 0; i < nk - 1; i++) dl[i] = (ky[i + 1] - ky[i]) / (kx[i + 1] - kx[i]);
      mm[0] = dl[0]; mm[nk - 1] = dl[nk - 2];
      for (i = 1; i < nk - 1; i++) mm[i] = 2 * dl[i - 1] * dl[i] / (dl[i - 1] + dl[i]);
      var xOf = function (g) {
        if (g <= kx[0]) return ky[0];
        if (g >= kx[nk - 1]) return ky[nk - 1];
        var j = g < 0 ? 0 : Math.min(nk - 2, Math.floor(g) + 1), h = kx[j + 1] - kx[j], u = (g - kx[j]) / h, u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * ky[j] + (u3 - 2 * u2 + u) * h * mm[j] + (3 * u2 - 2 * u3) * ky[j + 1] + (u3 - u2) * h * mm[j + 1];
      };
      var s = '<svg viewBox="0 0 600 ' + VH + '" aria-hidden="true">', r;
      fig.classList.add('lanes'); box.style.aspectRatio = '600 / ' + VH;
      for (r = 0; r < D; r++) {
        s += '<text class="lb d" x="1" y="' + (yb(r) + BAR / 2 + 4) + '">D' + (r + 1) + '</text>' +
          '<rect class="bar" x="' + XL + '" y="' + yb(r) + '" width="' + W + '" height="' + BAR + '" rx="6"/>' +
          '<rect class="el" x="' + XL + '" y="' + yb(r) + '" width="0" height="' + BAR + '" rx="6"/>';
        for (k = 0; k < N; k++) s += '<rect class="mk" x="' + f1(xm[k] - 3.5) + '" y="' + (yb(r) + 3) + '" width="7" height="' + (BAR - 6) + '" rx="3.5"/>';
        s += '<text class="ct" x="' + (XR + 18) + '" y="' + (yb(r) + BAR / 2 + 4.5) + '"></text>';
      }
      s += '<line class="lead"/><rect class="hd" width="3" height="' + (BAR + 6) + '" rx="1.5"/><text class="ck"></text>' + BOTSVG + '</svg>';
      box.innerHTML = s + PANELHTML;
      var lDay = $$('.lb.d', box), el = $$('.el', box), mk = $$('.mk', box), ct = $$('.ct', box), ld = $('.lead', box), hd = $('.hd', box), ck = $('.ck', box), rb = $('.bot', box);
      var pn = $('.g-panel', box), pim = $$('img', pn), pfl = $('.g-flag', pn), pp = $('p', pn), pa = $('p b', pn), px = $('p span', pn), sw = 0, flipL = 0;
      var S = { L: -1, now: -2, col: -2, photo: -1, res: -1, panel: null, label: null, what: null, clock: '', lineCol: -1 };

      var render = function (o) {
        var back = o.mode === 'back', hold = o.mode === 'hold', zh = lang() === 'zh', c = o.col, sc = box.clientWidth / 600, x, dn, n, lo, hi, cls;
        if (o.mode === 'day1' || (o.mode === 'fast' && c === 0)) { x = xOf(o.gy); dn = o.done; }          /* (still day 1 while it fades out at its last request) */
        else if (o.mode === 'fast') { x = XL + 3 + (W - 6) * (o.gy - TOP) / (N - 1 - TOP); dn = 0; while (dn < N && xm[dn] <= x + .5) dn++; }
        else { x = XR - 3; dn = N; }
        /* the robot above the day's bar, the time of day behind it, a mark on the bar under it */
        var Y = yb(c), al = hold || back ? 0 : o.alpha, top = Y - 3 - 32 * SC;
        rb.setAttribute('transform', 'translate(' + f2(x - 15 * SC) + ' ' + f2(top) + ') scale(' + SC + ')'); rb.style.opacity = f2(al);
        hd.setAttribute('x', f2(x - 1.5)); hd.setAttribute('y', Y - 3); hd.style.opacity = f2(al);
        ck.setAttribute('x', f2(x - 16)); ck.setAttribute('y', Y - 10); ck.style.opacity = f2(al);
        var cl = clock(x); if (cl !== S.clock) { S.clock = cl; ck.textContent = cl; }
        /* the part of each day that has gone by */
        if (back !== (seen.mode === 'back')) fig.classList.toggle('clearing', back);
        if (!back) {
          for (n = Math.max(0, Math.min(S.lineCol, c)); n <= c; n++) el[n].setAttribute('width', f2(n < c || hold ? W : Math.max(0, x - XL)));
          S.lineCol = c;
        }
        /* marks: every request the robot has passed has its result; in day 1 the one it is coming up to stands out */
        var L = back ? 0 : c * N + dn, nowAt = back || o.mode !== 'day1' || o.now < 0 ? -1 : o.now;
        if (L !== S.L || nowAt !== S.now) {
          lo = S.L < 0 ? 0 : Math.max(0, Math.min(S.L, L) - 1); hi = S.L < 0 || L === 0 ? D * N : Math.min(D * N, Math.max(S.L, L) + 1);
          for (n = lo; n < hi; n++) { cls = 'mk' + (n === nowAt ? ' now' : n < L ? (OK[n] ? ' done' : ' miss') : ''); if (mk[n].getAttribute('class') !== cls) mk[n].setAttribute('class', cls); }
          for (n = 0; n < D; n++) { var full = !back && L >= (n + 1) * N; ct[n].setAttribute('class', 'ct' + (full ? ' on' : '')); if (full && !ct[n].textContent) ct[n].textContent = DONE[n]; }
          S.L = L; S.now = nowAt;
        }
        var cc = back || hold ? -1 : c;
        if (cc !== S.col) { S.col = cc; lDay.forEach(function (e, j) { e.setAttribute('class', 'lb d' + (j === cc ? ' on' : '')); }); }
        /* day 1: the panel under the bar. It travels with the robot at its own slower pace, so the robot is
           always somewhere above it and it never has to jump. */
        if (o.panel !== S.panel) { S.panel = o.panel; pn.classList.toggle('on', o.panel); }
        if (o.mode === 'day1') {
          var pw = pn.offsetWidth, left = XL * sc + (x - XL) / W * (W * sc - pw);
          pn.style.transform = 'translate3d(' + left.toFixed(1) + 'px,' + ((yb(0) + BAR + 16) * sc).toFixed(1) + 'px,0)';
          ld.setAttribute('x1', f2(x)); ld.setAttribute('x2', f2(x)); ld.setAttribute('y1', yb(0) + BAR + 4); ld.setAttribute('y2', yb(0) + BAR + 16);
          if (o.photo !== S.photo) {
            S.photo = o.photo; var rq = reqs[o.photo];
            if (rq.thumb) { flipL = 1 - flipL; pim[flipL].src = BASE + rq.thumb; pim[flipL].classList.add('on'); pim[1 - flipL].classList.remove('on'); }
            var setText = function () { pa.textContent = rq.at; px.textContent = T(rq.short) || ''; pp.classList.remove('sw'); };
            clearTimeout(sw); if (still || !pa.textContent) setText(); else { pp.classList.add('sw'); sw = setTimeout(setText, 170); }
          }
        }
        ld.style.opacity = o.panel ? .55 : 0;
        var res = o.mode === 'day1' && o.flag ? (OK[o.photo] ? 1 : 2) : 0;
        if (res !== S.res) {
          S.res = res; pn.classList.toggle('is-miss', res === 2);
          pfl.classList.toggle('on', res > 0); pfl.classList.toggle('no', res === 2);
          if (res) pfl.textContent = res === 1 ? (zh ? '成功' : 'success') : (zh ? '失败' : 'fail');
        }
        /* the line under the figure */
        var label = hold || back ? (zh ? '十天' : 'ten days') : (zh ? '第 ' + (c + 1) + ' 天 · ' : 'Day ' + (c + 1) + ' · ') + (o.mode === 'day1' ? reqs[o.photo].at : cl);
        if (label !== S.label) { S.label = label; nowEl.textContent = label; }
        var what = o.mode === 'day1' && o.panel ? (T(reqs[o.photo].short) || '') : '';
        if (what !== S.what) { S.what = what; whatEl.textContent = what; }
        seen.mode = o.mode;
      };
      var reset = function () {
        S.L = -1; S.now = -2; S.col = -2; S.photo = -1; S.res = -1; S.panel = null; S.label = null; S.what = null; S.clock = ''; S.lineCol = -1;
        el.forEach(function (e) { e.setAttribute('width', 0); });
      };
      return { render: render, reset: reset };
    };
    var view = FIG === 'iso' ? isoView() : FIG === 'lanes' ? lanesView() : { render: renderFlat, reset: resetFlat }, render = view.render, reset = view.reset;

    var frame = function (ts) {
      if (!running) return;
      if (last) t += Math.min(.1, (ts - last) / 1000);      /* a long gap (tab in the background) does not jump the film */
      last = ts;
      if (t >= TOTAL) { t -= TOTAL; reset(); }
      render(pose(t));
      requestAnimationFrame(frame);
    };
    var redraw = function () { reset(); seen.mode = ''; fig.classList.remove('clearing'); render(pose(t)); };
    redraw(); rerender.push(redraw);
    window.addEventListener('resize', redraw); window.addEventListener('load', redraw);
    /* for checking from the console: the timeline itself, and show(seconds) to freeze the grid at a moment */
    window.__rdeGrid = { pose: pose, total: TOTAL, day1: T1, fast: TF - T1, show: function (x) { running = false; t = x; redraw(); } };
    if (!still && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        var on = es[0].isIntersecting;
        if (on && !loaded) { loaded = true; reqs.forEach(function (rq) { if (rq.thumb) { var im = new Image(); im.src = BASE + rq.thumb; } }); }
        if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); }
        if (!on) running = false;
      }, { threshold: .25 }).observe(box);
    }
  }).catch(function (e) { console.error(e); });

  /* ── robots: the loops load and play only while on screen ── */
  if ('IntersectionObserver' in window) {
    var botIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          if (!v.getAttribute('src')) v.src = v.dataset.src;
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        } else v.pause();
      });
    }, { threshold: .25 });
    $$('.bot video').forEach(function (v) { botIO.observe(v); });
  }

  /* ── leaderboard: score bars, a line chart per mode and the table of every day; below, score against what a day costs and how long it takes ── */
  var subReq = API_BASE ? jsonUrl(API_BASE + 'submissions.json') : data('submissions');
  Promise.all([data('leaderboard'), data('scenes'), data('execution').catch(function () { return null; }), subReq.catch(function () { return null; })]).then(function (a) {
    var lb = a[0], ex = a[2], names = {};
    /* results sent in by others (submissions.json) ride along with the official ones. One that has not been checked yet
       is marked unverified: it is shown only when asked for, gets no rank and is left out of the Pareto frontier */
    ((a[3] || {}).entries || []).forEach(function (s) {
      if (!s || !s.id || !s.results || lb.results[s.id]) return;
      lb.models.push({ id: s.id, name: s.name || s.id, org: s.org || '', harness: s.harness || '', unv: s.verified !== true,
        link: /^https?:\/\//.test(s.link || '') ? s.link : '', jobs: s.jobs || null, cost: s.costUsd || null, wall: s.wallMinutes || null });
      lb.results[s.id] = s.results;
    });
    var nUnv = lb.models.filter(function (m) { return m.unv; }).length, showUnv = false;
    var singleHarness = lb.harness && lb.harness.indexOf('/') < 0 ? lb.harness : '';
    var modelHarness = function (model) {
      return (model.harness == null ? singleHarness : model.harness).trim();
    };
    a[1].scenes.forEach(function (s) { names[s.id] = s.name; });
    var board = $('.board'), rank = $('.rank'), tabs = $('#board-tabs'), legend = $('#board-legend'), charts = $('#board-charts');
    var table = $('#board-table'), note = $('#board-note'), bars = $('#board-bars'), more = $('#board-more'), detail = $('#board-detail'), spend = $('#board-spend');
    var ALL = '*', scene = ALL, days = lb.daysPerExam, hl = null, pinned = null;
    /* motors leads: it is the mode on show, and the other one joins it when asked for */
    var modes = lb.modes.slice().sort(function (a, b) { return (a === 'motors' ? 0 : 1) - (b === 'motors' ? 0 : 1); }), first = modes[0], both = false;
    var onShow = function () { return both ? modes : [first]; };
    var bothBtn = $('#board-both');
    var avg = function (a) { var s = 0, n = 0; a.forEach(function (x) { if (x != null) { s += x; n++; } }); return n ? s / n : null; };
    /* a model keeps its colour whatever the order or the scene */
    var color = {};
    lb.models.forEach(function (m, i) { color[m.id] = 'var(--s' + (i % 8 + 1) + ')'; });
    /* order: by everything a model got done across the board; the number itself is not shown */
    var total = function (m) {
      var s = 0, r = lb.results[m.id] || {};
      Object.keys(r).forEach(function (sc) { lb.modes.forEach(function (k) { ((r[sc][k] || {}).score || []).forEach(function (x) { s += x || 0; }); }); });
      return s;
    };
    var every = lb.models.slice().sort(function (x, y) { return total(y) - total(x); });
    var models = every.filter(function (m) { return !m.unv; });   /* the ones on show */
    var raw = function (m, sc, k) { return ((lb.results[m.id] || {})[sc] || {})[k] || {}; };
    /* the ten days of a model in a mode: one scene's, or day by day the mean of the scenes that have that day */
    var row = function (m, k) {
      if (scene !== ALL) return raw(m, scene, k);
      var out = [];
      for (var d = 0; d < days; d++) {
        /* over all scenes a day counts only once all six are in, so a run still going does not show a day of two scenes as a six-scene mean */
        var vs = lb.scenes.map(function (sc) { return (raw(m, sc, k).score || [])[d]; });
        out.push(vs.some(function (x) { return x == null; }) ? null : avg(vs));
      }
      return { score: out };
    };
    /* the headline number: mean of the days run; over all scenes, the mean of the six scene means */
    var meanAll = function (m, k) { return avg(lb.scenes.map(function (sc) { return avg(raw(m, sc, k).score || []); })); };
    var mean = function (m, k) { return scene !== ALL ? avg(raw(m, scene, k).score || []) : meanAll(m, k); };
    /* what one day costs (USD) and how long it takes (hours, start to hand-in); known per model over all scenes only */
    var usd = function (m, k) { if (m.cost || m.wall) return m.cost && m.cost[k] != null ? m.cost[k] : null; var c = ex && ex.modelCosts && ex.modelCosts[m.id]; return c && c[k] != null ? c[k] / (ex.usdToCny || 1) : null; };
    var hours = function (m, k) { if (m.cost || m.wall) return m.wall && m.wall[k] != null ? m.wall[k] / 60 : null; var c = ex && ex.modelExecutionMinutes && ex.modelExecutionMinutes[m.id]; return c && c[k] && c[k].wall != null ? c[k].wall / 60 : null; };
    var fmtUsd = function (v) { return v == null ? '·' : '$' + v.toFixed(2); };
    var fmtH = function (v) { return v == null ? '·' : v.toFixed(1) + ' h'; };
    var NS = 'http://www.w3.org/2000/svg';
    var el = function (tag, attrs, parent) {
      var e = document.createElementNS(NS, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    };

    var setHl = function (id) {
      hl = id;
      $$('[data-m]', board).forEach(function (e) { e.classList.toggle('dim', !!id && e.dataset.m !== id); });
      $$('button', legend).forEach(function (b) { b.classList.toggle('on', b.dataset.m === id); });
    };

    var drawPlot = function (plot, k) {
      var W = plot.clientWidth, H = plot.clientHeight;
      if (!W || !H) return;
      var m = { l: 30, r: 10, t: 10, b: 24 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
      var X = function (d) { return m.l + iw * d / (days - 1); }, Y = function (v) { return m.t + ih * (1 - v / 100); };
      plot.textContent = '';
      var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': k }, plot);
      [0, 25, 50, 75, 100].forEach(function (v) {
        el('line', { class: 'grid', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg);
        el('text', { class: 'axis', x: m.l - 8, y: Y(v) + 3.5, 'text-anchor': 'end' }, svg).textContent = v;
      });
      for (var d = 0; d < days; d++) el('text', { class: 'axis', x: X(d), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = 'D' + (d + 1);
      var cross = el('line', { class: 'cross', y1: m.t, y2: m.t + ih, x1: 0, x2: 0 }, svg);
      /* draw the weaker models first so the stronger ones sit on top */
      models.slice().reverse().forEach(function (mo) {
        var sc = row(mo, k).score || [], g = el('g', { class: 'ser' + (mo.unv ? ' unv' : '') + (hl && hl !== mo.id ? ' dim' : ''), 'data-m': mo.id, style: '--c:' + color[mo.id] }, svg), dstr = '', pen = false;
        for (var d = 0; d < days; d++) {
          if (sc[d] == null) { pen = false; continue; }
          dstr += (pen ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(sc[d]).toFixed(1); pen = true;
        }
        if (dstr) el('path', { d: dstr }, g);
        for (d = 0; d < days; d++) if (sc[d] != null) el('circle', { cx: X(d).toFixed(1), cy: Y(sc[d]).toFixed(1), r: 3.2, 'data-d': d }, g);
      });
      var tip = document.createElement('div'); tip.className = 'tip'; plot.appendChild(tip);
      var last = -1;
      var show = function (d) {
        if (d === last) return; last = d;
        var zh = lang() === 'zh';
        cross.setAttribute('x1', X(d)); cross.setAttribute('x2', X(d));
        $$('circle', svg).forEach(function (c) { c.setAttribute('r', +c.dataset.d === d ? 4.6 : 3.2); });
        tip.textContent = '';
        var head = document.createElement('b'); head.textContent = (zh ? '第 ' + (d + 1) + ' 天 · ' : 'Day ' + (d + 1) + ' · ') + k; tip.appendChild(head);
        models.map(function (mo) { return { m: mo, v: (row(mo, k).score || [])[d] }; })
          .sort(function (p, q) { return (q.v == null ? -1 : q.v) - (p.v == null ? -1 : p.v); })
          .forEach(function (p) {
            var line = document.createElement('div'), key = document.createElement('i'), nm = document.createElement('span'), val = document.createElement('strong');
            key.style.setProperty('--c', color[p.m.id]); nm.textContent = p.m.name;
            if (p.v == null) { val.className = 'pending'; val.textContent = zh ? '评测进行中' : 'In progress'; }
            else val.textContent = Number(p.v.toFixed(2)) + '/100';
            line.appendChild(key); line.appendChild(nm); line.appendChild(val); tip.appendChild(line);
          });
        var tw = tip.offsetWidth, x = X(d) + 14;
        if (x + tw > W) x = X(d) - 14 - tw;
        tip.style.left = Math.max(0, x) + 'px';
      };
      var move = function (e) {
        var r = plot.getBoundingClientRect(), d = Math.round((e.clientX - r.left - m.l) / iw * (days - 1));
        plot.classList.add('hot'); show(Math.max(0, Math.min(days - 1, d)));
      };
      plot.onpointermove = move; plot.onpointerdown = move;
      plot.onpointerleave = function () { plot.classList.remove('hot'); last = -1; $$('circle', svg).forEach(function (c) { c.setAttribute('r', 3.2); }); };
    };

    var drawDetail = function () {
      if (detail.hidden) return;
      $$('.plot', charts).forEach(function (p) { drawPlot(p, p.dataset.k); });
      setHl(hl);
    };

    var draw = function () {
      var zh = lang() === 'zh';
      tabs.innerHTML = '<button class="tab" role="tab" type="button" data-id="' + ALL + '" aria-selected="' + (scene === ALL) + '"><i>ALL</i><span>' + (zh ? '全部场景' : 'All scenes') + '</span></button>' +
        lb.scenes.map(function (id, i) {
        return '<button class="tab" role="tab" type="button" data-id="' + id + '" aria-selected="' + (id === scene) + '"><i>' +
          ('0' + (i + 1)).slice(-2) + '</i><span>' + esc(T(names[id])) + '</span></button>';
      }).join('');
      /* bars: ranked by the leading mode; with both modes on show, a model's two bars sit one under the other on the same scale */
      var seen = onShow();
      var ranked = models.map(function (m) { return { m: m, v: seen.map(function (k) { return mean(m, k); }) }; })
        .sort(function (p, q) { return (q.v[0] == null ? -1 : q.v[0]) - (p.v[0] == null ? -1 : p.v[0]); });
      bars.classList.toggle('one', seen.length === 1);
      if (bothBtn) bothBtn.setAttribute('aria-pressed', both);
      var nth = 0, unvWord = zh ? '未核验' : 'unverified';   /* only checked results with a leading score are numbered */
      var pendingText = zh ? '评测进行中' : 'Evaluation in progress';
      var unrankedLabel = zh ? '暂未排名' : 'Not ranked yet';
      var ticks = [0, 25, 50, 75, 100].map(function (t) { return '<i style="left:' + t + '%">' + t + '</i>'; }).join('');
      bars.innerHTML = '<table class="rk-table" aria-label="' + (zh ? '各模型得分' : 'Scores by model') + '"><thead><tr class="rk-row rk-head">' +
        '<th scope="col" class="rk-h" aria-label="' + (zh ? '排名' : 'Rank') + '">#</th><th scope="col" class="rk-h">' + (zh ? '模型' : 'Model') + '</th>' +
        '<th scope="col" class="rk-h">Harness</th><th scope="col" class="rk-cells" aria-label="' + (zh ? '得分' : 'Score') + '">' +
        '<div class="rk-cell"><span class="bar-k"></span><div class="rk-top"><div class="rk-keys">' + seen.map(function (k) {
          return '<code data-k="' + esc(k) + '">' + esc(k) + '</code>';
        }).join('') + '</div><div class="ticks">' + ticks + '</div></div><span></span></div></th></tr></thead><tbody>' + ranked.map(function (p, i) {
        var u = p.m.unv, noLead = p.v[0] == null, hasRank = !u && !noLead;
        var job = scene !== ALL && p.m.jobs && p.m.jobs[scene] && p.m.jobs[scene][seen[0]], href = job ? 'https://hub.harborframework.com/jobs/' + job : p.m.link;
        var tag = !u ? '' : href ? '<a class="unv-tag" href="' + esc(href) + '" target="_blank" rel="noopener">' + unvWord + '</a>' : '<span class="unv-tag">' + unvWord + '</span>';
        if (hasRank) nth++;
        return '<tr class="rk-row' + (u ? ' unv' : hasRank && nth === 1 ? ' top' : '') + (noLead ? ' pending-lead' : '') + '"><td class="bar-rank"' +
          (hasRank ? '' : ' aria-label="' + esc(unrankedLabel) + '"') + '>' + (hasRank ? ('0' + nth).slice(-2) : '–') + '</td>' +
          '<th scope="row" class="bar-name"><b>' + esc(p.m.name) + '</b>' + tag + '</th>' +
          '<td class="bar-harness">' + esc(modelHarness(p.m) || '—') + '</td><td class="rk-cells">' +
          seen.map(function (k, ki) {
            var v = p.v[ki];
            if (v == null) {
              return '<div class="rk-cell is-pending"><span class="bar-k">' + esc(k) + '</span>' +
                '<div class="pending-bar" data-k="' + esc(k) + '"><i aria-hidden="true"></i>' +
                '<span class="pb-mode">' + esc(k) + '</span><span class="pb-text">' + esc(pendingText) + '</span></div></div>';
            }
            return '<div class="rk-cell"><span class="bar-k">' + esc(k) + '</span><div class="track" style="--w:' + v.toFixed(1) + '%;--i:' + i + '">' +
              '<i data-k="' + esc(k) + '"></i></div><em>' + formatScore(v) + '</em></div>';
          }).join('') + '</td></tr>';
      }).join('') + '</tbody></table>';
      legend.innerHTML = models.map(function (m) {
        return '<button type="button" data-m="' + esc(m.id) + '" style="--c:' + color[m.id] + '"><i></i>' + esc(m.name) + '</button>';
      }).join('');
      charts.classList.toggle('one', seen.length === 1);
      charts.innerHTML = seen.map(function (k) {
        return '<figure class="chart"><figcaption><code>' + esc(k) + '</code><span>' + (zh ? '当日得分（满分 100）' : 'daily score (out of 100)') + '</span></figcaption><div class="plot" data-k="' + esc(k) + '"></div></figure>';
      }).join('');

      var head = '<div class="b-row b-head"><span>' + (zh ? '模型' : 'Model') + '</span><span>Harness</span><span>' + (zh ? '模式' : 'Mode') + '</span>';
      for (var d = 1; d <= days; d++) head += '<span>D' + d + '</span>';
      head += '</div>';
      var body = models.map(function (m) {
        var rows = seen.map(function (k, ki) {
          var sc = row(m, k).score || [], dn = row(m, k).done || [], cells = '', hasAny = false;
          for (var d = 0; d < days; d++) if (sc[d] != null) { hasAny = true; break; }
          if (!hasAny) {
            cells = '<span class="cell pending">' + esc(pendingText) + '</span>';
          } else {
            for (var d = 0; d < days; d++) {
              var x = sc[d];
              if (x == null) { cells += '<span class="cell na">–</span>'; continue; }
              var tip = (zh ? '第 ' + (d + 1) + ' 天 · ' : 'Day ' + (d + 1) + ' · ') + Number(x.toFixed(2)) + '/100' +
                (scene === ALL ? (zh ? ' · 六个场景平均' : ' · mean of six scenes') : '') +
                (dn[d] != null ? (zh ? ' · 完成 ' + dn[d] + '/' + lb.requestsPerDay : ' · ' + dn[d] + '/' + lb.requestsPerDay + ' done') : '');
              cells += '<span class="cell' + (x >= 46 ? ' hi' : '') + (d < 3 ? ' tip-l' : d > days - 4 ? ' tip-r' : '') + '" style="--v:' + (x / 100).toFixed(2) + '" data-tip="' + tip + '">' + Number(formatScore(x)) + '</span>';
            }
          }
          return (ki === 0 ? '<div class="b-name"><b>' + esc(m.name) + '</b>' + (m.unv ? '<small>' + unvWord + '</small>' : '') + '</div>' +
            '<div class="b-harness">' + esc(modelHarness(m) || '—') + '</div>' : '') +
            '<span class="b-kit">' + esc(k) + '</span>' + cells;
        });
        return '<div class="b-model" data-m="' + esc(m.id) + '" style="--c:' + color[m.id] + '"><div class="b-row b-rows">' + rows.join('') + '</div></div>';
      }).join('');
      table.innerHTML = head + body;
      note.textContent = zh
        ? '得分取十天平均，满分 100；' + (scene === ALL ? '六个场景等权，' : '') + '按 ' + first + ' 得分排序。框架 ' + lb.harness + '，NPC 使用 ' + lb.npcModel + '。数据截至 ' + lb.asOf + '。'
        : 'Scores are ten-day means out of 100' + (scene === ALL ? '; the six scenes carry equal weight' : '') + '. Ranked by ' + first + ' score. Harness: ' + lb.harness + '. NPC: ' + lb.npcModel + '. Results as of ' + lb.asOf + '.';
      if (showUnv && nUnv) note.textContent += zh
        ? '标为“未核验”的结果由提交者自行运行并上传，运行记录尚未核对，不参与排名。'
        : ' Entries marked unverified were run and uploaded by their submitters; their runs have not been checked yet, so they carry no rank.';
      drawDetail();
    };
    draw(); rerender.push(draw);
    /* the second figure: one plot of score against what a day costs or how long it takes, one mode at a time.
       A step line joins the Pareto frontier: the models no other model beats on both counts.
       A click on a model draws three rings round it, one each for its score, its cost and its time, with the numbers beside them. */
    var drawSpend = function () {};
    if (ex && spend) {
      var pfMode = first, pfX = 'usd', pfLog = true, pfSel = null, pfHot = null, pfOrg = null, pfCur = null, pfApply = function () {};
      var pfPlot = $('#spend-plot'), pfModes = $('#spend-modes'), pfXs = $('#spend-x'), pfLogBtn = $('#spend-log'), pfOrgs = $('#spend-orgs');
      /* a colour per lab, in the order the labs first appear */
      var orgs = [], orgColor = {}, pfHues = ['var(--ink)', 'var(--s2)', 'var(--s5)', 'var(--s3)', 'var(--s4)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
      lb.models.forEach(function (mo) { var o = mo.org || ''; if (orgs.indexOf(o) < 0) { orgColor[o] = pfHues[orgs.length % pfHues.length]; orgs.push(o); } });
      var hue = function (mo) { return orgColor[mo.org || '']; };
      var pfLinkKey = $('.k-link', board);
      var pfAxes = {
        usd: {
          f: usd, fmt: fmtUsd, name: { zh: '费用', en: 'Cost' },
          cap: { zh: '一天的 API 费用，美元', en: 'API cost of one day, USD' },
          hint: { zh: '↖ 得分更高，费用更低', en: '↖ higher score, lower cost' }
        },
        hours: {
          f: hours, fmt: fmtH, name: { zh: '用时', en: 'Latency' },
          cap: { zh: '一天从开考到交卷的时长，小时', en: 'wall-clock time of one day, start to hand-in, hours' },
          hint: { zh: '↖ 得分更高，用时更短', en: '↖ higher score, lower latency' }
        }
      };
      /* both modes share the axes, so nothing jumps when the mode changes */
      var pfTop = 20;
      var pfFit = function () {
      pfTop = 20;
      Object.keys(pfAxes).forEach(function (id) {
        var ax = pfAxes[id], xs = [];
        lb.modes.forEach(function (k) {
          models.forEach(function (mo) { var x = ax.f(mo, k), y = meanAll(mo, k); if (x > 0 && y != null) { xs.push(x); pfTop = Math.max(pfTop, Math.ceil(y / 10) * 10); } });
        });
        ax.none = !xs.length; ax.min = Math.min.apply(null, xs); ax.max = Math.max.apply(null, xs);
      });
      };
      pfFit();
      var pfScale = function (id) {
        var ax = pfAxes[id], s = { ticks: [] }, v;
        if (id === 'usd' && pfLog) {
          s.lo = Math.log10(ax.min) - .14; s.hi = Math.log10(ax.max) + .14;
          s.pos = function (v) { return (Math.log10(v) - s.lo) / (s.hi - s.lo); };
          s.ticks = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500].filter(function (v) { return Math.log10(v) >= s.lo && Math.log10(v) <= s.hi; });
          s.tick = function (v) { return '$' + v; };
        } else if (id === 'usd') {
          var step = [1, 2, 5, 10, 20, 50, 100].filter(function (t) { return ax.max / t <= 6; })[0] || 200;
          s.hi = ax.max * 1.06; s.lo = -s.hi * .035;
          s.pos = function (v) { return (v - s.lo) / (s.hi - s.lo); };
          for (v = 0; v <= s.hi; v += step) s.ticks.push(v);
          s.tick = function (v) { return '$' + v; };
        } else {
          s.lo = Math.floor((ax.min - .1) * 2) / 2; s.hi = Math.ceil((ax.max + .1) * 2) / 2;
          s.pos = function (v) { return (v - s.lo) / (s.hi - s.lo); };
          for (v = s.lo; v <= s.hi + 1e-9; v += .5) s.ticks.push(Math.round(v * 2) / 2);
          s.tick = function (v) { return v + ' h'; };
        }
        return s;
      };
      /* the models of the mode on show, and the frontier, cheapest first: a model is on it when it beats every cheaper one */
      var pfState = function () {
        var ax = pfAxes[pfX], best = -1, front = [];
        var set = models.map(function (mo) {
          return { m: mo, harness: modelHarness(mo), base: mo.modelId || mo.id, x: ax.f(mo, pfMode), y: meanAll(mo, pfMode), on: false };
        }).filter(function (q) { return q.x > 0 && q.y != null; });
        set.slice().sort(function (p, q) { return p.x - q.x || q.y - p.y; }).forEach(function (q) { if (!q.m.unv && q.y > best) { best = q.y; q.on = true; front.push(q); } });
        return { ax: ax, set: set, front: front };
      };
      var pfFind = function (st, id) { return id ? st.set.filter(function (q) { return q.m.id === id; })[0] || null : null; };

      var writeModelLabel = function (node, point) {
        node.textContent = point.m.name;
        if (point.harness) {
          var suffix = node.namespaceURI === NS ? document.createElementNS(NS, 'tspan') : document.createElement('span');
          suffix.setAttribute('class', 'pf-harness');
          suffix.textContent = '\u00a0/\u00a0' + point.harness;
          node.appendChild(suffix);
        }
      };

      var drawPf = function (st) {
        var plot = pfPlot, ax = st.ax, set = st.set, W = plot.clientWidth, H = plot.clientHeight;
        pfApply = function () {};
        if (ax.none || !W || !H) return;
        var zh = lang() === 'zh', L = zh ? 'zh' : 'en', sc = pfScale(pfX), isLog = pfX === 'usd' && pfLog;
        plot.textContent = '';
        var slim = W < 520;   /* a phone: names only, the numbers come with a tap */
        var m = { l: slim ? 36 : 44, r: slim ? 12 : 20, t: 28, b: 46 }, iw = W - m.l - m.r, ih = H - m.t - m.b, floor = m.t + ih;
        /* a band above the top of the scale: the best models sit near it, and their names belong over the frontier, not under it */
        var head = slim ? 22 : 36;
        /* zero sits a little above the floor, so a model near zero still has room for its name */
        /* with the log switch on, the score axis is logarithmic too (log(1 + v), so that zero has a place):
           most scores are small next to the best ones, and on an even axis they would all sit in one thin band */
        var yf = function (v) { return pfLog ? Math.log(1 + Math.max(0, v)) : v; };
        var X = function (v) { return m.l + iw * sc.pos(v); }, Y = function (v) { return m.t + head + (ih - 30 - head) * (1 - yf(v) / yf(pfTop)); };
        var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': (zh ? '得分与' + ax.name.zh : 'Score against ' + ax.name.en.toLowerCase()) + ' · ' + pfMode }, plot);
        var yt = [];
        for (var v = 0; v <= pfTop; v += 10) yt.push(v);
        if (pfLog) yt = [0, 1, 2, 5, 10, 20, 50, 100].filter(function (v) { return v <= pfTop; });
        yt.forEach(function (v) {
          el('line', { class: 'grid', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg);
          el('text', { class: 'axis', x: m.l - 10, y: Y(v) + 3.5, 'text-anchor': 'end' }, svg).textContent = v;
        });
        sc.ticks.forEach(function (v) {
          el('line', { class: 'grid', x1: X(v), x2: X(v), y1: m.t, y2: floor }, svg);
          el('text', { class: 'axis', x: X(v), y: floor + 17, 'text-anchor': 'middle' }, svg).textContent = sc.tick(v);
        });
        el('text', { class: 'axis pf-t', x: 0, y: 12 }, svg).textContent = (zh ? '得分（满分 100）' : 'score (out of 100)') + (pfLog ? (zh ? '，对数刻度' : ', log scale') : '');
        el('text', { class: 'axis pf-t', x: W - m.r, y: floor + 38, 'text-anchor': 'end' }, svg).textContent = ax.cap[L] + (isLog ? (zh ? '，对数刻度' : ', log scale') : '');
        var hint = slim ? null : el('text', { class: 'axis pf-hint', x: m.l + 10, y: m.t + 16 }, svg);
        if (hint) hint.textContent = ax.hint[L];
        if (!set.length) return;
        set.forEach(function (q) { q.cx = X(q.x); q.cy = Y(q.y); });
        var boxes = set.map(function (q) { return [q.cx - 11, q.cy - 11, q.cx + 11, q.cy + 11]; });   /* the points first, in the order of set */
        if (hint) {
          var hw = 0; try { hw = hint.getBBox().width; } catch (e) {}
          boxes.push([m.l + 6, m.t + 2, m.l + 14 + (hw || 150), m.t + 22]);
        }
        var along = function (x1, y1, x2, y2) {
          var n = Math.max(1, Math.round((Math.abs(x2 - x1) + Math.abs(y2 - y1)) / 7));
          for (var i = 0; i <= n; i++) { var x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n; boxes.push([x - 3, y - 3, x + 3, y + 3]); }
        };
        /* the frontier: a smooth curve through its points that never turns back down (a monotone cubic),
           running level from the last one to the edge */
        var d = (function (fp) {
          var n = fp.length, sl = [], tg = [], i, out, f1 = function (v) { return v.toFixed(1); };
          if (!n) return '';
          for (i = 0; i < n - 1; i++) sl.push((fp[i + 1].cy - fp[i].cy) / ((fp[i + 1].cx - fp[i].cx) || 1e-6));
          for (i = 0; i < n; i++) tg.push(n < 2 || i === n - 1 ? 0 : i === 0 ? sl[0] : sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2);
          for (i = 0; i < n - 1; i++) {
            if (!sl[i]) { tg[i] = tg[i + 1] = 0; continue; }
            var a = tg[i] / sl[i], b = tg[i + 1] / sl[i], s2 = a * a + b * b;
            if (s2 > 9) { var k = 3 / Math.sqrt(s2); tg[i] = k * a * sl[i]; tg[i + 1] = k * b * sl[i]; }
          }
          out = 'M' + f1(fp[0].cx) + ' ' + f1(fp[0].cy);
          for (i = 0; i < n - 1; i++) {
            var p0 = fp[i], p1 = fp[i + 1], h = (p1.cx - p0.cx) / 3;
            var c = [p0.cx, p0.cy, p0.cx + h, p0.cy + tg[i] * h, p1.cx - h, p1.cy - tg[i + 1] * h, p1.cx, p1.cy];
            out += 'C' + f1(c[2]) + ' ' + f1(c[3]) + ' ' + f1(c[4]) + ' ' + f1(c[5]) + ' ' + f1(c[6]) + ' ' + f1(c[7]);
            var at = function (u) {
              var v = 1 - u;
              return [v * v * v * c[0] + 3 * v * v * u * c[2] + 3 * v * u * u * c[4] + u * u * u * c[6], v * v * v * c[1] + 3 * v * v * u * c[3] + 3 * v * u * u * c[5] + u * u * u * c[7]];
            };
            for (var s = 0; s < 10; s++) { var e0 = at(s / 10), e1 = at((s + 1) / 10); along(e0[0], e0[1], e1[0], e1[1]); }   /* names keep off the curve */
          }
          along(fp[n - 1].cx, fp[n - 1].cy, W - m.r, fp[n - 1].cy);
          return out + 'H' + (W - m.r);
        })(st.front);
        if (st.front.length) el('path', { class: 'pf-under', d: d + 'V' + floor + 'H' + st.front[0].cx.toFixed(1) + 'Z' }, svg);   /* a light tint over what the frontier beats */
        el('path', { class: 'pf-front', d: d }, svg);
        /* one model under several harnesses: a dotted line joins its points */
        var fam = {}, links = [], gLink = el('g', {}, svg);
        set.forEach(function (q) { (fam[q.base] = fam[q.base] || []).push(q); });
        Object.keys(fam).forEach(function (b) {
          var f = fam[b].slice().sort(function (p, q) { return p.x - q.x; });
          /* the one name a model keeps when there is no room for all of its harnesses: the frontier one, or its best */
          var head = f.slice().sort(function (p, q) { return (q.on ? 1 : 0) - (p.on ? 1 : 0) || q.y - p.y; })[0];
          f.forEach(function (q) { q.head = q === head; q.fam = f.length; });
          for (var i = 1; i < f.length; i++) {
            links.push({ a: f[i - 1], b: f[i], el: el('line', { class: 'pf-link', x1: f[i - 1].cx.toFixed(1), y1: f[i - 1].cy.toFixed(1), x2: f[i].cx.toFixed(1), y2: f[i].cy.toFixed(1), style: '--c:' + hue(f[i].m) }, gLink) });
            along(f[i - 1].cx, f[i - 1].cy, f[i].cx, f[i].cy);
          }
        });
        if (pfLinkKey) pfLinkKey.hidden = !links.length;
        /* the points, the frontier's on top */
        set.slice().sort(function (p, q) { return (p.on ? 1 : 0) - (q.on ? 1 : 0); }).forEach(function (q) {
          q.g = el('g', { class: 'pf-pt' + (q.on ? ' on' : '') + (q.m.unv ? ' unv' : ''), 'data-m': q.m.id, style: '--c:' + hue(q.m) }, svg);
          el('circle', { class: 'mk', cx: q.cx.toFixed(1), cy: q.cy.toFixed(1), r: q.on ? 7 : 5.5 }, q.g);
        });
        var gCall = el('g', {}, svg);
        /* by each point its name, and for the frontier its number too, placed where they touch neither a point, the frontier nor another name:
           beside the point when there is room, further out on a thin line when there is not.
           Whoever is placed first gets the best spot, so a few orders are tried and the one with the least crowding is kept. */
        var hit = function (bs, b, own) { return bs.filter(function (c, i) { return i !== own && b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]; }).length; };
        var spots = [];
        [13, 25, 39, 55, 73, 93, 115, 143, 175, 211, 251, 295, 343].forEach(function (r) {
          [0, 180, -45, 45, -90, 90, -135, 135, -22.5, 22.5, -157.5, 157.5, -67.5, 67.5, -112.5, 112.5].forEach(function (deg, i) {
            var an = deg * Math.PI / 180; spots.push([Math.cos(an) * r, Math.sin(an) * r, r, i, 0]);
          });
          /* above and below, the name may also slide sideways */
          [-.38, -.2, .2, .38].forEach(function (sl, i) { spots.push([0, -r, r, 5 + i, sl]); spots.push([0, r, r, 5 + i, sl]); });
        });
        /* every name is built and measured once; a level then says which of them are drawn
           and whether the harness goes on its own line under the model name */
        var all = set.map(function (q, qi) {
          var tx = el('text', { class: 'pf-name' }, q.g), w1 = 0, w2 = 0;
          var l1 = el('tspan', {}, tx), l2 = q.harness ? el('tspan', { class: 'pf-harness', dy: 14 }, tx) : null;
          el('tspan', { class: 'n' }, l1).textContent = q.m.name;
          if (q.on && !slim) el('tspan', { class: 'v', dx: 7 }, l1).textContent = ax.fmt(q.x);
          if (l2) l2.textContent = q.harness;
          try { w1 = l1.getComputedTextLength() + (q.on && !slim ? 7 : 0); w2 = l2 ? l2.getComputedTextLength() : 0; } catch (e) {}
          return { q: q, i: qi, tx: tx, l1: l1, l2: l2, w1: w1 || q.m.name.length * 7, w2: w2 };
        });
        var lead = function (q, b) {   /* from the point to the nearest edge of its name */
          var x = Math.max(b[0] + 3, Math.min(b[2] - 3, q.cx)), y = Math.max(b[1] + 2, Math.min(b[3] - 2, q.cy));
          var dx = x - q.cx, dy = y - q.cy, dl = Math.sqrt(dx * dx + dy * dy) || 1;
          return [q.cx + dx / dl * 8, q.cy + dy / dl * 8, x, y];
        };
        var sided = function (a, b, c, d, x, y) { return (b - d) * (x - c) - (a - c) * (y - d); };
        var crossed = function (p, r) {   /* two leader lines that cross read as a tangle, whatever else is right */
          var a = sided(p[0], p[1], p[2], p[3], r[0], r[1]), b = sided(p[0], p[1], p[2], p[3], r[2], r[3]);
          var c = sided(r[0], r[1], r[2], r[3], p[0], p[1]), d = sided(r[0], r[1], r[2], r[3], p[2], p[3]);
          return (a > 0) !== (b > 0) && (c > 0) !== (d > 0);
        };
        var reach = function (r) { return r > 70 ? (r - 70) * 1.8 : 0; };   /* a name far from its point costs more the further it goes */
        var place = function (order, cap) {
          var bs = boxes.slice(), keep = boxes, names = [], lns = [], total = 0, out = [];
          order.forEach(function (L) {
            if (total >= cap) return;   /* already worse than the best so far */
            var q = L.q, pick = null;
            spots.forEach(function (c) {
              if (pick && c[2] >= pick.n) return;   /* no spot this far out can do better */
              var sx = c[0] > .1 ? 1 : c[0] < -.1 ? -1 : 0, sy = c[1] > .1 ? 1 : c[1] < -.1 ? -1 : 0;
              var bx = q.cx + c[0] + sx * L.w / 2 + c[4] * L.w, by = q.cy + c[1] + sy * L.h / 2;
              var leftEdge = Math.min(m.l + 1, Math.max(1, W - L.w - 8));
              bx = Math.max(leftEdge + L.w / 2 + 3, Math.min(W - L.w / 2 - 4, bx));
              var b = [bx - L.w / 2 - 3, by - L.h / 2 - 2, bx + L.w / 2 + 3, by + L.h / 2 + 2];
              var off = b[0] < leftEdge - .1 || b[2] > W - .9 || b[1] < (slim ? 20 : 1) || b[3] > floor + 1;
              var under = q.on && c[1] > .1;   /* below the point is below the frontier, where the name reads as another model's */
              var n = (off ? 24000 : 0) + hit(names, b, -1) * 20000 + hit(bs, b, -1) * 400 + c[2] + reach(c[2]) + c[3] * .8 + (under ? 300 : 0);
              if (c[2] > 14 && (!pick || n < pick.n)) {   /* the thin line back to the point should cross nothing either */
                var l = lead(q, b), cross = 0, ci;
                for (var s = 1; s < 6; s++) { var lx = l[0] + (l[2] - l[0]) * s / 6, ly = l[1] + (l[3] - l[1]) * s / 6; cross += hit(bs, [lx - 2, ly - 2, lx + 2, ly + 2], L.i); }
                if (cross) n += 150;   /* less bad than one name on another */
                for (ci = 0; ci < lns.length; ci++) if (crossed(lns[ci], l)) n += 260;
              }
              if (!pick || n < pick.n) pick = { n: n, b: b, r: c[2], sx: sx, bx: bx, by: by };
            });
            names.push(pick.b);
            bs.push(pick.b); total += (pick.n + (pick.r > 14 ? pick.r * 2 : 0)) * (q.on ? 2 : 1);   /* the frontier's names matter most */
            if (pick.r > 14) { var pl = lead(q, pick.b); lns.push(pl); boxes = bs; along(pl[0], pl[1], pl[2], pl[3]); boxes = keep; }
            out.push([L, pick]);
          });
          return { total: total, out: out };
        };
        /* what the plan actually looks like, rather than what it cost to find */
        var gauge = function (res) {
          var bs = [], lns = [], g = { ov: 0, cr: 0, far: 0, len: 0, max: 0 };
          res.out.forEach(function (o) {
            var L = o[0], pick = o[1];
            g.ov += hit(bs, pick.b, -1); bs.push(pick.b);
            if (pick.r > 14) {
              var l = lead(L.q, pick.b), dx = l[2] - l[0], dy = l[3] - l[1], d = Math.sqrt(dx * dx + dy * dy);
              g.len += d; if (d > 70) g.far++; g.max = Math.max(g.max, d);
              for (var i = 0; i < lns.length; i++) if (crossed(lns[i], l)) g.cr++;
              lns.push(l);
            }
          });
          g.q = g.ov * 1000 + g.cr * 60 + g.far * 14 + g.len / 40;
          return g;
        };
        /* how much the figure can carry is measured, not guessed: every name with its harness line,
           then the harness line only where it tells two points apart, then one name per model,
           then the frontier alone. The first level that comes out clean is kept, so a roomy plot
           keeps everything and a crowded one thins itself out. */
        var LV = [{ har: 1, cov: 2 }, { har: 0, cov: 2 }, { har: 0, cov: 1 }, { har: 0, cov: 0 }];
        var best = null;
        for (var lv = slim ? 1 : 0; lv < LV.length; lv++) {
          var rule = LV[lv];
          var labs = all.filter(function (L) { return rule.cov === 2 || (rule.cov === 1 ? (L.q.on || L.q.head) : L.q.on); })
            .map(function (L) {
              /* the harness stays wherever it is the only thing telling one point from another */
              var har = !!L.l2 && (rule.har === 1 || L.q.on || L.q.fam > 1);
              return { q: L.q, i: L.i, tx: L.tx, l1: L.l1, l2: har ? L.l2 : null, har: har,
                       w: har ? Math.max(L.w1, L.w2) : L.w1, h: har ? 30 : 16 };
            });
          if (!labs.length) break;
          var by = function (f) { return labs.slice().sort(function (a, b) { return f(a.q, b.q); }); };
          var orders = [
            by(function (p, q) { return (q.on ? 1 : 0) - (p.on ? 1 : 0) || q.y - p.y; }),
            by(function (p, q) { return q.y - p.y; }), by(function (p, q) { return p.y - q.y; }),
            by(function (p, q) { return p.x - q.x; }), by(function (p, q) { return q.x - p.x; }),
            by(function (p, q) { return (q.on ? 1 : 0) - (p.on ? 1 : 0) || p.x - q.x; }),
            by(function (p, q) { return (q.on ? 1 : 0) - (p.on ? 1 : 0) || p.y - q.y; })
          ];
          /* and a fixed set of shuffles, the same on every draw */
          var seed = 7, rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
          for (var oi = 0; oi < (best ? 10 : 24); oi++) {
            var sh = labs.slice();
            for (var si = sh.length - 1; si > 0; si--) { var sj = Math.floor(rnd() * (si + 1)), tmp = sh[si]; sh[si] = sh[sj]; sh[sj] = tmp; }
            orders.push(sh);
          }
          var plan = null;
          orders.forEach(function (ord) { var p = place(ord, plan ? plan.total : Infinity); if (!plan || p.total < plan.total) plan = p; });
          var g = gauge(plan);
          if (!best || g.q < best.g.q) best = { plan: plan, labs: labs, g: g };
          if (!g.ov && !g.cr && g.max <= 110) break;
        }
        var drawn = {};
        best.labs.forEach(function (L) { drawn[L.i] = L; });
        all.forEach(function (L) {   /* a name the chosen level left out, and the harness line it dropped */
          var kept = drawn[L.i];
          if (!kept) { if (L.tx.parentNode) L.tx.parentNode.removeChild(L.tx); return; }
          if (!kept.har && L.l2 && L.l2.parentNode) L.l2.parentNode.removeChild(L.l2);
        });
        best.plan.out.forEach(function (o) {
          var L = o[0], pick = o[1], q = L.q;
          var x = pick.sx > 0 ? pick.bx - L.w / 2 : pick.sx < 0 ? pick.bx + L.w / 2 : pick.bx;
          L.tx.setAttribute('text-anchor', pick.sx > 0 ? 'start' : pick.sx < 0 ? 'end' : 'middle');
          L.l1.setAttribute('x', x.toFixed(1)); if (L.l2) L.l2.setAttribute('x', x.toFixed(1));
          L.tx.setAttribute('y', (pick.by - L.h / 2 + 12.5).toFixed(1));
          if (pick.r > 14) {
            var l = lead(q, pick.b);
            q.g.insertBefore(el('line', { class: 'pf-lead', x1: l[0].toFixed(1), y1: l[1].toFixed(1), x2: l[2].toFixed(1), y2: l[3].toFixed(1) }), L.tx);
          }
        });

        /* the picked model: three rings round its point, each filled as far as its number goes
           (the score out of 100, the cost and the time against the largest on the board), and the three numbers beside them */
        var shown = null, RING = [34, 26, 18];
        var call = function (s) {
          gCall.textContent = '';
          if (!s) return;
          var z = lang() === 'zh', g = el('g', { class: 'pf-call' }, gCall), cx = s.cx, cy = s.cy, c = cx.toFixed(1) + ' ' + cy.toFixed(1);
          var cost = usd(s.m, pfMode), time = hours(s.m, pfMode);
          var rows = [[z ? '得分' : 'Score', formatScore(s.y), s.y / 100],
            [z ? '费用' : 'Cost', fmtUsd(cost), cost == null ? 0 : cost / pfAxes.usd.max],
            [z ? '用时' : 'Latency', fmtH(time), time == null ? 0 : time / pfAxes.hours.max]];
          el('circle', { class: 'bg', cx: cx.toFixed(1), cy: cy.toFixed(1), r: 39 }, g);
          rows.forEach(function (r, i) {
            el('circle', { class: 'trk', cx: cx.toFixed(1), cy: cy.toFixed(1), r: RING[i] }, g);
            el('circle', { class: 'arc a' + i, cx: cx.toFixed(1), cy: cy.toFixed(1), r: RING[i], pathLength: 100, transform: 'rotate(-90 ' + c + ')',
              'stroke-dasharray': (Math.max(.012, Math.min(1, r[2] || 0)) * 100).toFixed(1) + ' 100' }, g);
          });
          el('circle', { class: 'dot', cx: cx.toFixed(1), cy: cy.toFixed(1), r: 7.5, style: 'fill:' + hue(s.m) }, g);
          /* the numbers, on the side with more room */
          var back = el('rect', { class: 'bg', rx: 6 }, g), tx = rows.map(function (r) {
            var t = el('text', { class: 'row' }, g);
            el('tspan', { class: 'k' }, t).textContent = r[0];
            el('tspan', { class: 'v', dx: 7 }, t).textContent = r[1];
            return t;
          }), wmax = 0;
          tx.forEach(function (t) { var w = 0; try { w = t.getBBox().width; } catch (e) {} wmax = Math.max(wmax, w || 90); });
          var side = cx + 60 + wmax + 4 <= W ? 1 : -1;
          rows.forEach(function (r, i) {
            var an = (i - 1) * 45 * Math.PI / 180, ry = cy + (i - 1) * 24;
            el('path', { class: 'ld', d: 'M' + (cx + side * RING[i] * Math.cos(an)).toFixed(1) + ' ' + (cy + RING[i] * Math.sin(an)).toFixed(1) +
              'L' + (cx + side * (i === 1 ? 34 : 25)).toFixed(1) + ' ' + ry.toFixed(1) + 'H' + (cx + side * 53).toFixed(1) }, g);
            tx[i].setAttribute('x', (cx + side * 60).toFixed(1)); tx[i].setAttribute('y', (ry + 4.5).toFixed(1));
            tx[i].setAttribute('text-anchor', side > 0 ? 'start' : 'end');
          });
          var bx = side > 0 ? cx + 55 : cx - 55 - wmax - 10;
          back.setAttribute('x', bx.toFixed(1)); back.setAttribute('y', (cy - 37).toFixed(1));
          back.setAttribute('width', (wmax + 10).toFixed(1)); back.setAttribute('height', 74);
          /* the name under the rings, or over them when the floor is too near */
          var nm = el('text', { class: 'nm', 'text-anchor': 'middle' }, g), nw = 0;
          writeModelLabel(nm, s);
          try { nw = nm.getBBox().width; } catch (e) {}
          nw = nw || nm.textContent.length * 8;
          var left = nw + m.l + 4 <= W ? m.l + 2 : 3, room = W - left - 3;
          if (nw > room) {
            nm.setAttribute('textLength', room);
            nm.setAttribute('lengthAdjust', 'spacingAndGlyphs');
            nw = room;
          }
          nm.setAttribute('x', Math.max(left + nw / 2, Math.min(W - nw / 2 - 3, cx)).toFixed(1));
          nm.setAttribute('y', (cy + 60 <= floor ? cy + 57 : cy - 47).toFixed(1));
        };
        pfApply = function () {
          var s = pfFind(st, pfSel), hot = pfFind(st, pfHot);
          plot.classList.toggle('has-sel', !!s);
          set.forEach(function (q) {
            /* pointing at a model keeps its other harness in view too */
            var dim = s ? q !== s && q.m.id !== pfHot : hot ? q.base !== hot.base : !!pfOrg && (q.m.org || '') !== pfOrg;
            q.dim = dim;
            q.g.classList.toggle('dim', dim); q.g.classList.toggle('sel', q === s);
          });
          links.forEach(function (l) { l.el.classList.toggle('dim', l.a.dim || l.b.dim); });
          if (s !== shown) { shown = s; call(s); }
        };
        pfApply();

        /* pointing at a model tells all three numbers; a click picks it, a click elsewhere lets go */
        var tip = document.createElement('div'); tip.className = 'tip'; plot.appendChild(tip);
        var nearest = function (e) {
          var r = plot.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, near = null, nd = 30 * 30;
          set.forEach(function (q) { var dd = (q.cx - mx) * (q.cx - mx) + (q.cy - my) * (q.cy - my); if (dd < nd) { nd = dd; near = q; } });
          return near;
        };
        var last = null;
        var move = function (e) {
          var near = nearest(e);
          plot.classList.toggle('near', !!near);
          plot.classList.toggle('hot', !!near && near.m.id !== pfSel);
          if (near === last) return;
          last = near; pfHot = near && near.m.id; pfApply();
          if (!near) return;
          var z = lang() === 'zh';
          tip.textContent = '';
          var head = document.createElement('b'), mode = document.createElement('small');
          writeModelLabel(head, near);
          mode.className = 'pf-mode';
          mode.textContent = pfMode + (near.m.unv ? (z ? ' · 未核验' : ' · unverified') : '');
          tip.appendChild(head); tip.appendChild(mode);
          [[z ? '得分' : 'Score', formatScore(near.y)], [z ? '费用' : 'Cost', fmtUsd(usd(near.m, pfMode))], [z ? '用时' : 'Latency', fmtH(hours(near.m, pfMode))]].forEach(function (p) {
            var line = document.createElement('div'), nm = document.createElement('span'), val = document.createElement('strong');
            nm.textContent = p[0]; val.textContent = p[1]; line.appendChild(nm); line.appendChild(val); tip.appendChild(line);
          });
          /* above the point, or below when there is no room above, so the point's own name stays readable */
          var tw = tip.offsetWidth, th = tip.offsetHeight, y = near.cy - 16 - th;
          if (y < 0) y = near.cy + 16;
          tip.style.left = Math.max(0, Math.min(W - tw, near.cx - tw / 2)) + 'px'; tip.style.top = y + 'px';
        };
        plot.onpointermove = move;
        plot.onpointerleave = function () { plot.classList.remove('hot'); plot.classList.remove('near'); last = null; pfHot = null; pfApply(); };
        plot.onclick = function (e) {
          var near = nearest(e);
          plot.classList.remove('hot');
          pfPick(near && near.m.id !== pfSel ? near.m.id : null);
        };
      };

      var pfPick = function (id) { pfSel = id; pfHot = null; pfApply(); };

      drawSpend = function () {
        var L = lang();
        pfModes.innerHTML = modes.map(function (k) {
          return '<button type="button" role="tab" data-k="' + esc(k) + '" aria-selected="' + (k === pfMode) + '">' + esc(k) + '</button>';
        }).join('');
        pfXs.innerHTML = Object.keys(pfAxes).filter(function (id) { return !pfAxes[id].none; }).map(function (id) {
          return '<button type="button" role="tab" data-x="' + id + '" aria-selected="' + (id === pfX) + '">' + pfAxes[id].name[L] + '</button>';
        }).join('');
        pfLogBtn.hidden = false; pfLogBtn.setAttribute('aria-pressed', pfLog);   /* the switch is for both axes; time alone stays even */
        pfOrgs.innerHTML = orgs.filter(function (o) { return o && models.some(function (mo) { return (mo.org || '') === o; }); }).map(function (o) {
          return '<button type="button" data-o="' + esc(o) + '" style="--c:' + orgColor[o] + '"><i></i>' + esc(o) + '</button>';
        }).join('');
        pfFit();
        pfCur = pfState();
        if (!pfFind(pfCur, pfSel)) pfSel = null;
        drawPf(pfCur);
      };
      var pfLab = function (o) { pfOrg = o; pfApply(); };
      pfOrgs.addEventListener('pointerover', function (e) { var b = e.target.closest('button'); pfLab(b ? b.dataset.o : null); });
      pfOrgs.addEventListener('pointerleave', function () { pfLab(null); });
      pfOrgs.addEventListener('focusin', function (e) { var b = e.target.closest('button'); pfLab(b ? b.dataset.o : null); });
      pfOrgs.addEventListener('focusout', function () { pfLab(null); });
      pfModes.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.dataset.k === pfMode) return; pfMode = b.dataset.k; drawSpend(); });
      pfXs.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.dataset.x === pfX) return; pfX = b.dataset.x; drawSpend(); });
      pfLogBtn.addEventListener('click', function () { pfLog = !pfLog; drawSpend(); });
      spend.hidden = false;
      drawSpend(); rerender.push(drawSpend);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawSpend);   /* names are measured, so once more when the fonts are in */
    }
    tabs.addEventListener('click', function (e) { var b = e.target.closest('.tab'); if (!b) return; scene = b.dataset.id; draw(); });
    if (bothBtn) {
      if (modes.length < 2) bothBtn.hidden = true;
      bothBtn.addEventListener('click', function () { both = !both; draw(); });
    }
    /* the results that have not been checked yet come and go with one switch, which stands by the plot and by the ranking */
    var unvBtns = $$('[data-unv]', board), unvKey = $('.k-unv', board);
    var setUnv = function (on) {
      showUnv = !!on && nUnv > 0;
      models = every.filter(function (m) { return showUnv || !m.unv; });
      /* the switch is always there; with nothing to show yet it is greyed and says so */
      unvBtns.forEach(function (b) {
        b.disabled = !nUnv; b.setAttribute('aria-pressed', showUnv); var n = $('b', b); if (n) n.textContent = nUnv;
        if (nUnv) b.removeAttribute('title'); else b.title = lang() === 'zh' ? '暂无未核验结果' : 'No unverified results yet';
      });
      if (unvKey) unvKey.hidden = !showUnv;
      if (hl && !models.some(function (m) { return m.id === hl; })) hl = pinned = null;
      draw(); drawSpend();
    };
    unvBtns.forEach(function (b) { b.addEventListener('click', function () { setUnv(!showUnv); }); });
    setUnv(/[?&]unverified\b/.test(location.search));
    rerender.push(function () { if (!nUnv) unvBtns.forEach(function (b) { b.title = lang() === 'zh' ? '暂无未核验结果' : 'No unverified results yet'; }); });   /* ?unverified in the address opens the page with them on show */
    /* the daily detail opens in place, below the bars */
    more.addEventListener('click', function () {
      var open = detail.hidden;
      detail.hidden = !open; more.setAttribute('aria-expanded', open);
      if (open) drawDetail();
    });
    /* pointing at a model, in the legend or the table, lifts its line; a click on the legend keeps it */
    legend.addEventListener('pointerover', function (e) { var b = e.target.closest('button'); if (b) setHl(b.dataset.m); });
    legend.addEventListener('pointerleave', function () { setHl(pinned); });
    legend.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; pinned = pinned === b.dataset.m ? null : b.dataset.m; setHl(pinned); });
    table.addEventListener('pointerover', function (e) { var r = e.target.closest('.b-model'); if (r) setHl(r.dataset.m); });
    table.addEventListener('pointerleave', function () { setHl(pinned); });
    var rz = null;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { drawDetail(); drawSpend(); }, 120); });
  }).catch(function (e) { console.error(e); });

  /* ── the form that sends in a leaderboard entry: the fields, score.json read in the page, one request to the site's service ── */
  (function () {
    var form = $('#sub-form');
    if (!form) return;
    var SCENES = ['home', 'office', 'library', 'hospital', 'restaurant', 'supermarket'], MODES = ['motors', 'nav'], DAYS = 10;
    var sum = $('#sub-sum'), msg = $('#sub-msg'), fname = $('#sub-name'), costBox = $('#sub-cost'), btn = $('button[type="submit"]', form), fileBox = $('.sub-file', form);
    var score = null, seen = null, said = null, okFile = false;   /* the file's content; what it holds; the last thing told, kept so it follows the language */
    var say = function (el, o, bad) { el.classList.toggle('bad', !!bad); el.innerHTML = o ? T(o) : ''; };
    var tell = function (o, bad) { said = [o, bad]; say(msg, o, bad); };
    /* what a score.json holds: per mode the scenes with a full ten days, and whether the harness reported a cost */
    var look = function (s) {
      if (!s || s.format !== 'rde-score/1' || !Array.isArray(s.runs)) return null;
      var by = {};
      s.runs.forEach(function (r) {
        var m = /^rde[a-z0-9]*-([a-z]+)-(\d+)d-([a-z]+)$/.exec((r && r.package) || '');
        if (!m || SCENES.indexOf(m[1]) < 0 || MODES.indexOf(m[3]) < 0 || +m[2] !== DAYS || !Array.isArray(r.days) || r.days.length !== DAYS) return;
        var o = by[m[3]] = by[m[3]] || { scenes: {}, cost: true, ids: true };
        if (!/^[0-9a-f-]{36}$/i.test(r.job_id || '')) o.ids = false;
        o.scenes[m[1]] = r.days.reduce(function (a, d) { return a + (+d.reward || 0) * 100; }, 0) / DAYS;
        if (!r.days.every(function (d) { return typeof d.cost_usd === 'number'; }) || !r.days.some(function (d) { return d.cost_usd > 0; })) o.cost = false;
      });
      return by;
    };
    var draw = function () {
      var zh = lang() === 'zh';
      costBox.hidden = true; costBox.textContent = '';
      okFile = false;
      if (!seen) { if (score === false) say(sum, { zh: '这不是 <code>leaderboard.py --pack</code> 生成的 score.json。', en: 'This is not a score.json written by <code>leaderboard.py --pack</code>.' }, true); else say(sum, null); return; }
      var parts = [], bad = false, need = [];
      MODES.forEach(function (k) {
        var o = seen[k]; if (!o) return;
        var lack = SCENES.filter(function (sc) { return o.scenes[sc] == null; });
        if (lack.length) { bad = true; parts.push('<code>' + k + '</code> ' + (zh ? '缺少场景：' : 'lacks ') + lack.join(zh ? '、' : ', ')); return; }
        if (!o.ids) { bad = true; parts.push('<code>' + k + '</code> ' + (zh ? '缺少运行编号，请用最新的 <code>leaderboard.py</code> 重新打包' : 'has no job ids: pack again with the current <code>leaderboard.py</code>')); return; }
        var mean = SCENES.reduce(function (a, sc) { return a + o.scenes[sc]; }, 0) / SCENES.length;
        parts.push('<code>' + k + '</code> ' + (zh ? '六个场景齐全，平均 ' : 'all six scenes, mean ') + formatScore(mean));
        if (!o.cost) need.push(k);
      });
      if (!parts.length) { bad = true; parts.push(zh ? '文件里没有十天的 motors 或 nav 考试。' : 'The file has no ten-day motors or nav exams.'); }
      sum.classList.toggle('bad', bad); sum.innerHTML = parts.join(zh ? '；' : '; ') + (bad ? '' : zh ? '。请确认这些运行已公开上传到 Harbor Hub。' : '. Please make sure these runs are on Harbor Hub as public.');
      okFile = !bad;
      if (need.length && !bad) {
        costBox.hidden = false;
        costBox.innerHTML = '<span>' + (zh ? '一天的 API 费用，美元（选填；填了才会出现在费用图上）' : 'API cost of one day, USD (optional; needed for the cost plot)') + '</span><div class="sub-costs">' +
          need.map(function (k) { return '<label>' + k + '<input type="number" name="cost-' + k + '" min="0" step="0.01" inputmode="decimal"></label>'; }).join('') + '</div>';
      }
    };
    rerender.push(function () { draw(); if (said) say(msg, said[0], said[1]); });
    form.score.addEventListener('change', function () {
      var f = form.score.files[0];
      score = seen = null; fname.textContent = f ? f.name : ''; fileBox.classList.remove('bad');
      if (!f) return draw();
      if (f.size > 500 * 1024) { score = false; return draw(); }
      var rd = new FileReader();
      rd.onload = function () { try { score = JSON.parse(rd.result); seen = look(score); } catch (e) { seen = null; } if (!seen) score = false; draw(); };
      rd.readAsText(f);
    });
    form.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('bad'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var miss = ['org', 'model', 'harness'].filter(function (n) { var el = form[n], empty = !el.value.trim(); el.classList.toggle('bad', empty); return empty; });
      fileBox.classList.toggle('bad', !okFile);
      if (miss.length || !okFile) return tell({ zh: '请填写机构、模型和智能体框架，并选择一份完整的 score.json。', en: 'Please give the organization, the model and the agent harness, and choose a complete score.json.' }, true);
      var body = { org: form.org.value, model: form.model.value, harness: form.harness.value, contact: form.contact.value, website: form.website.value, score: score, costUsd: {} };
      $$('input[name^="cost-"]', form).forEach(function (el) { if (el.value !== '') body.costUsd[el.name.slice(5)] = +el.value; });
      btn.disabled = true; tell({ zh: '正在提交…', en: 'Submitting…' });
      fetch((API_BASE || BASE) + 'api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (r) {
          btn.disabled = false;
          if (!r.ok) return tell(r.error || { zh: '提交没有成功，请稍后再试。', en: 'The submission did not go through; please try again later.' }, true);
          var go = '<a href="?unverified#leaderboard">';
          tell({ zh: '已收到，编号 ' + esc(r.id) + '。成绩已列入排行榜，标为“未核验”。' + go + '在排行榜上查看 →</a>',
            en: 'Received as ' + esc(r.id) + '. The entry is on the leaderboard, marked unverified. ' + go + 'See it there →</a>' });
          form.reset(); score = seen = null; fname.textContent = ''; draw();
        })
        .catch(function () { btn.disabled = false; tell({ zh: '提交通道暂时不可用，请稍后再试。', en: 'Submissions cannot be taken right now; please try again later.' }, true); });
    });
  })();

})();
