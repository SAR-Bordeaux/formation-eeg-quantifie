/* =====================================================================
   views.js — figures « métier » réutilisées par la formation et les exercices
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP, P = G.PLOT, S = G.SYNTH, T = G.TRENDS, C = P.C;
  const unitFor = (dur) => (dur <= 1500 ? ["min", 2] : dur <= 2700 ? ["min", 5] : dur <= 5400 ? ["min", 10] : ["h", 1]);

  /* ------------------------------------------------------------------
     Spectrogrammes G/D (+ aEEG G/D superposés, + rangée « détection »)
     sig : signaux par voie ; o.sides, o.aeeg, o.detect {t, p}, o.onClick
     ------------------------------------------------------------------ */
  function spectroFig(container, sig, o = {}) {
    const sides = o.sides || ["G", "D"], chans = S.CHANNELS.filter(([c]) => sig[c]);
    const imgs = {}, ae = {};
    for (const s of sides) imgs[s] = P.spectroImage(D.hemiSpectrogram(sig, s, chans), { smooth: o.smooth || 3 });
    const dur = o.dur || (sig[chans[0][0]].length / D.FS);
    if (o.aeeg !== false) for (const s of sides) ae[s] = D.aeeg(sig[s === "G" ? "F3-C3" : "F4-C4"]);
    const fig = P.figure(container, {
      caption: o.caption,
      height: (W) => {
        const sm = W < 560, hs = sm ? 64 : 88, ha = sm ? 78 : 100;
        return 30 + (o.detect ? (sm ? 44 : 54) + 8 : 0) + sides.length * (hs + 6) + (o.aeeg !== false ? ha + 10 : 0) + 40;
      },
      onClick: o.onClick,
      draw(ctx, W, H, api) {
        const sm = api.small, ml = sm ? 40 : 54, mr = o.colorbar ? (sm ? 46 : 64) : 10, w = W - ml - mr;
        const hs = sm ? 64 : 88, ha = sm ? 78 : 100;
        let y = 30; fig.P = { rows: [] };
        const t0 = o.t0 || 0, t1 = o.t1 || dur;
        if (o.detect) {
          const hd = sm ? 44 : 54, p = api.panel(ml, y, w, hd, [t0, t1], [0, 1.05]);
          api.clip(p, () => {
            for (let i = 0; i < o.detect.t.length; i++) if (o.detect.p[i] > (o.detect.thr || 0.6)) {
              const xa = p.X(o.detect.t[i] - 1), xb = p.X(o.detect.t[i] + 1);
              ctx.fillStyle = C.red; ctx.fillRect(xa, p.y, Math.max(1, xb - xa), p.h);
            }
          });
          api.line(p, o.detect.t, o.detect.p, "#000", 1.1);
          api.frame(p); api.yticks(p, [0, 1], ["0", "1"], { title: sm ? "Dét." : "Détection", titleOffset: sm ? 22 : 30 });
          fig.P.detect = p; api.clickable(p, "detect"); y += hd + 8;
        }
        for (const s of sides) {
          const p = api.panel(ml, y, w, hs, [t0, t1]);
          P.drawSpectro(api, p, imgs[s], t0, t1, { label: (o.labels && o.labels[s]) || (s === "G" ? "Spectrogramme G" : "Spectrogramme D") });
          fig.P[s] = p; fig.P.rows.push(p); api.clickable(p, "spectro" + s); y += hs + 6;
        }
        if (o.colorbar) {
          const top = fig.P[sides[0]].y, bot = fig.P[sides[sides.length - 1]].y + hs;
          api.colorbar(W - mr + 8, top, 12, bot - top, P.TURBO, "fort", "", "faible");
        }
        if (o.aeeg !== false) {
          y += 4;
          const p = api.panel(ml, y, w, ha, [t0, t1], [0, 2.3]);
          if (sides.length > 1) {
            P.drawAeeg(api, p, ae.D, C.red, { alpha: 0.5 });
            P.drawAeeg(api, p, ae.G, C.blue, { alpha: 0.75, ylab: false });
            api.tag(p, sm ? "aEEG G / D" : "aEEG G (bleu) / D (rouge)", C.ink, { right: true });
          } else P.drawAeeg(api, p, ae[sides[0]], C.blue, { label: "aEEG " + sides[0] });
          api.frame(p); fig.P.aeeg = p; fig.P.rows.push(p); api.clickable(p, "aeeg"); y += ha;
        }
        const last = fig.P.rows[fig.P.rows.length - 1];
        const [u, st] = o.unit || unitFor(t1 - t0);
        P.timeAxis(api, last, u, st, { title: u === "min" ? "Temps (min)" : "Temps" });
        if (o.draw) o.draw(ctx, W, H, api, fig.P);
      },
    });
    fig.dur = dur;
    return fig;
  }

  /* repères d'évènements (au-dessus du premier panneau) */
  function eventsOverlay(fig, events) {
    return (ctx, W, H, api) => {
      const P0 = fig.P.detect || fig.P.rows[0];
      for (const ev of events) {
        for (const p of [fig.P.detect, ...fig.P.rows].filter(Boolean)) {
          if (ev.span) api.span(p, ev.t0, ev.t1, ev.color || C.acc, ev.alpha || 0.18);
          if (ev.line != null) api.vline(p, ev.line, ev.color || C.ink, { lw: 2, dash: [5, 3] });
        }
        if (ev.label) api.text(Math.min(P0.x + P0.w - 30, Math.max(P0.x + 30, P0.X(ev.at != null ? ev.at : (ev.t0 + ev.t1) / 2))), P0.y - 12, ev.label, { color: ev.color || C.ink, bold: true });
        if (ev.badge) api.badge(P0.X(ev.at), P0.y - 13, ev.badge, ev.badgeColor);
      }
    };
  }

  /* ------------------------------------------------------------------ EEG brut */
  function rawFig(container, sig, t0, dur, o = {}) {
    const chans = o.chans || S.CHANNELS.map(([c]) => c).filter((c) => sig[c]);
    const fig = P.figure(container, {
      caption: o.caption,
      height: (W) => (o.height ? o.height(W) : (W < 560 ? 46 : 58) * chans.length + 54),
      draw(ctx, W, H, api) {
        const ml = api.small ? 50 : 60, p = api.panel(ml, o.title ? 30 : 14, W - ml - 10, H - (o.title ? 44 : 28), [0, dur]);
        if (o.title) api.text(ml, 14, o.title, { align: "left", bold: true, color: o.titleColor || C.ink, fs: api.fs + 1 });
        P.drawRaw(api, p, sig, chans, t0, dur, { spacing: o.spacing || 170, lw: o.lw });
        fig.P = { raw: p };
      },
    });
    return fig;
  }

  /* une voie, échelle en µV (burst-suppression, post-ACR) */
  function traceFig(container, x, o = {}) {
    const dur = o.dur || x.length / D.FS, t0 = o.t0 || 0;
    const fig = P.figure(container, {
      caption: o.caption,
      height: (W) => (o.rows || 1) * (W < 560 ? 110 : 130) + 40,
      draw(ctx, W, H, api) {
        const ml = api.small ? 42 : 52, rows = o.traces || [{ x, title: o.title, color: o.titleColor }];
        const hRow = (H - 40) / rows.length;
        fig.P = { rows: [] };
        rows.forEach((r, k) => {
          const p = api.panel(ml, k * hRow + 26, W - ml - 12, hRow - 32, [0, dur], [-(o.ylim || 90), o.ylim || 90]);
          if (o.band !== false) { ctx.fillStyle = "#cfe2f3"; ctx.fillRect(p.x, p.Y(5), p.w, p.Y(-5) - p.Y(5)); }
          const i0 = Math.floor(t0 * D.FS), n = Math.floor(dur * D.FS), xs = new Float64Array(n), ys = new Float64Array(n);
          for (let i = 0; i < n; i++) { xs[i] = i / D.FS; ys[i] = r.x[i0 + i]; }
          api.line(p, xs, ys, C.ink, 0.9);
          api.frame(p); api.yticks(p, [-50, 0, 50], ["−50", "0", "50"], { title: "µV", titleOffset: api.small ? 30 : 36 });
          if (r.title) api.text(p.x, p.y - 12, r.title, { align: "left", bold: true, color: r.color || C.ink });
          fig.P.rows.push(p);
        });
        const last = fig.P.rows[fig.P.rows.length - 1];
        const step = dur <= 12 ? 2 : 5, tk = [];
        for (let v = 0; v <= dur + 1e-6; v += step) tk.push(v);
        api.xticks(last, tk, tk.map((v) => String(v)), { title: "Temps (s)" });
      },
    });
    return fig;
  }

  /* ------------------------------------------------------------------ aEEG seul */
  function aeegFig(container, x, o = {}) {
    const ae = D.aeeg(x), dur = x.length / D.FS;
    const fig = P.figure(container, {
      caption: o.caption,
      height: (W) => (W < 560 ? 150 : 190),
      draw(ctx, W, H, api) {
        const ml = api.small ? 44 : 56, p = api.panel(ml, 14, W - ml - 12, H - 52, [0, dur], [0, 2.3]);
        P.drawAeeg(api, p, ae, o.color || C.blue, { label: o.label });
        api.frame(p);
        const [u, st] = unitFor(dur); P.timeAxis(api, p, u, st, { title: "Temps (min)" });
        fig.P = { aeeg: p };
      },
    });
    fig.ae = ae;
    return fig;
  }

  /* ------------------------------------------------------------------ ADR sur 14 jours */
  function adrFig(container, sc, o = {}) {
    const key = o.key || "ADR", t0 = o.t0 || sc.t[0], t1 = o.t1 || sc.t[sc.t.length - 1];
    const ymax = o.ymax || 0.5;
    const fig = P.figure(container, {
      caption: o.caption, tag: o.tag || "SIMULATION",
      height: (W) => (W < 560 ? 190 : 250) + (sc.spikes && o.spikes ? (W < 560 ? 100 : 120) : 0),
      onClick: o.onClick,
      draw(ctx, W, H, api) {
        const ml = api.small ? 44 : 58, w = W - ml - 12;
        let y = 30; fig.P = {};
        if (sc.spikes && o.spikes) {
          const hs = api.small ? 80 : 100, s = sc.meta.side, mx = Math.max(...sc.spikes[s]) * 1.1 + 1;
          const p = api.panel(ml, y, w, hs, [t0, t1], [0, mx]);
          api.bars(p, sc.spikes.t, sc.spikes[s], 0.5, s === "G" ? C.blue : C.red);
          api.frame(p); api.yticks(p, [0, Math.round(mx / 2), Math.round(mx * 0.95)], null, { title: `Pointes ${s} /30 min`, titleOffset: api.small ? 30 : 40 });
          fig.P.spikes = p; y += hs + 14;
        }
        const p = api.panel(ml, y, w, H - y - 40, [t0, t1], [0, ymax]);
        const ctxP = api.ctx; ctxP.save(); ctxP.strokeStyle = C.light; ctxP.lineWidth = 1;
        for (let d = Math.ceil(t0 / 24) * 24; d <= t1; d += 24) { const x = p.X(d); ctxP.beginPath(); ctxP.moveTo(x, p.y); ctxP.lineTo(x, p.y + p.h); ctxP.stroke(); }
        ctxP.restore();
        api.line(p, sc.t, sc[key].D, C.red, 1.5);
        api.line(p, sc.t, sc[key].G, C.blue, 1.5);
        api.frame(p);
        const yt = []; for (let v = 0; v <= ymax + 1e-9; v += ymax <= 0.5 ? 0.1 : 0.2) yt.push(+v.toFixed(2));
        api.yticks(p, yt, yt.map((v) => v.toFixed(1)), { title: o.ytitle || (key === "ADR" ? "ADR (antérieur)" : "RAV"), titleOffset: api.small ? 32 : 42 });
        const tk = [], lb = []; const stepD = (t1 - t0) / 24 > 8 && api.small ? 2 : 1;
        for (let d = Math.ceil(t0 / 24); d * 24 <= t1 + 1e-6; d += stepD) { tk.push(d * 24); lb.push("J" + d); }
        api.xticks(p, tk, lb);
        /* légende */
        const lx = p.x + p.w - (api.small ? 120 : 150), ly = p.y + p.h - 14;
        ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(lx - 6, ly - 10, api.small ? 124 : 152, 20);
        ctx.strokeStyle = C.blue; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 18, ly); ctx.stroke();
        api.text(lx + 22, ly, "Gauche", { align: "left" });
        ctx.strokeStyle = C.red; ctx.beginPath(); ctx.moveTo(lx + (api.small ? 70 : 82), ly); ctx.lineTo(lx + (api.small ? 88 : 100), ly); ctx.stroke();
        api.text(lx + (api.small ? 92 : 104), ly, "Droit", { align: "left" });
        fig.P.adr = p; api.clickable(p, "adr");
        if (fig.P.spikes) api.clickable(fig.P.spikes, "spikes");
      },
    });
    return fig;
  }
  /* RAV : deux panneaux G / D */
  function ravFig(container, sc, t0, t1, o = {}) {
    const fig = P.figure(container, {
      caption: o.caption, tag: "SIMULATION",
      height: (W) => (W < 560 ? 200 : 240),
      draw(ctx, W, H, api) {
        const ml = api.small ? 44 : 56, w = W - ml - 12, h = (H - 70) / 2;
        fig.P = {};
        ["G", "D"].forEach((s, k) => {
          const p = api.panel(ml, 14 + k * (h + 16), w, h, [t0, t1], [0, 0.4]);
          api.line(p, sc.t, sc.RAV[s], s === "G" ? C.blue : C.red, 1.1);
          api.frame(p); api.yticks(p, [0.1, 0.2, 0.3], ["0,1", "0,2", "0,3"], { title: "RAV", titleOffset: api.small ? 30 : 38 });
          api.tag(p, s === "G" ? "Gauche" : "Droit", s === "G" ? C.blue : C.red);
          fig.P[s] = p;
        });
        const tk = [], lb = [];
        for (let d = Math.ceil(t0 / 24); d * 24 <= t1 + 1e-6; d++) { tk.push(d * 24); lb.push("J" + d); }
        api.xticks(fig.P.D, tk, lb);
        if (o.draw) o.draw(ctx, W, H, api, fig.P);
      },
    });
    return fig;
  }

  /* ------------------------------------------------------------------ cartes Versus Baseline */
  function zmapFig(container, zs, t0, t1, o = {}) {
    const imgs = zs.Z.map((Zq) => P.zImage(Zq, zs.nT, zs.nF));
    const quads = o.quads || [0, 1, 2, 3];
    const fig = P.figure(container, {
      caption: o.caption, tag: "SIMULATION",
      height: (W) => quads.length * (W < 560 ? 62 : 80) + 50,
      draw(ctx, W, H, api) {
        const ml = api.small ? 54 : 66, mr = api.small ? 54 : 70, w = W - ml - mr, h = (H - 50) / quads.length - 6;
        fig.P = { rows: [] };
        quads.forEach((qi, k) => {
          const p = api.panel(ml, 12 + k * (h + 6), w, h, [t0, t1], [0, 20]);
          const s0 = (t0 - zs.t[0]) / zs.dt, s1 = (t1 - zs.t[0]) / zs.dt;
          api.image(p, imgs[qi], s0, s1);
          ctx.strokeStyle = C.grey; ctx.lineWidth = 0.8; ctx.strokeRect(p.x, p.y, p.w, p.h);
          api.font(api.fs - 1); ctx.fillStyle = C.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.fillText(zs.quads[qi], p.x - (api.small ? 16 : 18), p.y + p.h / 2);
          for (const [v, l] of [[2.5, "δ"], [10, "α"], [17, "β"]]) { api.font(api.fs - 1, "bold"); ctx.textAlign = "right"; ctx.fillText(l, p.x - 3, p.Y(v)); }
          fig.P.rows.push(p);
        });
        const top = fig.P.rows[0].y, bot = fig.P.rows[fig.P.rows.length - 1].y + h;
        api.colorbar(W - mr + 8, top, 12, bot - top, P.ZLUT, "hausse", "=", "baisse");
        const last = fig.P.rows[fig.P.rows.length - 1], tk = [], lb = [];
        const span = t1 - t0, step = span > 80 ? 24 : span > 30 ? 12 : 6;
        for (let v = Math.ceil(t0 / step) * step; v <= t1 + 1e-6; v += step) { tk.push(v); lb.push(T.dayLabel(v)); }
        api.xticks(last, tk, lb);
        if (o.draw) o.draw(ctx, W, H, api, fig.P);
      },
    });
    return fig;
  }

  /* ------------------------------------------------------------------ spectre moyen (FFT) */
  function spectrumFig(container, curves, o = {}) {
    const fig = P.figure(container, {
      caption: o.caption, tag: o.tag,
      height: (W) => (W < 560 ? 210 : 260),
      draw(ctx, W, H, api) {
        const ml = api.small ? 46 : 60, p = api.panel(ml, 22, W - ml - 12, H - 66, [0.5, o.fmax || 30], [-1, 2.6]);
        const bands = [[0.5, 4, "δ", "#f4cccc"], [4, 8, "θ", "#fce5cd"], [8, 13, "α", "#cfe2f3"], [13, o.fmax || 30, "β", "#d9ead3"]];
        for (const [a, b, n, c] of bands) {
          ctx.fillStyle = c; ctx.fillRect(p.X(a), p.y, p.X(b) - p.X(a), p.h);
          api.text((p.X(a) + p.X(b)) / 2, p.y - 10, n, { bold: true, fs: api.fs + 3 });
        }
        for (const cv of curves) {
          const ys = Array.from(cv.S, (v) => Math.log10(Math.max(v, 1e-3)));
          api.line(p, cv.f, ys, cv.color || C.ink, cv.lw || 2.2, { dash: cv.dash });
        }
        api.frame(p);
        api.yticks(p, [-1, 0, 1, 2], ["0,1", "1", "10", "100"], { title: "S(f) (µV²/Hz)", titleOffset: api.small ? 32 : 42 });
        const tk = (o.fmax || 30) > 20 ? [1, 5, 10, 15, 20, 25, 30] : [1, 5, 10, 15, 20];
        api.xticks(p, tk, tk.map(String), { title: "Fréquence f (Hz)" });
        if (curves.some((c) => c.name)) {
          let ly = p.y + 12;
          for (const cv of curves) if (cv.name) {
            ctx.strokeStyle = cv.color || C.ink; ctx.lineWidth = 2; if (cv.dash) ctx.setLineDash(cv.dash);
            ctx.beginPath(); ctx.moveTo(p.x + p.w - 150, ly); ctx.lineTo(p.x + p.w - 128, ly); ctx.stroke(); ctx.setLineDash([]);
            api.text(p.x + p.w - 124, ly, cv.name, { align: "left" }); ly += 18;
          }
        }
      },
    });
    return fig;
  }

  G.VIEWS = { spectroFig, eventsOverlay, rawFig, traceFig, aeegFig, adrFig, ravFig, zmapFig, spectrumFig, unitFor };
})(window);
