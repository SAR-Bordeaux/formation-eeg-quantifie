/* =====================================================================
   formation.js — onglet « Formation » : modules de cours + figures générées
   Chaque module : « L'essentiel » (simple) puis « Pour aller plus loin » (équations).
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP, S = G.SYNTH, T = G.TRENDS, V = G.VIEWS, P = G.PLOT, C = P.C;

  /* ---------------------------------------------------------------- petits composants */
  const ess = (h) => `<div class="essentiel"><div class="ess-h">L'essentiel</div>${h}</div>`;
  const deep = (title, h) => `<details class="deep"><summary>Pour aller plus loin : ${title}</summary>${h}</details>`;
  const banner = (t, cls = "dark") => `<div class="banner ${cls}">${t}</div>`;
  const stats = (arr) => `<div class="stats">${arr.map(([v, l, c]) => `<div class="stat"><div class="sv ${c || ""}">${v}</div><div class="sl">${l}</div></div>`).join("")}</div>`;
  const fig = (name, cls = "") => `<div class="lz ${cls}" data-fig="${name}"></div>`;
  const eq = (lines) => `<div class="eq">${lines.join("<br>")}</div>`;
  const defs = (items) => `<ul class="defs">${items.map(([s, d]) => `<li><b>${s}</b> : ${d}</li>`).join("")}</ul>`;
  const nums = (items) => `<ol class="steps">${items.map(([n, t], i) => `<li><span class="nb ${n || ""}">${i + 1}</span> ${t}</li>`).join("")}</ol>`;
  const refs = (t) => `<p class="refs">${t}</p>`;

  /* lazy : construit la figure quand elle devient visible */
  function lazyMount(root, builders) {
    const io = "IntersectionObserver" in window ? new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); build(e.target); } }), { rootMargin: "200px" }) : null;
    function build(el) {
      el.innerHTML = `<div class="loading"><span class="spin"></span> Génération de la figure (signal synthétique)…</div>`;
      setTimeout(() => {
        el.innerHTML = "";
        try { builders[el.dataset.fig](el); } catch (e) { el.innerHTML = `<div class="card bad">Erreur : ${e.message}</div>`; console.error(e); }
      }, 20);
    }
    root.querySelectorAll(".lz").forEach((el) => (io ? io.observe(el) : build(el)));
  }

  /* ---------------------------------------------------------------- figures */
  const FIGS = {
    /* Du signal au spectre, interactif */
    fourier(el) {
      el.innerHTML = `<div class="btnrow seg"></div><div class="two"><div class="f-raw"></div><div class="f-psd"></div></div><p class="small muted f-note"></p>`;
      const states = {
        "Éveil calme": { note: "Pic alpha net vers 9–10 Hz : cerveau bien perfusé, réactif.", make: (s) => new S.Record(60, s, { wTheta: 0.4, wAlpha: 1.3, wBeta: 0.3, rms: 20 }) },
        "Sédation (bolus)": { note: "Plus de delta et une bande « fuseaux » vers 13 Hz : effet médicamenteux, diffus.", make: (s) => { const R = new S.Record(60, s, { wAlpha: 0.3, rms: 16 }); R.bolus(0, 2, 1e6, 45, 14); return R; } },
        "Ischémie": { note: "L'alpha s'effondre, le delta augmente : le cortex ralentit faute de débit.", make: (s) => { const R = new S.Record(60, s, { wAlpha: 0.08, wBeta: 0.08, rms: 14 }); const x = D.band(R.n, R.rng, 1.6, 0.7); for (const [c] of S.CHANNELS) R._addSeg(c, 0, x, 28); return R; } },
        "Crise": { note: "Énergie concentrée sur la fréquence de décharge et ses harmoniques.", make: (s) => { const R = new S.Record(60, s, { rms: 10 }); R.seizure(0, 60, { fStart: 4.2, fEnd: 3.6, lvf: 0.5, A1: 150 }); return R; } },
      };
      const seg = el.querySelector(".seg");
      const show = (name) => {
        seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === name));
        const R = states[name].make(31), x = R.signals()["C3-P3"];
        const sp = D.spectrogram(x.subarray(4 * D.FS), 2), Sm = new Float64Array(sp.nF);
        for (let e = 0; e < sp.nT; e++) for (let k = 0; k < sp.nF; k++) Sm[k] += sp.S[e * sp.nF + k] / sp.nT;
        const fr = el.querySelector(".f-raw"), fp = el.querySelector(".f-psd"); fr.innerHTML = ""; fp.innerHTML = "";
        P.figure(fr, {
          height: (W) => (W < 560 ? 210 : 260), draw(ctx, W, H, api) {
            const ml = api.small ? 46 : 56, p = api.panel(ml, 22, W - ml - 10, H - 66, [0, 4], [-80, 80]);
            ctx.fillStyle = "#ffe08a"; ctx.globalAlpha = 0.4; ctx.fillRect(p.X(0), p.y, p.X(2) - p.X(0), p.h); ctx.globalAlpha = 1;
            api.text(p.X(1), p.y - 10, "1 époque = 2 s", { bold: true });
            const n = 4 * D.FS, xs = new Float64Array(n), ys = new Float64Array(n); for (let i = 0; i < n; i++) { xs[i] = i / D.FS; ys[i] = x[10 * D.FS + i]; }
            api.line(p, xs, ys, C.ink, 1); api.frame(p);
            api.yticks(p, [-50, 0, 50], ["−50", "0", "50"], { title: "x(t) (µV)", titleOffset: api.small ? 30 : 38 });
            api.xticks(p, [0, 1, 2, 3, 4], ["0", "1", "2", "3", "4"], { title: "Temps t (s)" });
          },
        });
        V.spectrumFig(fp, [{ f: sp.f, S: Sm }], { fmax: 30 });
        el.querySelector(".f-note").textContent = states[name].note;
      };
      Object.keys(states).forEach((k) => { const b = document.createElement("button"); b.className = "btn small"; b.textContent = k; b.onclick = () => show(k); seg.appendChild(b); });
      show("Éveil calme");
    },
    cdsa(el) {
      const R = new S.Record(3600, 13, { sides: "G" }); R.seizure(600, 100, { A1: 180 }); R.movement(1680, 300); R.bolus(2520);
      V.spectroFig(el, R.signals(), {
        sides: ["G"], aeeg: false, colorbar: true, labels: { G: "Spectrogramme" },
        draw: (ctx, W, H, api, Pp) => [[650, "A"], [1830, "B"], [2800, "C"]].forEach(([t, n]) => api.badge(Pp.G.X(t), Pp.G.y - 14, n)),
      });
    },
    aeegPipe(el) {
      const R = new S.Record(1800, 7); R.seizure(900, 90, { A1: 180 });
      const x = R.signals()["F3-C3"], y = D.sosfiltfilt(D.SOS_AEEG, x), ab = y.map(Math.abs), env = D.movingAvgSame(ab, 64);
      const ae = D.aeeg(x), i0 = 300 * D.FS, L = 8 * D.FS, tt = new Float64Array(L);
      for (let i = 0; i < L; i++) tt[i] = i / D.FS;
      const rows = [["1. EEG brut", x], ["2. Filtre passe-bande 2–15 Hz", y], ["3. Redressement |y| et enveloppe", ab]];
      P.figure(el, {
        height: (W) => (W < 560 ? 420 : 500), draw(ctx, W, H, api) {
          const ml = api.small ? 44 : 56, w = W - ml - 12, hr = api.small ? 58 : 70;
          rows.forEach(([t, z], k) => {
            const y0 = 22 + k * (hr + 26), seg = Array.from(z.subarray(i0, i0 + L)), mx = Math.max(...seg.map(Math.abs));
            const p = api.panel(ml, y0, w, hr, [0, 8], k === 2 ? [0, mx] : [-mx, mx]);
            api.text(ml, y0 - 10, t, { align: "left", bold: true });
            api.line(p, tt, seg, C.ink, 0.9);
            if (k === 2) api.line(p, tt, Array.from(env.subarray(i0, i0 + L)), C.acc, 2.4);
            api.frame(p, "b");
          });
          const y3 = 22 + 3 * (hr + 26), p = api.panel(ml, y3, w, H - y3 - 40, [0, 1800], [0, 2.3]);
          api.text(ml, y3 - 10, api.small ? "4. Compression : 1 colonne = 15 s, semi-log" : "4. Compression : 1 colonne = 15 s, échelle semi-log (30 min affichées)", { align: "left", bold: true });
          P.drawAeeg(api, p, ae, C.blue); api.frame(p); P.timeAxis(api, p, "min", 5, { title: "Temps (min)" });
        },
      });
    },
    aeegPatterns(el) {
      const pats = [
        ["Continu", new S.Record(1200, 41).signals()["F3-C3"]],
        ["Discontinu", S.burstSuppression(1200, 42, () => 0.25, { burstAmp: 1.6 })],
        ["Burst-suppr.", S.burstSuppression(1200, 43, () => 0.8, { burstAmp: 3 })],
        ["Inactif", S.suppressed(1200, 44, 1.2)],
        ["Crises", (() => { const R = new S.Record(1200, 45); for (const t of [120, 470, 820]) R.seizure(t, 90, { A1: 180, postTau: 120, postDepth: 0.6 }); return R.signals()["F3-C3"]; })()],
      ].map(([n, x]) => [n, D.aeeg(x)]);
      P.figure(el, {
        caption: "20 min par panneau. Pointillés : 5 et 10 µV.",
        height: (W) => (W < 560 ? 200 : 240), draw(ctx, W, H, api) {
          const ml = api.small ? 34 : 46, gap = api.small ? 4 : 10, w = (W - ml - 8 - gap * 4) / 5;
          pats.forEach(([n, ae], k) => {
            const p = api.panel(ml + k * (w + gap), 26, w, H - 40, [0, 1200], [0, 2.3]);
            P.drawAeeg(api, p, ae, C.blue, { ylab: k === 0 });
            api.frame(p); api.text(p.x + p.w / 2, 12, n, { bold: true, fs: api.small ? 9 : 12 });
          });
        },
      });
    },
    criseTrends(el) {
      const R = new S.Record(1800, 5); R.seizure(480, 100, { A1: 180 }); R.seizure(1260, 85, { A1: 170 });
      const e = R.events[0];
      V.spectroFig(el, R.signals(), {
        colorbar: true,
        draw: (ctx, W, H, api, Pp) => {
          api.badge(Pp.G.X(e.t0 - 60), Pp.G.y - 14, "1"); api.badge(Pp.G.X(e.t0 + e.D * 0.75), Pp.G.y - 14, "2"); api.badge(Pp.G.X(e.t0 + e.D + 150), Pp.G.y - 14, "3");
          api.badge(Pp.aeeg.X(e.t0 - 90), Pp.aeeg.y + 18, "4");
        },
      });
    },
    criseRaw(el) {
      el.innerHTML = `<div class="two"><div class="a"></div><div class="b"></div></div>`;
      const R = new S.Record(400, 21); R.seizure(60, 90, { A1: 180 }); R.chewing(250, 60);
      const s = R.signals();
      V.rawFig(el.querySelector(".a"), s, 100, 6, { spacing: 200, title: "CRISE", titleColor: C.red });
      V.rawFig(el.querySelector(".b"), s, 270, 6, { spacing: 200, title: "ARTEFACT (mâchonnement)", titleColor: C.grey });
    },
    detect(el) {
      const R = new S.Record(2400, 9);
      R.seizure(300, 90, { A1: 180 }); R.chewing(840, 70); R.seizure(1440, 30, { A1: 90, spreadGain: 0.1, postDepth: 0.3 }); R.seizure(1920, 80, { A1: 170 });
      const t = [], p = [];
      const bump = (x, a, b, h) => h * Math.min(1, Math.max(0, (x - a) / 15)) * Math.min(1, Math.max(0, (b - x) / 15));
      for (let x = 0; x < 2400; x += 2) { t.push(x); p.push(Math.max(0.05 + 0.04 * Math.abs(Math.sin(x / 97)), bump(x, 320, 410, 0.95), bump(x, 860, 920, 0.88), bump(x, 1446, 1472, 0.35), bump(x, 1940, 2005, 0.93))); }
      V.spectroFig(el, R.signals(), {
        aeeg: false, sides: ["G"], detect: { t, p },
        draw: (ctx, W, H, api, Pp) => [[355, "✓ crise", C.green], [880, "✗ artefact", C.red], [1452, "crise ratée", C.orange], [1960, "✓ crise", C.green]].forEach(([x, l, c]) => api.text(Pp.detect.X(x), Pp.detect.y - 12, l, { color: c, bold: true, fs: api.small ? 9 : 12 })),
      });
    },
    ese(el) {
      const rng = D.makeRng(3), R = new S.Record(7200, 17, { sides: "G" }); let t = 300; const on = [];
      while (t < 4400) { const Dd = rng.uniform(80, 100); R.seizure(t, Dd, { A1: rng.uniform(160, 190), postTau: 150, postDepth: 0.6 }); on.push([t, Dd]); t += Dd + rng.uniform(140, 230); }
      const burden = on.reduce((a, [t0, Dd]) => a + Math.max(0, Math.min(t0 + Dd, on[0][0] + 3600) - Math.max(t0, on[0][0])), 0) / 3600;
      const f = V.spectroFig(el, R.signals(), {
        sides: ["G"], smooth: 5, labels: { G: "Spectrogramme gauche" },
        caption: `Simulation : ${on.length} crises ; sur la première heure, ${Math.round(100 * burden)} % du temps passé en crise.`,
        draw: (ctx, W, H, api, Pp) => {
          for (const p of Pp.rows) api.vline(p, 4700, C.green, { lw: 3, dash: [6, 4] });
          api.text(Pp.G.X(4700) + 4, Pp.G.y - 12, "traitement", { align: "left", color: C.green, bold: true });
          api.bracket(Pp.G, on[0][0], on[on.length - 1][0] + on[on.length - 1][1], C.red, api.small ? "crises répétées" : "crises qui se répètent");
        },
      });
      void f;
    },
    acns(el) {
      el.innerHTML = `<div class="grid2"><div></div><div></div><div></div><div></div></div>`;
      const cells = el.querySelectorAll(".grid2 > div");
      [["LPD", "LPD : décharges périodiques latéralisées (~1 Hz)", { side: "G", rate: 1.0 }, C.ink], ["GPD", "GPD : décharges périodiques généralisées (~1,5 Hz)", { rate: 1.5 }, C.ink],
        ["LRDA", "LRDA : delta rythmique latéralisée (~1,6 Hz)", { side: "G", rate: 1.6 }, C.ink], ["crise", "CRISE : > 2,5 Hz ≥ 10 s ou évolution nette", { side: "G", fStart: 4.5 }, C.red]]
        .forEach(([k, title, o, col], i) => V.rawFig(cells[i], S.iicPattern(k, 52 + i, o).sig, 0, 10, { title, titleColor: col, spacing: 170, lw: 0.8 }));
    },
    icrSpectrum(el) {
      const mk = (o, extra) => { const R = new S.Record(120, 90, o); if (extra) { const x = D.band(R.n, R.rng, 1.8, 0.8); for (const [c] of S.CHANNELS) R._addSeg(c, 0, x, extra); } return R.signals()["C3-P3"]; };
      const avg = (x) => { const sp = D.spectrogram(x, 2), m = new Float64Array(sp.nF); for (let e = 0; e < sp.nT; e++) for (let k = 0; k < sp.nF; k++) m[k] += sp.S[e * sp.nF + k] / sp.nT; return { f: sp.f, S: m }; };
      const a = avg(mk({ wAlpha: 0.9, rms: 18 })), b = avg(mk({ wAlpha: 0.15, wBeta: 0.1, rms: 14 }, 22));
      V.spectrumFig(el, [{ ...a, color: C.ink, name: "Bien perfusé" }, { ...b, color: C.red, dash: [6, 4], name: "Ischémie" }], { fmax: 20, tag: "SIMULATION" });
    },
    icrA(el) { V.adrFig(el, T.adrScenario(1013, "normal"), { ymax: 0.5 }); },
    icrB(el) {
      const sc = T.adrScenario(2024, "icr", { side: "G", ti: 5 * 24 + 2, lead: 34 }), m = sc.meta;
      const f = V.adrFig(el, sc, {});
      f.setOverlay((ctx, W, H, api) => {
        const p = f.P.adr; api.vline(p, m.ti + 1, C.orange, { lw: 2.5 }); api.vline(p, m.td, C.ink, { lw: 2.5, dash: [6, 4] });
        api.text(p.X(m.ti + 1) - 4, p.y + 10, "ALERTE EEG", { align: "right", color: C.orange, bold: true });
        api.text(p.X(m.td) + 4, p.y + 10, "DÉFICIT", { align: "left", bold: true });
        api.text((p.X(m.ti + 1) + p.X(m.td)) / 2, p.y + 28, `${Math.round(m.td - m.ti - 1)} h`, { bold: true });
      });
      const r = document.createElement("div"); el.appendChild(r);
      const rf = V.ravFig(r, sc, 4 * 24, 8 * 24, { caption: "RAV : à droite ça oscille (normal) ; à gauche la courbe devient plate (zone bleutée) = le cortex ne réagit plus." });
      rf.setOverlay((ctx, W, H, api) => api.span(rf.P.G, m.ti + 4, m.td + 6, C.blue, 0.12));
      const z = document.createElement("div"); el.appendChild(z);
      const zs = T.zmapScenario(2025, "icr", { quad: 0, ti: 6 * 24 - 2 });
      V.zmapFig(z, zs, 5 * 24 + 12, 8 * 24, { quads: [0, 1], caption: "Versus Baseline (baseline manuelle J2) : bleu sur α/β, rouge sur δ, à gauche seulement. Les traits violets verticaux = soins." });
    },
    icrTrap1(el) {
      el.innerHTML = `<div class="two"><div class="a"></div><div class="b"></div></div>`;
      const a = T.zmapScenario(4242, "icr", { quad: 0, ti: 6 * 24, baseline: "auto", recStart: 20 }), m = T.zmapScenario(4242, "icr", { quad: 0, ti: 6 * 24, baseline: "manual", recStart: 20 });
      V.zmapFig(el.querySelector(".a"), a, 5 * 24, 9 * 24, { quads: [0, 1], caption: "<b class='red'>✘ Baseline AUTOMATIQUE</b> (prise à J0 sous sédation) : tout est coloré, on ne voit rien." });
      V.zmapFig(el.querySelector(".b"), m, 5 * 24, 9 * 24, { quads: [0, 1], caption: "<b class='teal'>✔ Baseline MANUELLE</b> (J2, patient stable) : l'ICR saute aux yeux." });
    },
    icrTrap2(el) {
      const zs = T.zmapScenario(5151, "mix", { quad: 3 }), m = zs.meta;
      const f = V.zmapFig(el, zs, 5 * 24 + 6, 6 * 24 + 6, {
        draw: (ctx, W, H, api, Pp) => {
          const p = Pp.rows[0], care = m.care.find(([a]) => a > 5 * 24 + 7 && a < m.ts - 1);
          if (care) api.badge(p.X(care[0]), p.y + 10, "1");
          api.badge(p.X((m.ts + m.te) / 2), p.y + 10, "2");
          api.badge(Pp.rows[3].X((m.es + m.ee) / 2), Pp.rows[3].y + Pp.rows[3].h / 2, "3");
        },
      });
      void f;
    },
    icrD(el) {
      const sc = T.adrScenario(909, "icr", { side: "G", ti: 6 * 24 + 8, lead: 26, spikes: true }), m = sc.meta;
      const f = V.adrFig(el, sc, { spikes: true, t0: 5 * 24, t1: 10 * 24 });
      f.setOverlay((ctx, W, H, api) => {
        for (const p of [f.P.spikes, f.P.adr]) { api.vline(p, m.tsp + 6, C.purple, { dash: [5, 3] }); api.vline(p, m.ti + 1, C.orange, { dash: [5, 3] }); api.vline(p, m.td, C.ink, { dash: [5, 3] }); }
        api.text(f.P.spikes.X(m.tsp + 6), f.P.spikes.y - 10, "1. pointes", { color: C.purple, bold: true, align: "right" });
        api.text(f.P.adr.X(m.ti + 1) + 4, f.P.adr.y + 10, "2. ralentissement", { color: C.orange, bold: true, align: "left" });
        api.text(f.P.adr.X(m.td) + 4, f.P.adr.y + 28, "3. déficit", { bold: true, align: "left" });
      });
    },
    bs(el) {
      const pt = (t) => { const h = t / 3600; if (h < 1) return 0; if (h < 1.5) return 0.75 * (h - 1) / 0.5; if (h < 6) return 0.75; if (h < 7) return 0.75 * (7 - h); return 0; };
      /* 8 h générées par tranches de 30 min (plus rapide) */
      const ts = [], sr = []; let raw = null;
      for (let c = 0; c < 16; c++) {
        const off = c * 1800, x = S.burstSuppression(1800, 61 + c, (t) => pt(off + t), { burstAmp: 3 });
        const r = D.suppressionRatio(x); r.t.forEach((v, i) => { ts.push(off + v); sr.push(r.sr[i]); });
        if (c === 7) raw = x;
      }
      const i0 = (3.5 * 3600 - 7 * 1800) * D.FS;
      P.figure(el, {
        height: (W) => (W < 560 ? 380 : 440), draw(ctx, W, H, api) {
          const ml = api.small ? 46 : 58, w = W - ml - 12, h1 = api.small ? 120 : 140;
          const p = api.panel(ml, 26, w, h1, [0, 20], [-120, 120]);
          ctx.fillStyle = "#cfe2f3"; ctx.fillRect(p.x, p.Y(5), p.w, p.Y(-5) - p.Y(5));
          const n = 20 * D.FS, xs = new Float64Array(n), ys = new Float64Array(n); for (let i = 0; i < n; i++) { xs[i] = i / D.FS; ys[i] = raw[i0 + i]; }
          api.line(p, xs, ys, C.ink, 0.8); api.frame(p);
          api.yticks(p, [-100, 0, 100], ["−100", "0", "100"], { title: "µV", titleOffset: api.small ? 32 : 40 });
          api.xticks(p, [0, 5, 10, 15, 20], ["0", "5", "10", "15", "20 s"]);
          api.text(ml, 12, api.small ? "EEG brut à 3 h 30 (bande bleue : < 10 µV)" : "EEG brut à 3 h 30 : bouffées séparées par des suppressions (< 10 µV, bande bleue)", { align: "left", bold: true });
          const y2 = 26 + h1 + 44, q = api.panel(ml, y2, w, H - y2 - 40, [0, 8 * 3600], [0, 100]);
          ctx.fillStyle = "#e8def8"; ctx.fillRect(q.x, q.Y(99), q.w, q.Y(50) - q.Y(99));
          api.line(q, ts, sr, C.purple, 2); api.frame(q);
          api.yticks(q, [0, 25, 50, 75, 100], null, { title: "Suppression (%)", titleOffset: api.small ? 32 : 40 });
          P.timeAxis(api, q, "h", 1, { title: "Temps" });
          for (const [x, t] of [[1.0, "induction"], [3.75, "plateau"], [6.5, "sevrage"]]) api.text(q.X(x * 3600), q.y + 10, t, { bold: true });
          api.text(q.x + q.w - 6, q.Y(58), "burst-suppression (50–99 %)", { align: "right", color: C.purple });
        },
      });
    },
    acr(el) {
      const xc = new S.Record(30, 71, { wAlpha: 0.8, rms: 18 }).signals()["C3-P3"], xs = S.suppressed(30, 72, 1.5), xb = S.burstSuppression(30, 73, () => 0.72, { identical: true });
      V.traceFig(el, null, { dur: 20, rows: 3, traces: [{ x: xc, title: "Continu, variable", color: C.green }, { x: xs, title: "Suppression < 10 µV : hautement malin", color: C.red }, { x: xb, title: "Burst-suppression (bouffées identiques) : hautement malin", color: C.red }] });
    },
    artefacts(el) {
      el.innerHTML = `<div class="grid2"><div></div><div></div><div></div><div></div></div>`;
      const cells = el.querySelectorAll(".grid2 > div");
      [["Muscle (EMG)", (R) => R.muscle(400, 500, 35)], ["Soins / mouvement", (R) => R.movement(500, 240)], ["Électrode droite", (R) => R.electrode(450, 420, "D")], ["Bolus de sédation", (R) => R.bolus(400)]]
        .forEach(([name, fn], j) => {
          const R = new S.Record(1200, 80 + j); fn(R);
          const h = document.createElement("div"); h.className = "fig-title"; h.textContent = name; cells[j].appendChild(h);
          V.spectroFig(cells[j], R.signals(), { aeeg: false, labels: { G: "G", D: "D" } });
        });
    },
    artRaw(el) {
      el.innerHTML = `<div class="grid3"><div></div><div></div><div></div></div>`;
      const c = el.querySelectorAll(".grid3 > div");
      [["mâchonnement", "Mâchonnement : EMG rythmique, partout"], ["muscle", "Muscle : très rapide, continu, partout"], ["électrode", "Électrode C3 : pops en opposition de phase"]]
        .forEach(([k, t], i) => V.rawFig(c[i], S.iicPattern(k, 300 + i, { side: "G" }).sig, 0, 6, { title: t, spacing: 220, lw: 0.7, height: (W) => 260 }));
    },
  };

  /* ---------------------------------------------------------------- modules */
  const MODULES = [
    {
      id: "pourquoi", short: "Pourquoi quantifier ?", title: "Pourquoi quantifier l'EEG ?", who: "Tous",
      html: () => `${stats([["8 640", "pages de 10 s pour 24 h d'EEG continu", "blue"], ["6 vs 19 min", "de relecture : tendances vs EEG brut (6 h d'EEG)", "teal"], ["≥ 2 / jour", "relectures recommandées par un neurophysiologiste", "red"]])}
        ${ess(`<p>Le <b>qEEG</b> (EEG quantifié) transforme chaque époque de quelques secondes en quelques nombres (puissance par fréquence, amplitude, asymétrie, rythmicité), puis les affiche sur des heures : une <b>tendance</b>. On voit en un coup d'œil ce qui change.</p>`)}
        ${banner("Le qEEG sert à TRIER des heures d'EEG ; le diagnostic se fait sur l'EEG brut")}
        <h3>Quand faut-il un EEG continu ?</h3>
        ${nums([["red", "<b>Crises non convulsives suspectées</b> : trouble de conscience inexpliqué, après un état de mal convulsif, lésion supratentorielle aiguë, curarisation."], ["red", "<b>Mouvements paroxystiques douteux</b> et suivi du traitement d'un état de mal."], ["blue", "<b>Ischémie chez le patient à risque</b> : HSA, jusqu'à la fin de la fenêtre de vasospasme (≈ J14)."], ["teal", "<b>Coma induit et sédation profonde</b> : titration, burst-suppression."], ["ink", "<b>Pronostic</b>, en particulier après arrêt cardiaque."]])}
        <div class="card soft"><b>Durée :</b> ≥ 24 h en général ; ≥ 48 h si coma, décharges périodiques ou sédation. <b>Relecture experte :</b> ≥ 2 fois par jour pour les crises, ≥ 3 fois par jour pour le vasospasme.</div>
        ${banner("Indications validées : surtout les crises. Ischémie, sédation, pronostic : « suggérées »", "dark")}
        ${refs("Haider et al., Neurology 2016 ; Herman et al. (ACNS), J Clin Neurophysiol 2015.")}`,
    },
    {
      id: "fourier", short: "Du signal au spectre", title: "Du signal au spectre : la transformée de Fourier", who: "Tous",
      html: () => `${ess(`<p>Un EEG est une somme d'oscillations de fréquences différentes, un peu comme un accord de musique est une somme de notes. La <b>transformée de Fourier</b> (FFT) fait l'inverse de l'oreille : elle « démixe » une époque de 2 s et dit <b>combien d'énergie</b> il y a à chaque fréquence. C'est le <b>spectre</b>.</p>`)}
        <div class="bands"><span class="bd d"><b>δ</b> 0,5–4 Hz</span><span class="bd t"><b>θ</b> 4–8 Hz</span><span class="bd a"><b>α</b> 8–13 Hz</span><span class="bd b"><b>β</b> 13–30 Hz</span></div>
        <p><b>Essayez :</b> changez d'état cérébral et regardez comment le spectre se déforme.</p>
        ${fig("fourier")}
        ${deep("transformée de Fourier discrète et densité spectrale", `
          <p><b>1. Découpage.</b> Le signal x(t) (µV), échantillonné à FS = 128 Hz, est découpé en époques de durée T = 2 s, soit N = FS × T = 256 échantillons x(n), n = 0 … N − 1.</p>
          <p><b>2. Fenêtrage.</b> Chaque époque est multipliée par une fenêtre de Hann pour limiter les « fuites » spectrales dues aux bords :</p>
          ${eq(["w(n) = 0,5 − 0,5 × cos(2π × n / (N − 1))"])}
          <p><b>3. Transformée de Fourier discrète</b> (calculée par l'algorithme FFT, en N × log2(N) opérations) :</p>
          ${eq(["X(k) = Σ [n = 0 … N − 1]  w(n) × x(n) × exp(−i × 2π × k × n / N)", "f(k) = k × FS / N = k / T"])}
          <p><b>4. Densité spectrale de puissance</b> (périodogramme unilatéral normalisé) :</p>
          ${eq(["S(f(k)) = 2 × |X(k)|² / (FS × Σ w(n)²)"])}
          ${defs([["x(n)", "échantillon n de l'époque (µV)"], ["w(n)", "fenêtre de Hann (sans unité)"], ["X(k)", "coefficient complexe de Fourier (µV)"], ["f(k)", "fréquence de la raie k (Hz)"], ["Δf = 1 / T", "résolution fréquentielle : 0,5 Hz pour T = 2 s"], ["S(f)", "densité spectrale de puissance (µV²/Hz)"]])}
          <p><b>5. Puissance de bande</b> : on somme le spectre sur une bande [fa ; fb[ :</p>
          ${eq(["P(fa, fb) = Σ [fa ≤ f(k) < fb]  S(f(k)) × Δf     (µV²)"])}
          <p>Par le théorème de Parseval, la somme de P sur toutes les bandes est (à la fenêtre près) la variance du signal : la puissance est donc l'« énergie par seconde » de l'EEG, répartie par fréquence.</p>
          <p><b>Compromis temps-fréquence.</b> Δf = 1 / T : allonger l'époque affine la résolution en fréquence mais lisse les événements brefs. Le spectrogramme (module suivant) empile ces spectres au fil du temps. Le spectre d'une seule époque est très bruité (écart-type de l'ordre de sa moyenne) : on moyenne plusieurs époques (méthode de Welch) ou on lisse dans le temps.</p>`)}`,
    },
    {
      id: "spectrogramme", short: "Lire un spectrogramme", title: "Lire un spectrogramme (CDSA)", who: "Tous",
      html: () => `${ess(`<p>Le spectrogramme empile les spectres de chaque époque de 2 s : <b>x = le temps</b>, <b>y = la fréquence</b> (0,5–20 Hz), <b>couleur = la puissance</b> (bleu faible → rouge fort). On lit des <b>motifs</b> et leur forme dans le temps, pas une couleur isolée.</p>`)}
        ${fig("cdsa")}
        ${nums([["red", "<b>A — Crise</b> : « flamme » brutale, fréquence qui décroît, puis assombrissement."], ["ink", "<b>B — Mouvement / soins</b> : bloc rouge en très basse fréquence, bref."], ["blue", "<b>C — Bolus de sédation</b> : bande β (~13 Hz) + delta, durable."]])}
        ${banner("Lire le motif et sa forme dans le temps, pas une couleur isolée")}
        ${deep("échelle des couleurs et résolution", `<p>La couleur code la puissance en décibels relatifs à 1 µV²/Hz :</p>${eq(["L(f, t) = 10 × log10( S(f, t) / 1 µV²/Hz )     (dB)"])}
          <p>Ici l'échelle va de −12 dB (bleu foncé) à +22 dB (rouge foncé), soit un rapport de puissance de 10^3,4 ≈ 2 500 : l'échelle logarithmique permet de voir à la fois le delta (très puissant) et le bêta (faible). Chaque colonne correspond à une époque de 2 s (Δt = 2 s, Δf = 0,5 Hz) ; un lissage sur 3 époques réduit le « grain ». Comparer <b>toujours G et D</b> : un changement unilatéral est cérébral jusqu'à preuve du contraire, un changement bilatéral simultané est souvent systémique ou technique.</p>`)}`,
    },
    {
      id: "aeeg", short: "L'aEEG", title: "L'aEEG : construction et lecture", who: "Tous",
      html: () => `${ess(`<p>L'aEEG (EEG d'amplitude intégrée) résume l'<b>amplitude</b> de l'EEG sur de longues durées : chaque colonne de quelques secondes devient une barre verticale entre une <b>marge inférieure</b> (le « fond » entre les ondes) et une <b>marge supérieure</b> (les plus grandes ondes). La marge inférieure est la plus informative.</p>`)}
        ${fig("aeegPipe")}
        <h3>Les 5 aspects</h3>${fig("aeegPatterns")}
        <table class="tbl"><tr><th>Aspect</th><th>Critère visuel</th><th>Contexte</th></tr>
          <tr><td><b>Continu</b></td><td>marge inf. > 5 µV, sup. 10–50 µV</td><td>fond normal ou sédation légère</td></tr>
          <tr><td><b>Discontinu</b></td><td>marge inf. variable < 5 µV</td><td>sédation, encéphalopathie</td></tr>
          <tr><td><b>Burst-suppression</b></td><td>marge inf. ≈ 0–2 µV, bouffées > 25 µV</td><td>coma profond, anesthésie</td></tr>
          <tr><td><b>Inactif</b></td><td>< 5 µV</td><td>suppression sévère</td></tr>
          <tr><td><b>Crises</b></td><td>élévation brutale des 2 marges</td><td>puis dépression post-critique</td></tr></table>
        ${banner("La marge inférieure est la plus informative", "orange")}
        ${deep("la chaîne de calcul de l'aEEG", `
          <p><b>1. Filtrage</b> passe-bande 2–15 Hz (Butterworth d'ordre 4, appliqué aller-retour pour ne pas déphaser) : y(t) = (h ∗ x)(t), où h est la réponse impulsionnelle du filtre et ∗ le produit de convolution. On élimine les ondes très lentes (mouvements) et une partie du muscle.</p>
          <p><b>2. Redressement et enveloppe</b> : valeur absolue puis moyenne glissante sur τ = 0,5 s :</p>
          ${eq(["e(t) = 2 × (1 / τ) × ∫ [t − τ/2 ; t + τ/2]  |y(u)| du     (µV)"])}
          <p>Pour une sinusoïde d'amplitude A (µV), la moyenne de |y| vaut 2A/π, donc e = 4A/π ≈ 1,27 A, à comparer à l'amplitude crête-à-crête 2A. C'est la convention de notre simulateur ; chaque appareil a sa propre calibration.</p>
          <p><b>3. Compression</b> : sur chaque colonne c de 15 s, marges = percentiles de e :</p>
          ${eq(["marge basse(c) = percentile 5 % de e(t) sur la colonne c", "marge haute(c) = percentile 95 % de e(t) sur la colonne c"])}
          <p><b>4. Échelle semi-logarithmique</b> (axe y, sans unité) :</p>
          ${eq(["y(v) = v / 10                       si v ≤ 10 µV", "y(v) = 1 + log10(v / 10)       si v > 10 µV"])}
          <p>Linéaire en bas pour bien voir le fond (0–10 µV), logarithmique en haut pour garder les grandes bouffées et les crises dans l'écran.</p>`)}`,
    },
    {
      id: "crises", short: "Crises", title: "Les crises vues par Persyst", who: "Tous",
      html: () => `${stats([["1 / 5", "patients surveillés par EEG continu font des crises", "blue"], ["92 %", "de ces patients n'ont QUE des crises sans convulsion", "red"], ["24–48 h", "de surveillance pour trouver la 1re crise", "teal"]])}
        ${refs("Claassen et al., Neurology 2004 · 570 patients en EEG continu · ACNS 2015 : surveiller ≥ 24 h, ≥ 48 h chez le patient comateux.")}
        ${banner("Pas de convulsion ≠ pas de crise : seul l'EEG les voit", "red")}
        ${ess(`<p>Une crise sur les tendances, c'est une <b>rupture brutale</b> : une « flamme » sur le spectrogramme dont la fréquence <b>descend</b>, un <b>saut</b> des deux marges de l'aEEG, puis un <b>trou sombre</b> (cerveau épuisé). On clique, on vérifie l'EEG brut, on regarde le patient, on appelle.</p>`)}
        <h3>Sur les tendances</h3>${fig("criseTrends")}
        ${nums([["", "<b>Rupture brutale</b> de toutes les tendances."], ["", "<b>Flamme</b> : puissance large bande, fréquence décroissante."], ["", "<b>Dépression post-critique</b> : assombrissement."], ["", "<b>aEEG</b> : les deux marges montent ; prédominance d'un côté."]])}
        <div class="card soft"><b>Experts, tendances seules :</b> sensibilité 67 %, ≈ 1 faux positif / h ; crises brèves, focales ou de faible amplitude manquées (Haider 2016).</div>
        ${banner("Flamme brutale qui penche = crise jusqu'à preuve du contraire → clic → EEG brut", "red")}
        <h3>Crise ou artefact ? Le tracé brut tranche</h3>${fig("criseRaw")}
        ${nums([["red", "<b>Crise</b> : pointes régulières, rythmiques, d'un côté."], ["ink", "<b>Artefact</b> : hérissé, très rapide, partout, lié à un geste."], ["", "<b>Doute</b> : noter l'heure et appeler. Regarder aussi le patient : mâchonne-t-il ? le mobilise-t-on ?"]])}
        <h3>La barre rouge de détection</h3>${fig("detect")}
        ${nums([["teal", "<b>Vraie crise</b> : barre rouge + flamme."], ["red", "<b>Fausse alarme</b> : artefact (mâchonnement)."], ["", "<b>Crise ratée</b> : courte, d'un côté, pas de barre."]])}
        ${banner("Barre rouge → clic → EEG brut. Pas de barre ≠ pas de crise.", "orange")}
        <h3>Des crises qui se répètent = état de mal = urgence</h3>${fig("ese")}
        <div class="card soft"><b>Définition (ACNS 2021) :</b> état de mal électrographique = crise <b>≥ 10 min d'affilée</b> ou crises totalisant <b>≥ 20 % d'une période de 60 min</b>.</div>
        ${banner("Peigne de flammes → appeler TOUT DE SUITE", "red")}
        <h3>Parler le même langage : terminologie ACNS 2021</h3>${fig("acns")}
        <div class="three"><div class="card soft"><b class="red">Crise électrographique</b><br>Décharges > 2,5 Hz pendant ≥ 10 s, ou évolution nette pendant ≥ 10 s.</div>
          <div class="card soft"><b class="red">État de mal électrographique</b><br>Crise ≥ 10 min d'affilée, ou ≥ 20 % d'une période de 60 min.</div>
          <div class="card soft"><b class="teal">Continuum ictal-interictal</b><br>Décharges périodiques 1–2,5 Hz ; ou 0,5–1 Hz avec « + » ou fluctuation ; LRDA > 1 Hz avec « + » ou fluctuation.</div></div>
        ${banner("Continuum = « crise possible » : discuter en équipe", "orange")}
        ${deep("pourquoi la crise fait une « flamme » qui penche", `<p>Une crise focale typique commence souvent par une activité rapide de bas voltage (≈ 15–20 Hz), puis s'organise en décharges rythmiques dont la <b>fréquence ralentit</b> (≈ 7 → 2,5 Hz) pendant que l'<b>amplitude augmente</b>. Une décharge rythmique de fréquence fondamentale f0(t) non sinusoïdale donne de l'énergie à f0, 2·f0, 3·f0… : sur le spectrogramme on voit donc un faisceau de raies (harmoniques) qui <b>descendent ensemble</b> au cours du temps, d'où la flamme inclinée. Après la crise, l'épuisement neuronal réduit la puissance de toutes les bandes : la zone devient sombre (dépression post-critique).</p>
          <p>Un artefact de mâchonnement, lui, a une cadence fixe (≈ 1–2 Hz) et un contenu très haute fréquence (EMG 20–60 Hz) : un bloc sans pente, sans dépression après, symétrique.</p>`)}`,
    },
    {
      id: "icr", short: "Ischémie (ICR)", title: "L'ischémie cérébrale retardée (ICR) vue par Persyst", who: "Tous",
      html: () => `<div class="banner red">CAS SIMULÉS — pas de vrais patients</div>
        ${ess(`<p>Quand le débit sanguin cérébral baisse, le cortex <b>perd d'abord ses rythmes rapides</b> (alpha) — c'est encore réversible — puis <b>ralentit</b> (le delta augmente). L'EEG voit ce changement <b>1 à 3 jours avant</b> le déficit clinique. Il faut un changement <b>d'un seul côté</b>, qui <b>dure des heures</b>, <b>vérifié</b> sur le brut.</p>`)}
        <h3>Pourquoi l'EEG voit l'ICR avant nous</h3>${fig("icrSpectrum")}
        ${nums([["blue", "<b>Le débit baisse</b> → l'alpha disparaît en premier (encore réversible)."], ["red", "<b>Puis le delta augmente</b> → le cerveau ralentit."], ["", "<b>1 à 3 jours</b> avant le déficit clinique."]])}
        ${banner("Alpha ↓ + delta ↑ = cerveau qui manque de sang")}
        <h3>3 choses à regarder</h3>
        <div class="three"><div class="card soft center"><h4 class="blue">ADR</h4>rapport alpha / delta<br><b>Il BAISSE</b></div><div class="card soft center"><h4 class="teal">RAV</h4>variabilité de l'alpha<br><b>Elle devient PLATE</b></div><div class="card soft center"><h4 class="red">VsBaseline</h4>carte de couleurs<br><b>BLEU = ce qui baisse, ROUGE = ce qui monte</b></div></div>
        <p class="small"><b>Dans Persyst :</b> Standard › Alpha-Delta Ratios (Quadrant) · Standard › Relative Alpha Variability (Quadrant) · Versus Baseline › Comprehensive Plus.</p>
        ${banner("Toujours comparer GAUCHE et DROITE", "orange")}
        <h3>Cas A · Pas d'ICR : tout va bien</h3>${fig("icrA")}
        <p>Gauche = droite : les deux courbes se superposent. Ça bouge (soins, éveil, jour/nuit) = cerveau vivant. <b>Courbes collées et qui bougent = rassurant.</b></p>
        <h3>Cas B · ICR gauche : la courbe gauche décroche</h3>${fig("icrB")}
        ${nums([["blue", "<b>Bleu (gauche)</b> décroche du <b>rouge (droit)</b>."], ["", "<b>Pendant des heures</b>, pas quelques minutes."], ["", "La RAV gauche devient <b>plate</b> ; sur Versus Baseline : bleu sur α, rouge sur δ, d'un seul côté."]])}
        ${banner("Un seul côté + plusieurs heures = ALERTE", "red")}
        <h3>Piège 1 · La baseline automatique</h3>${fig("icrTrap1")}
        ${banner("Faire une baseline : J1–J3 · plusieurs heures · patient stable", "orange")}
        <h3>Piège 2 · Ce qui n'est PAS une ICR</h3>${fig("icrTrap2")}
        ${nums([["", "<b>Soins</b> : trait court, partout."], ["", "<b>Sédation</b> : partout pareil, quelques heures."], ["", "<b>Électrode</b> : un seul quadrant, brutal, toutes fréquences."]])}
        ${banner("Partout = soins ou médicaments · Un seul quadrant brutal = électrode")}
        <h3>Cas D · De nouvelles pointes = penser ICR</h3>${fig("icrD")}
        ${banner("Nouvelles pointes après J3 = penser ICR, pas qu'épilepsie", "red")}
        <h3>Ce que disent les vrais patients</h3>
        ${stats([["96 %", "des patients avec ICR ont eu une alarme EEG", "teal"], ["≈ 2 j", "d'avance en médiane (1,9 j)", "blue"], ["1 / 5", "patients SANS ICR ont aussi une alarme", "red"]])}
        ${refs("Rosenthal et al., Ann Neurol 2018 · 103 HSA graves, EEG continu, étude prospective. ADR ↓ > 10 % : Se 100 %, Sp 76 % (n = 34 ; Claassen 2004).")}
        ${banner("L'EEG oriente · le Doppler, l'imagerie de perfusion et la clinique confirment")}
        <div class="three"><div class="card dark center"><span class="nb big">1</span><h4>UN SEUL CÔTÉ</h4>gauche ≠ droite</div><div class="card dark center"><span class="nb big">2</span><h4>PLUSIEURS HEURES</h4>pas quelques minutes</div><div class="card dark center"><span class="nb big">3</span><h4>VÉRIFIER</h4>EEG brut · électrodes · soins</div></div>
        ${banner("Si 1 + 2 + 3 → APPELER LE MÉDECIN · et penser à faire une baseline manuelle à J1–J3", "orange")}
        ${deep("seuils de débit, ADR, RAV", `
          <p><b>Physiologie</b> (Foreman & Claassen 2012). Débit sanguin cérébral DSC en mL·(100 g)⁻¹·min⁻¹ :</p>
          ${defs([["DSC 25–35", "perte de l'activité rapide (α, β) : dysfonction synaptique, réversible"], ["DSC 17–25", "ralentissement (θ, δ)"], ["DSC < 10–12", "silence électrique ; en dessous, mort neuronale si durable"]])}
          <p><b>Paramètres.</b> Avec P(fa, fb) la puissance de bande (µV², cf. module « Du signal au spectre ») :</p>
          ${eq(["ADR(t) = P(8, 13) / P(1, 4)", "RAV(t) = P(6, 14) / P(1, 20)"])}
          ${defs([["ADR", "alpha-delta ratio, sans unité : baisse si l'alpha baisse et/ou si le delta augmente"], ["RAV", "puissance alpha relative (sans unité) ; c'est surtout sa variabilité au cours du temps qui compte : une RAV qui oscille traduit un cortex réactif, une RAV plate un cortex qui ne réagit plus"]])}
          <p><b>Critère d'alarme</b> classique : baisse relative de l'ADR par rapport à la baseline du patient,</p>
          ${eq(["ΔADR(t) = [ADR(t) − ADR(baseline)] / ADR(baseline)", "alarme si ΔADR < −10 % pendant plusieurs heures"])}
          <p>Comme ADR est un rapport, il est insensible à un gain global (même facteur sur α et δ) mais très sensible à l'état de vigilance et à la sédation : d'où l'intérêt de comparer G et D au même instant (les facteurs globaux s'annulent) et d'avoir une baseline représentative.</p>`)}`,
    },
    {
      id: "sedation", short: "Sédation, burst-suppression", title: "Sédation profonde et burst-suppression", who: "Médecins",
      html: () => `${ess(`<p>Sous anesthésie profonde, l'EEG devient <b>discontinu</b> : des <b>bouffées</b> séparées par des périodes <b>plates</b> (< 10 µV). Le <b>ratio de suppression</b> = le pourcentage de temps plat. Il chiffre la profondeur du coma.</p>`)}
        ${fig("bs")}
        <div class="two"><div class="card soft"><h4 class="teal">Définitions ACNS</h4><b>Suppression</b> : < 10 µV<br><b>Discontinu</b> : 10–49 % du temps supprimé<br><b>Burst-suppression</b> : 50–99 % du temps supprimé<br><b>Ratio de suppression</b> : % de temps sous le seuil</div>
          <div class="card soft"><h4 class="teal">Usages</h4>Titrer un coma induit (état de mal réfractaire, HTIC réfractaire) ; repérer une sédation excessive.<h4 class="teal">Limites</h4>Indices de sédation peu validés chez le patient cérébrolésé ; le seuil d'amplitude change le chiffre.</div></div>
        ${banner("Le ratio de suppression chiffre la profondeur du coma", "blue")}
        ${deep("calcul du ratio de suppression", `<p>Dans notre simulateur (l'algorithme exact de Persyst n'est pas public), le signal est découpé en sous-fenêtres de durée δ = 0,5 s. Une sous-fenêtre j est « supprimée » si son amplitude crête-à-crête est sous le seuil A0 = 10 µV :</p>
          ${eq(["s(j) = 1  si  max x − min x < A0  sur la sous-fenêtre j ;  s(j) = 0 sinon", "SR = 100 × (1 / M) × Σ [j = 1 … M]  s(j)     (%)"])}
          ${defs([["x", "signal EEG (µV)"], ["A0", "seuil d'amplitude (µV), ici 10 µV"], ["M", "nombre de sous-fenêtres dans la fenêtre d'analyse (ici 60 s / 0,5 s = 120)"], ["SR", "ratio de suppression (%)"]])}
          <p>Sensibilité au seuil : avec A0 = 5 µV au lieu de 10 µV, une suppression « bruitée » à 6–8 µV crête-à-crête n'est plus comptée et SR chute. Toujours connaître le seuil de l'appareil avant de comparer des chiffres.</p>`)}`,
    },
    {
      id: "acr", short: "Après arrêt cardiaque", title: "Après arrêt cardiaque : les aspects hautement malins", who: "Médecins",
      html: () => `${ess(`<p>Après un arrêt cardiaque, un EEG <b>continu et réactif</b> est rassurant. À l'inverse, certains aspects (fond <b>supprimé</b>, <b>burst-suppression</b>) sont très péjoratifs, mais ne doivent <b>jamais</b> être utilisés seuls.</p>`)}
        ${fig("acr")}
        <div class="three"><div class="card soft"><h4 class="red">Hautement malins (> 24 h)</h4>Fond supprimé (< 10 µV), avec ou sans décharges périodiques ; burst-suppression.</div>
          <div class="card soft"><h4 class="teal">Performance</h4>Spécificité 100 %, sensibilité 50 % pour un mauvais pronostic (n = 103).</div>
          <div class="card soft"><h4 class="teal">Conditions</h4>Jamais seul : ≥ 2 prédicteurs à ≥ 72 h. Sans sédation ni hypothermie confondantes.</div></div>
        ${banner("Un EEG continu et réactif est rassurant", "teal")}
        ${refs("Westhall et al., Neurology 2016 ; Nolan et al. (ERC-ESICM), Resuscitation 2021.")}`,
    },
    {
      id: "artefacts", short: "Artefacts", title: "Artefacts : la règle de la distribution", who: "Tous",
      html: () => `${ess(`<p>Avant de conclure à un événement cérébral, regardez <b>où</b> et <b>comment</b> le changement apparaît. <b>Partout en même temps</b> = cause systémique ou technique. <b>Un seul côté, brutal</b> = électrode. <b>Un seul côté, progressif</b> = cause cérébrale probable.</p>`)}
        ${fig("artefacts")}
        <div class="three"><div class="card soft"><h4 class="blue">Diffus et symétrique</h4>Muscle : hautes fréquences · Soins : delta massif, bref · Bolus : β ~13 Hz + delta, durable → <b>cause systémique ou technique</b></div>
          <div class="card soft"><h4 class="acc">Focal et abrupt</h4>Électrode : un côté, toutes fréquences, début et fin nets → <b>vérifier l'impédance</b></div>
          <div class="card soft"><h4 class="red">Focal et progressif</h4>→ <b>cause cérébrale probable</b> (crise, ischémie)</div></div>
        <h3>Sur le tracé brut</h3>${fig("artRaw")}
        ${banner("Diffus = systémique ou technique · Focal et progressif = cérébral")}
        ${deep("pourquoi une électrode donne une « opposition de phase »", `<p>En montage bipolaire, chaque voie est une <b>différence de potentiel</b> entre deux électrodes : F3-C3(t) = V(F3, t) − V(C3, t) et C3-P3(t) = V(C3, t) − V(P3, t). Si seule l'électrode C3 « saute » d'une quantité a(t) (µV) (mauvais contact, gel sec), alors F3-C3 reçoit −a(t) et C3-P3 reçoit +a(t) : la déflexion apparaît <b>avec des signes opposés</b> sur les deux voies qui partagent C3, et nulle part ailleurs. Un générateur cérébral, lui, produit un champ qui décroît progressivement sur plusieurs électrodes voisines.</p>`)}`,
    },
    {
      id: "preuves", short: "Preuves et références", title: "Ce que dit la preuve", who: "Médecins",
      html: () => `<table class="tbl"><tr><th>Étude</th><th>Question</th><th>Résultat</th></tr>
          <tr><td><b>Rossetti 2020 (CERTA)</b><br>n = 364, ECR</td><td>EEG continu vs EEG standard répétés</td><td>Crises détectées 15,7 % vs 4,4 % ; changements d'antiépileptiques 21,1 % vs 11,5 % ; mortalité à 6 mois 48,9 % vs 48,4 % (NS)</td></tr>
          <tr><td><b>Haider 2016</b><br>9 experts</td><td>qEEG seul pour trouver les crises</td><td>Sensibilité 67 % ; ≈ 1 faux positif / h ; relecture 3 fois plus rapide</td></tr>
          <tr><td><b>Amorim 2017</b><br>33 IDE, 4 neurophysiologistes</td><td>Spectrogramme lu par des IDE après ~1 h de formation</td><td>IDE : Se 74 %, Sp 38 % ; neurophysiologistes : Se 66 %, Sp 69 %</td></tr>
          <tr><td><b>Scheuer 2021</b><br>2 805 h d'EEG</td><td>Détecteur automatique Persyst 14</td><td>Sensibilité 78 % ; ≈ 1 faux positif / jour ; non inférieur aux lecteurs</td></tr></table>
        ${banner("Plus de crises vues, relecture plus rapide ; bénéfice clinique pas encore démontré")}
        <h3>Références</h3><ol class="reflist">
          <li>Herman ST et al. Consensus statement on continuous EEG in critically ill adults and children, part I: indications. J Clin Neurophysiol 2015;32:87–95.</li>
          <li>Hirsch LJ et al. ACNS standardized critical care EEG terminology: 2021 version. J Clin Neurophysiol 2021;38:1–29.</li>
          <li>Claassen J et al. Detection of electrographic seizures with continuous EEG monitoring in critically ill patients. Neurology 2004;62:1743–1748.</li>
          <li>Haider HA et al. Sensitivity of quantitative EEG for seizure identification in the intensive care unit. Neurology 2016;87:935–944.</li>
          <li>Amorim E et al. Performance of spectrogram-based seizure identification of adult EEGs by critical care nurses and neurophysiologists. J Clin Neurophysiol 2017;34:359–364.</li>
          <li>Scheuer ML et al. Seizure detection: interreader agreement and detection algorithm assessments using a large dataset. J Clin Neurophysiol 2021;38:439–447.</li>
          <li>Rossetti AO et al. Continuous vs routine EEG in critically ill adults with altered consciousness and no recent seizure (CERTA). JAMA Neurol 2020;77:1225–1232.</li>
          <li>Foreman B, Claassen J. Quantitative EEG for the detection of brain ischemia. Crit Care 2012;16:216.</li>
          <li>Claassen J et al. Quantitative continuous EEG for detecting delayed cerebral ischemia in poor-grade SAH. Clin Neurophysiol 2004;115:2699–2710.</li>
          <li>Rosenthal ES et al. Continuous EEG predicts delayed cerebral ischemia after SAH: a prospective study of diagnostic accuracy. Ann Neurol 2018;83:958–969.</li>
          <li>Westhall E et al. Standardized EEG interpretation accurately predicts prognosis after cardiac arrest. Neurology 2016;86:1482–1490.</li>
          <li>Nolan JP et al. ERC–ESICM guidelines 2021: post-resuscitation care. Resuscitation 2021;161:220–269.</li></ol>`,
    },
    {
      id: "pratique", short: "En pratique", title: "En pratique dans le service", who: "Tous",
      html: () => `<div class="flow">${[["IDE", "Surveille les tendances à chaque tour, annote soins et traitements, vérifie les électrodes", "teal"], ["Interne / réanimateur", "Clique sur l'alerte, lit l'EEG brut, examine le patient, décide", "blue"], ["Neurophysiologiste", "Relecture complète ≥ 2 fois par jour, compte rendu, avis", "red"]]
          .map(([t, s, c], i) => `<div class="flow-step"><span class="nb big ${c}">${i + 1}</span><b>${t}</b><span>${s}</span></div>`).join('<span class="flow-arrow">›</span>')}</div>
        <div class="three"><div class="card dark center">Choisir la tendance selon la question</div><div class="card dark center">Comparer gauche et droite</div><div class="card dark center">Toujours revenir à l'EEG brut et au patient</div></div>
        ${banner("Le qEEG trie ; l'EEG brut et l'examen du patient tranchent", "orange")}
        <p>Pour mettre en pratique : <a href="#persyst">Régler Persyst</a> · <a href="#exercices">Exercices</a>.</p>`,
    },
  ];

  function render(container, modId) {
    const cur = MODULES.find((m) => m.id === modId) || MODULES[0], k = MODULES.indexOf(cur);
    container.innerHTML = `<div class="layout">
      <nav class="side">${MODULES.map((m, i) => `<a href="#formation/${m.id}" class="${m === cur ? "active" : ""}"><span class="sn">${i + 1}</span>${m.short}</a>`).join("")}</nav>
      <article class="content"><div class="kicker">Formation · module ${k + 1}/${MODULES.length} · ${cur.who}</div><h2>${cur.title}</h2>${cur.html()}
        <div class="pager">${k > 0 ? `<a class="btn" href="#formation/${MODULES[k - 1].id}">‹ ${MODULES[k - 1].short}</a>` : "<span></span>"}${k < MODULES.length - 1 ? `<a class="btn primary" href="#formation/${MODULES[k + 1].id}">${MODULES[k + 1].short} ›</a>` : `<a class="btn primary" href="#exercices">S'entraîner ›</a>`}</div>
        <p class="disclaimer">Toutes les figures sont calculées dans votre navigateur à partir de signaux SYNTHÉTIQUES à visée pédagogique (pas de données de patients). Contenu issu du cours « EEG quantifié en neuro-réanimation » et du guide « Persyst sous ProFusion EEG » du service.</p></article></div>`;
    lazyMount(container.querySelector(".content"), FIGS);
  }

  G.FORMATION = { render, MODULES };
})(window);
