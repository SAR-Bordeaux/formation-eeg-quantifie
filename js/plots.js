/* =====================================================================
   plots.js — petite bibliothèque de tracés sur <canvas>
   (spectrogramme, aEEG, EEG brut, courbes, cartes de z-scores),
   redessinés à la largeur réelle du conteneur (mobile compris).
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP;
  const C = {
    ink: "#1b2a41", grey: "#8d99ae", light: "#e6e9ef", blue: "#1f4e9c", red: "#c0392b", orange: "#e69f00",
    green: "#0e9f8e", purple: "#6a3d9a", acc: "#ff6b35", white: "#ffffff",
  };

  /* ---------- palettes ---------- */
  function turbo(x) {
    x = Math.min(1, Math.max(0, x));
    const r = 0.13572138 + x * (4.6153926 + x * (-42.66032258 + x * (132.13108234 + x * (-152.94239396 + x * 59.28637943))));
    const g = 0.09140261 + x * (2.19418839 + x * (4.84296658 + x * (-14.18503333 + x * (4.27729857 + x * 2.82956604))));
    const b = 0.1066733 + x * (12.64194608 + x * (-60.58204836 + x * (110.36276771 + x * (-89.90310912 + x * 27.34824973))));
    return [r, g, b].map((v) => Math.round(255 * Math.min(1, Math.max(0, v))));
  }
  const TURBO = Array.from({ length: 256 }, (_, i) => turbo(i / 255));
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function lutFromStops(stops) {
    const out = [];
    for (let i = 0; i < 256; i++) {
      const x = i / 255; let j = 0;
      while (j < stops.length - 2 && x > stops[j + 1][0]) j++;
      const [x0, c0] = stops[j], [x1, c1] = stops[j + 1], u = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
      const a = hex(c0), b = hex(c1);
      out.push(a.map((v, k) => Math.round(v + (b[k] - v) * u)));
    }
    return out;
  }
  /* z de −6 à +6 : bleu = baisse, blanc = inchangé, rouge puis violet = hausse */
  const ZLUT = lutFromStops([[0, "#08306b"], [0.25, "#3f7cc0"], [0.42, "#c8dcf0"], [0.5, "#ffffff"], [0.58, "#f7c6bd"], [0.72, "#e0505a"], [0.86, "#b0127c"], [1, "#4f0a5a"]]);
  const lutCss = (lut, x) => { const c = lut[Math.round(255 * Math.min(1, Math.max(0, x)))]; return `rgb(${c[0]},${c[1]},${c[2]})`; };

  /* ---------- gestion des figures (DPR, redimensionnement, clics) ---------- */
  const registry = new Set();
  let rzTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => registry.forEach((f) => { if (!document.body.contains(f.canvas)) registry.delete(f); else f.redraw(); }), 120);
  });

  /* spec : { height(W) → px CSS, draw(ctx, W, H, api), onClick(info) } */
  function figure(container, spec) {
    const wrap = document.createElement("div");
    wrap.className = "fig";
    const canvas = document.createElement("canvas");
    wrap.appendChild(canvas);
    if (spec.caption) { const c = document.createElement("div"); c.className = "fig-cap"; c.innerHTML = spec.caption; wrap.appendChild(c); }
    container.appendChild(wrap);
    const fig = { canvas, wrap, spec, hits: [], overlay: null };
    fig.redraw = function () {
      const W = Math.max(280, Math.floor(wrap.clientWidth || container.clientWidth || 700));
      const H = Math.round(typeof spec.height === "function" ? spec.height(W) : spec.height || 300);
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px"; canvas.style.height = H + "px";
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
      fig.hits = [];
      const api = makeApi(ctx, W, H, fig);
      spec.draw(ctx, W, H, api);
      if (fig.overlay) fig.overlay(ctx, W, H, api);
      if (spec.tag !== false) {
        ctx.font = `bold ${W < 500 ? 8 : 9}px system-ui, sans-serif`; ctx.fillStyle = C.grey; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
        ctx.fillText(spec.tag || "SIGNAL SYNTHÉTIQUE", W - 3, H - 1);
      }
    };
    fig.setOverlay = (fn) => { fig.overlay = fn; fig.redraw(); };
    canvas.addEventListener("click", (ev) => {
      if (!spec.onClick) return;
      const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      /* panneau sous le clic, sinon le plus proche verticalement (clic dans un interstice) */
      let best = null, bd = Infinity;
      for (const h of fig.hits) {
        const d = y < h.p.y ? h.p.y - y : y > h.p.y + h.p.h ? y - h.p.y - h.p.h : 0;
        if (d < bd) { bd = d; best = h; }
      }
      if (!best || bd > 40 || x < best.p.x - 10 || x > best.p.x + best.p.w + 10) return;
      const xc = Math.min(best.p.x + best.p.w, Math.max(best.p.x, x));
      spec.onClick({ value: best.p.xinv(xc), panel: best.id, x, y });
    });
    if (spec.onClick) canvas.style.cursor = "crosshair";
    registry.add(fig);
    /* premier rendu différé : le conteneur est mis en page et l'objet retourné est initialisé */
    requestAnimationFrame(() => fig.redraw());
    return fig;
  }

  function makeApi(ctx, W, H, fig) {
    const small = W < 560;
    const fs = small ? 10 : 12;
    const api = {
      small, fs, W, H,
      font(sz = fs, weight = "") { ctx.font = `${weight} ${sz}px system-ui, -apple-system, Segoe UI, sans-serif`; },
      /* panneau : rectangle + transformations x (données → px) et y */
      panel(x, y, w, h, xr, yr) {
        const p = { x, y, w, h, x0: xr[0], x1: xr[1], y0: yr ? yr[0] : 0, y1: yr ? yr[1] : 1 };
        p.X = (v) => x + ((v - p.x0) / (p.x1 - p.x0)) * w;
        p.Y = (v) => y + h - ((v - p.y0) / (p.y1 - p.y0)) * h;
        p.xinv = (px) => p.x0 + ((px - x) / w) * (p.x1 - p.x0);
        return p;
      },
      clickable(p, id) { fig.hits.push({ p, id }); },
      clip(p, fn) { ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip(); fn(); ctx.restore(); },
      frame(p, sides = "lb") {
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.beginPath();
        if (sides.includes("l")) { ctx.moveTo(p.x + 0.5, p.y); ctx.lineTo(p.x + 0.5, p.y + p.h); }
        if (sides.includes("b")) { ctx.moveTo(p.x, p.y + p.h + 0.5); ctx.lineTo(p.x + p.w, p.y + p.h + 0.5); }
        if (sides.includes("r")) { ctx.moveTo(p.x + p.w - 0.5, p.y); ctx.lineTo(p.x + p.w - 0.5, p.y + p.h); }
        if (sides.includes("t")) { ctx.moveTo(p.x, p.y + 0.5); ctx.lineTo(p.x + p.w, p.y + 0.5); }
        ctx.stroke();
      },
      xticks(p, ticks, labels, opts = {}) {
        api.font(opts.fs || fs); ctx.fillStyle = C.ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
        ticks.forEach((v, i) => {
          const x = p.X(v); if (x < p.x - 1 || x > p.x + p.w + 1) return;
          ctx.beginPath(); ctx.moveTo(x, p.y + p.h); ctx.lineTo(x, p.y + p.h + 4); ctx.stroke();
          if (labels) ctx.fillText(labels[i], x, p.y + p.h + 6);
        });
        if (opts.title) { api.font(fs); ctx.textBaseline = "top"; ctx.fillText(opts.title, p.x + p.w / 2, p.y + p.h + 8 + fs + 2); }
      },
      yticks(p, ticks, labels, opts = {}) {
        api.font(opts.fs || fs - 1); ctx.fillStyle = C.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.strokeStyle = C.ink;
        ticks.forEach((v, i) => {
          const y = p.Y(v); ctx.beginPath(); ctx.moveTo(p.x - 4, y); ctx.lineTo(p.x, y); ctx.stroke();
          ctx.fillText(labels ? labels[i] : String(v), p.x - 6, y);
        });
        if (opts.title) {
          ctx.save(); ctx.translate(p.x - (opts.titleOffset || 34), p.y + p.h / 2); ctx.rotate(-Math.PI / 2);
          api.font(fs); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(opts.title, 0, 0); ctx.restore();
        }
      },
      tag(p, text, color = C.ink, opts = {}) {
        api.font(opts.fs || fs, "bold");
        const w = ctx.measureText(text).width + 8, h = (opts.fs || fs) + 6;
        const x = opts.right ? p.x + p.w - w - 4 : p.x + 4, y = p.y + 4;
        ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, x + 4, y + h / 2 + 0.5);
      },
      text(x, y, text, o = {}) {
        api.font(o.fs || fs, o.bold ? "bold" : ""); ctx.fillStyle = o.color || C.ink;
        ctx.textAlign = o.align || "center"; ctx.textBaseline = o.base || "middle"; ctx.fillText(text, x, y);
      },
      vline(p, v, color = C.ink, o = {}) {
        const x = p.X(v); if (x < p.x || x > p.x + p.w) return;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = o.lw || 2; if (o.dash) ctx.setLineDash(o.dash);
        ctx.beginPath(); ctx.moveTo(x, (o.y0 != null ? o.y0 : p.y)); ctx.lineTo(x, (o.y1 != null ? o.y1 : p.y + p.h)); ctx.stroke(); ctx.restore();
      },
      span(p, a, b, color, alpha = 0.25) {
        const xa = Math.max(p.x, p.X(a)), xb = Math.min(p.x + p.w, p.X(b)); if (xb <= xa) return;
        ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(xa, p.y, xb - xa, p.h); ctx.restore();
      },
      bracket(p, a, b, color, label) {
        const xa = Math.max(p.x, p.X(a)), xb = Math.min(p.x + p.w, p.X(b)), y = p.y - 6;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xa, y + 4); ctx.lineTo(xa, y); ctx.lineTo(xb, y); ctx.lineTo(xb, y + 4); ctx.stroke(); ctx.restore();
        if (label) api.text((xa + xb) / 2, y - 8, label, { color, bold: true, fs: fs });
      },
      badge(x, y, text, color = C.acc, r = small ? 9 : 11) {
        ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        api.font(r * 1.15, "bold"); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, y + 0.5);
        ctx.restore();
      },
      marker(p, v, color, label) {
        api.vline(p, v, color, { lw: 2.5, dash: [5, 3] });
        if (label) api.text(Math.min(p.x + p.w - 30, Math.max(p.x + 30, p.X(v))), p.y - 8, label, { color, bold: true });
      },
      /* courbe */
      line(p, xs, ys, color, lw = 1.4, o = {}) {
        ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y - 1, p.w, p.h + 2); ctx.clip();
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = "round"; if (o.dash) ctx.setLineDash(o.dash);
        if (o.alpha) ctx.globalAlpha = o.alpha;
        ctx.beginPath(); let started = false;
        const step = Math.max(1, Math.floor(xs.length / (p.w * 2)));
        for (let i = 0; i < xs.length; i += step) {
          if (xs[i] < p.x0 - 1e-9 && i + step < xs.length && xs[i + step] < p.x0) continue;
          const x = p.X(xs[i]), y = p.Y(ys[i]);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
          if (xs[i] > p.x1) break;
        }
        ctx.stroke(); ctx.restore();
      },
      bars(p, xs, ys, width, color) {
        ctx.save(); ctx.fillStyle = color;
        for (let i = 0; i < xs.length; i++) {
          if (xs[i] < p.x0 || xs[i] > p.x1) continue;
          const x = p.X(xs[i]), x2 = p.X(xs[i] + width), y = p.Y(ys[i]);
          ctx.fillRect(x, y, Math.max(1, x2 - x - 0.3), p.y + p.h - y);
        }
        ctx.restore();
      },
      /* image (spectrogramme, carte z) déjà calculée, recadrée en temps */
      image(p, img, srcX0, srcX1) {
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, srcX0, 0, Math.max(1, srcX1 - srcX0), img.height, p.x, p.y, p.w, p.h);
        ctx.restore();
      },
      colorbar(x, y, w, h, lut, labelsTop, labelMid, labelBot) {
        for (let i = 0; i < h; i++) { ctx.fillStyle = lutCss(lut, 1 - i / h); ctx.fillRect(x, y + i, w, 1.2); }
        ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8; ctx.strokeRect(x, y, w, h);
        api.font(fs - 1); ctx.fillStyle = C.ink; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        if (labelsTop) ctx.fillText(labelsTop, x + w + 4, y + 4);
        if (labelMid) ctx.fillText(labelMid, x + w + 4, y + h / 2);
        if (labelBot) ctx.fillText(labelBot, x + w + 4, y + h - 4);
      },
      ctx,
    };
    return api;
  }

  /* ---------- pré-calculs d'images ---------- */
  const VMIN = -12, VMAX = 22; // dB re 1 µV²/Hz
  /* spectrogramme → canvas hors-écran (colonnes = époques, lignes = fréquences 0,5–20 Hz) */
  function spectroImage(sp, o = {}) {
    const fmin = o.fmin || 0.5, fmax = o.fmax || 20, smooth = o.smooth || 3;
    const ks = []; for (let k = 0; k < sp.nF; k++) if (sp.f[k] >= fmin && sp.f[k] <= fmax) ks.push(k);
    const nT = sp.nT, nF = ks.length;
    const cv = document.createElement("canvas"); cv.width = nT; cv.height = nF;
    const cx = cv.getContext("2d"), im = cx.createImageData(nT, nF);
    const h = (smooth - 1) >> 1;
    for (let e = 0; e < nT; e++) {
      for (let j = 0; j < nF; j++) {
        const k = ks[j]; let s = 0;
        for (let d = -h; d <= h; d++) { const ee = e + d; if (ee >= 0 && ee < nT) s += sp.S[ee * sp.nF + k]; }
        s /= smooth;
        const db = 10 * Math.log10(s + 1e-3), c = TURBO[Math.round(255 * Math.min(1, Math.max(0, (db - VMIN) / (VMAX - VMIN))))];
        const row = nF - 1 - j, idx = 4 * (row * nT + e);
        im.data[idx] = c[0]; im.data[idx + 1] = c[1]; im.data[idx + 2] = c[2]; im.data[idx + 3] = 255;
      }
    }
    cx.putImageData(im, 0, 0);
    cv.ep = sp.ep; cv.fmin = sp.f[ks[0]] - 0.25; cv.fmax = sp.f[ks[nF - 1]] + 0.25;
    return cv;
  }
  function zImage(Zq, nT, nF) {
    const cv = document.createElement("canvas"); cv.width = nT; cv.height = nF;
    const cx = cv.getContext("2d"), im = cx.createImageData(nT, nF);
    for (let i = 0; i < nT; i++) for (let k = 0; k < nF; k++) {
      const c = ZLUT[Math.round(255 * (Zq[i * nF + k] + 6) / 12)], idx = 4 * ((nF - 1 - k) * nT + i);
      im.data[idx] = c[0]; im.data[idx + 1] = c[1]; im.data[idx + 2] = c[2]; im.data[idx + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    return cv;
  }

  /* ---------- composants de haut niveau ---------- */
  function drawSpectro(api, p, img, t0, t1, o = {}) {
    const ep = img.ep;
    api.image(p, img, t0 / ep, t1 / ep);
    p.y0 = img.fmin; p.y1 = img.fmax;
    if (o.ylab !== false) api.yticks(p, [1, 10, 20], ["1", "10", "20"], { title: o.ytitle || "Hz", titleOffset: 26 });
    if (o.label) api.tag(p, o.label, o.labelColor || C.ink);
  }
  const AE_TICKS = [0, 5, 10, 25, 50, 100, 200];
  function drawAeeg(api, p, ae, color, o = {}) {
    const ctx = api.ctx;
    p.y0 = 0; p.y1 = 2.3;
    if (!o.noGrid) {
      ctx.save(); ctx.strokeStyle = C.grey; ctx.setLineDash([2, 3]); ctx.lineWidth = 0.7;
      for (const v of [5, 10]) { const y = p.Y(D.slog(v)); ctx.beginPath(); ctx.moveTo(p.x, y); ctx.lineTo(p.x + p.w, y); ctx.stroke(); }
      ctx.restore();
    }
    ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip();
    ctx.globalAlpha = o.alpha != null ? o.alpha : 0.85; ctx.fillStyle = color;
    for (let i = 0; i < ae.t.length; i++) {
      const xa = p.X(ae.t[i] - ae.colS / 2 + ae.colS / 2), xb = p.X(ae.t[i] + ae.colS);
      if (xb < p.x || xa > p.x + p.w) continue;
      const ya = p.Y(D.slog(ae.hi[i])), yb = p.Y(D.slog(ae.lo[i]));
      ctx.fillRect(xa, ya, Math.max(1, xb - xa + 0.4), Math.max(1, yb - ya));
    }
    ctx.restore();
    if (o.ylab !== false) {
      const tk = api.small ? [0, 10, 50, 200] : AE_TICKS;
      api.yticks(p, tk.map(D.slog), tk.map(String), { title: "µV", titleOffset: 30 });
    }
    if (o.label) api.tag(p, o.label, color);
  }
  /* EEG brut multi-voies avec barre d'échelle 1 s / 100 µV */
  function drawRaw(api, p, sig, chans, t0, dur, o = {}) {
    const ctx = api.ctx, FS = D.FS, spacing = o.spacing || 170, n = chans.length;
    p.x0 = 0; p.x1 = dur;
    const sY = (p.h / (n + (o.scaleBar === false ? 0.3 : 0.9))) / spacing;
    const i0 = Math.floor(t0 * FS), i1 = Math.floor((t0 + dur) * FS);
    chans.forEach((ch, k) => {
      const yc = p.y + (k + 0.55) * spacing * sY, x = sig[ch];
      api.text(p.x - 6, yc, ch, { align: "right", fs: api.fs - 1 });
      ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y - 20, p.w, p.h + 20); ctx.clip();
      ctx.strokeStyle = o.colors ? o.colors[k] : C.ink; ctx.lineWidth = o.lw || 0.9; ctx.beginPath();
      const step = Math.max(1, Math.floor((i1 - i0) / (p.w * 3)));
      for (let i = i0; i < i1; i += step) {
        const xx = p.x + ((i - i0) / FS / dur) * p.w, yy = yc - x[i] * sY;
        if (i === i0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke(); ctx.restore();
    });
    if (o.scaleBar !== false) {
      const xb = p.x + p.w - (p.w / dur) * 1.25, yb = p.y + p.h - 4;
      ctx.save(); ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(xb, yb - 100 * sY); ctx.lineTo(xb, yb); ctx.lineTo(xb + p.w / dur, yb); ctx.stroke(); ctx.restore();
      api.text(xb + p.w / dur / 2, yb - 7, "1 s", { fs: api.fs - 1 });
      api.text(xb - 4, yb - 50 * sY, "100 µV", { align: "right", fs: api.fs - 1 });
    }
  }
  /* axe du temps en minutes / heures / jours */
  function timeAxis(api, p, unit, step, o = {}) {
    const ticks = [], labels = [];
    const k = unit === "min" ? 60 : unit === "h" ? 3600 : 1;
    const start = Math.ceil(p.x0 / (step * k)) * step * k;
    for (let v = start; v <= p.x1 + 1e-6; v += step * k) {
      ticks.push(v);
      labels.push(unit === "min" ? String(Math.round(v / 60)) : unit === "h" ? `${Math.round(v / 3600)} h` : o.fmt ? o.fmt(v) : String(v));
    }
    api.xticks(p, ticks, labels, { title: o.title });
  }

  G.PLOT = { C, TURBO, ZLUT, lutCss, figure, spectroImage, zImage, drawSpectro, drawAeeg, drawRaw, timeAxis, VMIN, VMAX };
})(window);
