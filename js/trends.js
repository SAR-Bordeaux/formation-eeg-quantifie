/* =====================================================================
   trends.js — modèle SYNTHÉTIQUE de tendances sur plusieurs jours (ICR)
   Simuler 14 jours de signal brut serait trop lourd dans un navigateur :
   on modélise directement les grandeurs par époque (ADR, RAV, log-puissance
   par fréquence), puis on calcule réellement les z-scores à partir de la
   baseline choisie. Temps t en heures depuis J0 00 h.
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP;

  function ar1(n, rng, tauSteps, sd) {
    const phi = Math.exp(-1 / Math.max(tauSteps, 1e-9)), e = new Float64Array(n);
    e[0] = rng.normal() * sd;
    for (let i = 1; i < n; i++) e[i] = phi * e[i - 1] + rng.normal() * sd * Math.sqrt(1 - phi * phi);
    return e;
  }
  const sig = (x) => 1 / (1 + Math.exp(-x));
  /* rampe lisse de 0 à 1 centrée sur t0, largeur w (h) */
  const ramp = (t, t0, w) => sig((t - t0) / Math.max(w, 1e-6));
  const box = (t, a, b, w) => ramp(t, a, w) * (1 - ramp(t, b, w));

  /* ---------------------------------------------------------------
     ADR (rapport α/δ = P(8–13 Hz)/P(1–4 Hz)) et RAV sur J1–J14, pas de 10 min.
     kind : "normal" | "icr" | "sedation" | "electrode"
     --------------------------------------------------------------- */
  function adrScenario(seed, kind, o = {}) {
    const rng = D.makeRng(seed), dt = 1 / 6, t0 = 24, t1 = 14 * 24;
    const n = Math.round((t1 - t0) / dt) + 1, t = new Float64Array(n);
    for (let i = 0; i < n; i++) t[i] = t0 + i * dt;
    const base = rng.uniform(0.19, 0.26), circ = rng.uniform(0.03, 0.07), ph = rng.uniform(0, 2 * Math.PI);
    const common = ar1(n, rng, 4 / dt, 0.13), sideN = { G: ar1(n, rng, 1.5 / dt, 0.035), D: ar1(n, rng, 1.5 / dt, 0.035) };
    const fastR = { G: ar1(n, rng, 0.5 / dt, 0.13), D: ar1(n, rng, 0.5 / dt, 0.13) };
    const ravBase = rng.uniform(0.18, 0.22);
    const side = o.side || rng.pick(["G", "D"]);
    const meta = { kind, side, base };
    if (kind === "icr") {
      meta.ti = o.ti || rng.uniform(4 * 24 + 6, 8 * 24);
      meta.depth = rng.uniform(0.3, 0.5);
      meta.td = meta.ti + (o.lead || rng.uniform(16, 44));
      meta.rec = rng.uniform(0.55, 0.72);
      meta.spikes = !!o.spikes;
      if (meta.spikes) meta.tsp = meta.ti - rng.uniform(10, 20);
    } else if (kind === "sedation") {
      meta.ts = rng.uniform(4 * 24, 8 * 24); meta.te = meta.ts + rng.uniform(10, 26); meta.depth = rng.uniform(0.45, 0.6);
    } else if (kind === "electrode") {
      meta.ts = rng.uniform(4 * 24, 9 * 24); meta.te = meta.ts + rng.uniform(4, 12); meta.high = rng.chance(0.6);
    }
    const out = { t, meta, ADR: { G: new Float64Array(n), D: new Float64Array(n) }, RAV: { G: new Float64Array(n), D: new Float64Array(n) } };
    for (const s of ["G", "D"]) {
      for (let i = 0; i < n; i++) {
        const ti = t[i];
        let drop01 = 0, lev = 0;
        if (kind === "icr" && s === side) {
          const fall = ramp(ti, meta.ti + 3, 2.2);
          const recov = ramp(ti, meta.td + 8, 6);
          drop01 = fall * (1 - 0.55 * recov);
          lev = Math.log(meta.depth) * fall * (1 - recov) + Math.log(meta.rec) * fall * recov;
        }
        if (kind === "sedation") { const b = box(ti, meta.ts, meta.te, 1.2); lev += Math.log(meta.depth) * b; }
        const early = Math.log(0.55) * Math.exp(-(ti - t0) / 9);
        const var1 = 1 - 0.7 * drop01;
        let l = Math.log(base) + early + var1 * (common[i] + circ * Math.sin(2 * Math.PI * ti / 24 + ph)) + sideN[s][i] + lev;
        let adr = Math.exp(l);
        let rav = ravBase * Math.exp(0.5 * early + (1 - 0.85 * drop01) * fastR[s][i] + 0.4 * common[i]) * (1 - 0.55 * drop01);
        if (kind === "electrode" && s === side && ti >= meta.ts && ti <= meta.te) {
          adr = meta.high ? rng.uniform(0.55, 0.95) : Math.abs(0.012 + 0.006 * rng.normal());
          rav = meta.high ? rng.uniform(0.45, 0.7) : 0.02 + 0.005 * Math.abs(rng.normal());
        }
        out.ADR[s][i] = adr; out.RAV[s][i] = rav;
      }
    }
    /* pointes par tranche de 30 min (côté de l'ICR) */
    if (kind === "icr" && meta.spikes) {
      const tb = [], cG = [], cD = [];
      for (let h = t0; h < t1; h += 0.5) {
        const lamBase = 0.6, rise = ramp(h, meta.tsp + 6, 3) * (1 - ramp(h, meta.td + 30, 6));
        const lam = lamBase + 26 * rise;
        tb.push(h);
        const k1 = poisson(lam, rng), k2 = poisson(lamBase, rng);
        if (side === "G") { cG.push(k1); cD.push(k2); } else { cD.push(k1); cG.push(k2); }
      }
      out.spikes = { t: tb, G: cG, D: cD };
    }
    return out;
  }
  function poisson(lam, rng) {
    if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * rng.normal()));
    const L = Math.exp(-lam); let k = 0, p = 1;
    do { k++; p *= rng.random(); } while (p > L);
    return k - 1;
  }

  /* ---------------------------------------------------------------
     Carte « Versus Baseline » : log-puissance L(q, f, t) pour 4 quadrants,
     f = 0,5–20 Hz (pas 0,5 Hz), t pas de 2 min, puis
     z(q, f, t) = [L(q, f, t) − μB(q, f)] / σB(q, f), borné à ±6.
     kind : "normal" | "icr" | "sedation" | "electrode"
     baseline : "manual" (J2, patient stable, 4 h) | "auto" (6 min en début d'enregistrement)
     --------------------------------------------------------------- */
  const QUADS = ["Ant. G", "Ant. D", "Post. G", "Post. D"];
  const QSIDE = ["G", "D", "G", "D"];
  function zmapScenario(seed, kind, o = {}) {
    const rng = D.makeRng(seed);
    const dt = 1 / 30, tStart = o.recStart || rng.uniform(14, 22), tEnd = 9.5 * 24;
    const nT = Math.round((tEnd - tStart) / dt), nF = 40;
    const t = new Float64Array(nT); for (let i = 0; i < nT; i++) t[i] = tStart + i * dt;
    const f = new Float64Array(nF); for (let k = 0; k < nF; k++) f[k] = 0.5 * (k + 1);
    const meta = { kind, baseline: o.baseline || "manual" };
    /* évènements */
    const q = o.quad != null ? o.quad : rng.int(0, 3);
    meta.quad = q; meta.side = QSIDE[q];
    if (kind === "icr") { meta.ti = o.ti || rng.uniform(5 * 24 + 2, 6 * 24 + 18); meta.delta = rng.uniform(1.3, 1.8); }
    if (kind === "sedation") { meta.ts = o.ts || rng.uniform(5 * 24 + 6, 6 * 24 + 6); meta.te = meta.ts + rng.uniform(6, 12); }
    if (kind === "electrode") { meta.ts = o.ts || rng.uniform(5 * 24 + 6, 6 * 24 + 12); meta.te = meta.ts + rng.uniform(3, 7); }
    if (kind === "mix") { /* sédation diffuse puis électrode sur un quadrant (piège « ce qui n'est pas une ICR ») */
      meta.ts = o.ts || 5 * 24 + 14; meta.te = meta.ts + 4.5; meta.es = o.es || meta.te + 1.5; meta.ee = meta.es + 5; }
    meta.manualB = [2 * 24 + 9, 2 * 24 + 13];
    meta.autoB = [tStart + 0.05, tStart + 0.15];
    /* soins : toutes les 3–6 h, 10–25 min, hors baseline manuelle */
    const care = []; let tc = tStart + rng.uniform(1, 4);
    while (tc < tEnd) {
      const d = rng.uniform(10, 25) / 60;
      if (!(tc + d > meta.manualB[0] - 0.2 && tc < meta.manualB[1] + 0.2)) care.push([tc, tc + d, rng.uniform(0.8, 1.2)]);
      tc += rng.uniform(3, 6);
    }
    meta.care = care;
    /* profils fréquentiels */
    const W = (fk, a, b, w = 0.8) => ramp(fk, a, w / 4) * (1 - ramp(fk, b, w / 4));
    const prof = {
      ab: f.map((x) => W(x, 8, 20.5)), d: f.map((x) => W(x, 0.8, 4.2)), sp: f.map((x) => Math.exp(-0.5 * ((x - 13.5) / 1.3) ** 2)),
      al: f.map((x) => Math.exp(-0.5 * ((x - 9.5) / 1.5) ** 2)), low: f.map((x) => Math.exp(-x / 3)),
    };
    const arousal = ar1(nT, rng, 3 / dt, 0.25), dl = meta.delta || 0;
    const Z = [], L = [];
    for (let qi = 0; qi < 4; qi++) {
      const qs = ar1(nT, rng, 2 / dt, 0.07);
      const Lq = new Float32Array(nT * nF);
      const ischW = kind === "icr" ? (qi === q ? 1 : QSIDE[qi] === QSIDE[q] ? 0.35 : 0) : 0;
      for (let i = 0; i < nT; i++) {
        const ti = t[i];
        const sedE = Math.exp(-(ti - tStart) / 10);
        const isc = ischW ? ischW * ramp(ti, meta.ti + 2, 1.5) : 0;
        const arMod = 1 - 0.6 * isc;
        let careA = 0; for (const [a, b, k] of care) if (ti >= a && ti <= b) careA = Math.max(careA, k);
        const sedB = kind === "sedation" || kind === "mix" ? box(ti, meta.ts, meta.te, 0.8) : 0;
        const elec = (kind === "electrode" && qi === q && ti >= meta.ts && ti <= meta.te) || (kind === "mix" && qi === q && ti >= meta.es && ti <= meta.ee) ? 1 : 0;
        for (let k = 0; k < nF; k++) {
          let v = 0.33 * rng.normal() + qs[i]
            + arMod * arousal[i] * (0.55 * prof.ab[k] - 0.3 * prof.d[k])
            + sedE * (1.6 * prof.d[k] + 1.8 * prof.sp[k] - 0.7 * prof.al[k])
            - isc * dl * prof.ab[k] + isc * 0.65 * dl * prof.d[k]
            + careA * (2.4 + 1.2 * prof.low[k] + 0.3 * rng.normal())
            + sedB * (1.3 * prof.d[k] + 1.5 * prof.sp[k] + 0.6 * prof.ab[k])
            + elec * (3.4 + 0.9 * rng.normal());
          Lq[i * nF + k] = v;
        }
      }
      L.push(Lq);
    }
    const B = meta.baseline === "auto" ? meta.autoB : meta.manualB;
    const i0 = Math.max(0, Math.floor((B[0] - tStart) / dt)), i1 = Math.min(nT, Math.ceil((B[1] - tStart) / dt));
    for (let qi = 0; qi < 4; qi++) {
      const Lq = L[qi], Zq = new Float32Array(nT * nF);
      for (let k = 0; k < nF; k++) {
        let s = 0, s2 = 0; const m = i1 - i0;
        for (let i = i0; i < i1; i++) { const v = Lq[i * nF + k]; s += v; s2 += v * v; }
        const mu = s / m, sd = Math.max(Math.sqrt(Math.max(s2 / m - mu * mu, 0)), 0.12);
        for (let i = 0; i < nT; i++) Zq[i * nF + k] = Math.max(-6, Math.min(6, (Lq[i * nF + k] - mu) / sd));
      }
      Z.push(Zq);
    }
    return { t, f, nT, nF, dt, Z, meta, quads: QUADS };
  }

  const dayLabel = (h) => { const d = Math.floor(h / 24), hh = Math.round(h - 24 * d); return hh === 24 ? `J${d + 1} 00h` : `J${d} ${String(hh).padStart(2, "0")}h`; };

  G.TRENDS = { adrScenario, zmapScenario, QUADS, QSIDE, dayLabel, ramp };
})(window);
