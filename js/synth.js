/* =====================================================================
   synth.js — générateur d'EEG SYNTHÉTIQUE (port de eeg_synth.py)
   Ce n'est pas un modèle physiologique validé : les signaux ont l'aspect
   visuel et spectral des situations décrites en neuro-réanimation.
   Unités : t en s, f en Hz, x en µV.
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP, FS = D.FS;
  const CHANNELS = [["F3-C3", "G"], ["C3-P3", "G"], ["F4-C4", "D"], ["C4-P4", "D"]];

  /* Enregistrement 4 voies bipolaires (2 par hémisphère) : fond + évènements ajoutés */
  class Record {
    constructor(durS, seed, o = {}) {
      const { rms = 16, wTheta = 0.5, wAlpha = 0.25, wBeta = 0.2, bwAlpha = 1.5, sides = "GD" } = o;
      const rng = (this.rng = D.makeRng(seed));
      const n = (this.n = Math.floor(durS * FS));
      this.dur = durS;
      this.sides = sides;
      this.channels = CHANNELS.filter(([, s]) => sides.includes(s));
      const shared = D.pink(n, rng);
      const hemi = {}, th = {}, al = {}, be = {};
      for (const s of sides) {
        hemi[s] = D.pink(n, rng);
        th[s] = D.band(n, rng, 6.0, 2.0);
        al[s] = D.band(n, rng, 9.5, bwAlpha);
        be[s] = D.band(n, rng, 16.0, 3.0);
      }
      this.bg = {};
      for (const [ch, s] of this.channels) {
        const own = D.pink(n, rng), x = new Float64Array(n);
        for (let i = 0; i < n; i++)
          x[i] = 0.45 * shared[i] + 0.55 * hemi[s][i] + 0.5 * own[i] + wTheta * th[s][i] + wAlpha * al[s][i] + wBeta * be[s][i];
        const sd = D.std(x);
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = x[i] / sd;
        this.bg[ch] = out;
      }
      const env = D.slowEnv(n, rng);
      this.gain = {};
      for (const s of sides) { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = rms * env[i]; this.gain[s] = g; }
      this.add = {};
      for (const [ch] of this.channels) this.add[ch] = new Float32Array(n);
      this.events = [];
    }
    _addSeg(ch, start, seg, k = 1) {
      const a = this.add[ch]; if (!a) return;
      for (let i = 0; i < seg.length; i++) { const j = start + i; if (j >= 0 && j < this.n) a[j] += k * seg[i]; }
    }

    /* crise focale avec propagation controlatérale atténuée */
    seizure(t0, Dur, o = {}) {
      const { side = "G", fStart = 7.0, fEnd = 2.5, A1 = 150, spreadDelay = 15, spreadGain = 0.35,
        postTau = 240, postDepth = 0.8, lvf = 6.0, label = "crise" } = o;
      const rng = this.rng, nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS);
      const sig = new Float64Array(nD), ph0 = rng.uniform(0, 2 * Math.PI);
      let k0 = 0;
      while (k0 < nD && k0 / FS < lvf) { const tt = k0 / FS; sig[k0] = (8 + 25 * tt / lvf) * Math.sin(2 * Math.PI * 16 * tt + ph0); k0++; }
      const m = nD - k0;
      if (m > 0) {
        const tau = new Float64Array(m), f = new Float64Array(m), jr = new Float64Array(m);
        for (let j = 0; j < m; j++) { tau[j] = ((k0 + j) / FS - lvf) / Math.max(Dur - lvf, 1e-6); jr[j] = rng.normal(); }
        const jit = D.movingAvgSame(jr, Math.floor(0.4 * FS)), jsd = D.std(jit) + 1e-9;
        for (let j = 0; j < m; j++) f[j] = (fStart + (fEnd - fStart) * Math.pow(tau[j], 0.8)) * (1 + 0.1 * jit[j] / jsd);
        const ph = new Float64Array(m), cyc = new Int32Array(m);
        let acc = 0;
        for (let j = 0; j < m; j++) { acc += f[j]; const pc = 2 * Math.PI * acc / FS; ph[j] = pc % (2 * Math.PI); cyc[j] = Math.floor(pc / (2 * Math.PI)); }
        const cycAmp = new Float64Array(cyc[m - 1] + 2);
        for (let c = 0; c < cycAmp.length; c++) cycAmp[c] = 1 + 0.2 * rng.normal();
        const wave = new Float64Array(m);
        for (let j = 0; j < m; j++) wave[j] = Math.exp(-(((ph[j] - 0.6) / 0.22) ** 2)) - 0.55 * Math.exp(-(((ph[j] - 2.9) / 0.9) ** 2));
        const wm = D.mean(wave); let wmax = 0;
        for (let j = 0; j < m; j++) { wave[j] -= wm; wmax = Math.max(wmax, Math.abs(wave[j])); }
        for (let j = 0; j < m; j++) {
          const amp = (35 + (A1 - 35) * Math.min(1, tau[j] / 0.5)) * cycAmp[cyc[j]];
          sig[k0 + j] = amp * wave[j] / wmax;
        }
      }
      const tp = D.taper(nD, 0.3 * FS);
      for (let i = 0; i < nD; i++) sig[i] *= tp[i];
      CHANNELS.forEach(([ch, s], k) => {
        if (!this.add[ch]) return;
        const g = s === side ? 1.0 : spreadGain, d = s === side ? 0 : Math.floor(spreadDelay * FS);
        const gch = k % 2 === 0 ? 1.0 : 0.8;
        this._addSeg(ch, n0 + d, sig.subarray(0, Math.max(nD - d, 0)), g * gch);
      });
      /* dépression post-critique : fond atténué puis récupération exponentielle */
      const n1 = n0 + nD;
      for (const s of this.sides) {
        const depth = s === side ? postDepth : postDepth * 0.6, g = this.gain[s];
        for (let i = Math.max(n1, 0); i < this.n; i++) g[i] *= 1 - depth * Math.exp(-((i - n1) / FS) / postTau);
        for (let i = Math.max(n0, 0); i < Math.min(n1, this.n); i++) g[i] *= 0.5;
      }
      this.events.push({ kind: label, t0, D: Dur, side, A1 });
      return this;
    }

    /* mâchonnement / morsure de sonde : bouffées EMG rythmiques + potentiel lent */
    chewing(t0, Dur, rate = 1.6, amp = 70) {
      const rng = this.rng, nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS), tp = D.taper(nD, 0.5 * FS);
      for (const [ch] of this.channels) {
        const e = D.emg(nD, rng), seg = new Float64Array(nD);
        for (let i = 0; i < nD; i++) {
          const tt = i / FS, ph = (2 * Math.PI * rate * tt) % (2 * Math.PI);
          const burst = Math.exp(-(((ph - Math.PI) / 0.6) ** 2));
          seg[i] = (amp * burst * e[i] + 25 * Math.sin(2 * Math.PI * rate * tt)) * tp[i];
        }
        this._addSeg(ch, n0, seg);
      }
      this.events.push({ kind: "mâchonnement", t0, D: Dur });
      return this;
    }

    /* soins / mouvement : grandes ondes lentes + EMG, toutes les voies */
    movement(t0, Dur, amp = 150) {
      const rng = this.rng, nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS);
      const common = D.band(nD, rng, 0.6, 0.6), tp = D.taper(nD, 2 * FS);
      for (const [ch] of this.channels) {
        const own = D.band(nD, rng, 0.8, 0.8), e = D.emg(nD, rng), k = rng.random() * 0.5 + 0.5, seg = new Float64Array(nD);
        for (let i = 0; i < nD; i++) seg[i] = (amp * (0.7 * common[i] + 0.3 * own[i]) + 40 * e[i] * k) * tp[i];
        this._addSeg(ch, n0, seg);
      }
      this.events.push({ kind: "soins", t0, D: Dur });
      return this;
    }

    /* activité musculaire (EMG) diffuse */
    muscle(t0, Dur, amp = 35, rampS = 20) {
      const rng = this.rng, nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS), tp = D.taper(nD, rampS * FS);
      for (const [ch] of this.channels) {
        const e = D.emg(nD, rng), seg = new Float64Array(nD);
        for (let i = 0; i < nD; i++) seg[i] = amp * e[i] * tp[i];
        this._addSeg(ch, n0, seg);
      }
      this.events.push({ kind: "muscle", t0, D: Dur });
      return this;
    }

    /* électrode défectueuse sur un hémisphère (dérive lente de grande amplitude) */
    electrode(t0, Dur, side = "D", amp = 220) {
      const rng = this.rng, nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS);
      for (const [ch, s] of this.channels) if (s === side) this._addSeg(ch, n0, D.pink(nD, rng, 2.6, 0.1), amp);
      this.events.push({ kind: "électrode", t0, D: Dur, side });
      return this;
    }

    /* « pops » d'une électrode commune à deux dérivations (ex. C3 dans F3-C3 et C3-P3) :
       déflexions brusques, décroissance exponentielle, en opposition de phase */
    electrodePops(t0, Dur, side = "G", rate = 0.8, amp = 250) {
      const rng = this.rng, chans = side === "G" ? ["F3-C3", "C3-P3"] : ["F4-C4", "C4-P4"];
      const nD = Math.floor(Dur * FS), n0 = Math.floor(t0 * FS), seg = new Float64Array(nD);
      let t = rng.uniform(0.2, 1.0);
      while (t < Dur) {
        const i0 = Math.floor(t * FS), a = amp * rng.uniform(0.6, 1.2) * (rng.chance(0.5) ? 1 : -1);
        for (let i = i0; i < nD; i++) {
          const dt = (i - i0) / FS; if (dt > 1.5) break;
          seg[i] += a * Math.exp(-dt / 0.25) * (1 - Math.exp(-dt / 0.008));
        }
        t += rng.uniform(0.5, 2.0) / rate;
      }
      this._addSeg(chans[0], n0, seg, 1);
      this._addSeg(chans[1], n0, seg, -1);
      this.events.push({ kind: "électrode (pops)", t0, D: Dur, side });
      return this;
    }

    /* bolus de sédation : plus de delta, fuseaux rapides ~13 Hz, symétrique */
    bolus(t0, rise = 120, decay = 1500, dAmp = 45, bAmp = 12) {
      const rng = this.rng, n0 = Math.floor(t0 * FS), m = this.n - n0;
      if (m <= 0) return this;
      const dl = D.band(m, rng, 1.2, 0.6), sp = D.band(m, rng, 13.0, 1.0), envb = new Float64Array(m);
      for (let i = 0; i < m; i++) { const tt = i / FS; envb[i] = (1 - Math.exp(-tt / rise)) * Math.exp(-tt / decay); }
      const seg = new Float64Array(m);
      for (let i = 0; i < m; i++) seg[i] = envb[i] * (dAmp * dl[i] + bAmp * sp[i]);
      for (const [ch] of this.channels) this._addSeg(ch, n0, seg);
      for (const s of this.sides) for (let i = 0; i < m; i++) this.gain[s][n0 + i] *= 1 - 0.35 * envb[i];
      this.events.push({ kind: "bolus", t0 });
      return this;
    }

    /* décharges périodiques ou activité rythmique ajoutées (motifs de la terminologie ACNS) */
    addPattern(chWeights, x) {
      for (const [ch, w] of Object.entries(chWeights)) if (w) this._addSeg(ch, 0, x, w);
      return this;
    }

    signals() {
      const out = {};
      for (const [ch, s] of this.channels) {
        const bg = this.bg[ch], g = this.gain[s], a = this.add[ch], x = new Float64Array(this.n);
        for (let i = 0; i < this.n; i++) x[i] = bg[i] * g[i] + a[i];
        out[ch] = x;
      }
      return out;
    }
  }

  /* ---------- burst-suppression ----------
     pSupp(t) : fraction de temps supprimé visée (0–0,99), fonction du temps t (s). Renvoie x (µV), une voie. */
  function burstSuppression(durS, seed, pSupp, o = {}) {
    const { burstAmp = 3.0, identical = false, rms = 16 } = o;
    const rng = D.makeRng(seed), n = Math.floor(durS * FS);
    const p1 = D.pink(n, rng, 1.4), env = D.slowEnv(n, rng), fl = D.pink(n, rng, 1.0);
    const mask = new Float64Array(n).fill(1), gainb = new Float64Array(n).fill(1);
    let t = 0;
    while (t < durS) {
      const p = +pSupp(t);
      if (p < 0.03) { t += 1; continue; }
      const b = identical ? 1.6 : rng.uniform(1.0, 2.5);
      const ibi = (b * p / (1 - p)) * rng.uniform(0.6, 1.4);
      const i0 = Math.floor(t * FS), i1 = Math.floor((t + b) * FS), j1 = Math.floor((t + b + ibi) * FS);
      for (let i = i1; i < Math.min(j1, n); i++) mask[i] = 0;
      const ga = p > 0.3 ? burstAmp : 1 + (burstAmp - 1) * p / 0.3;
      for (let i = i0; i < Math.min(i1, n); i++) gainb[i] = ga;
      t += b + ibi;
    }
    const k = Math.floor(0.1 * FS);
    const mk = D.movingAvgSame(mask, k), gb = D.movingAvgSame(gainb, k);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = rms * p1[i] * env[i] * mk[i] * gb[i] + 1.5 * fl[i];
    if (identical) {
      const L = Math.floor(1.6 * FS);
      let tmpl = new Float64Array(L);
      for (let i = 0; i < L; i++) tmpl[i] = rng.normal();
      const h = []; let hs = 0;
      for (let i = 0; i < 9; i++) { const v = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 8); h.push(v); hs += v; }
      const sm = new Float64Array(L);
      for (let i = 0; i < L; i++) { let s = 0; for (let j = 0; j < 9; j++) { const q = i + 4 - j; if (q >= 0 && q < L) s += tmpl[q] * h[j] / hs; } sm[i] = s; }
      let mx = 0; for (let i = 0; i < L; i++) mx = Math.max(mx, Math.abs(sm[i]));
      const tw = D.taper(L, 0.15 * FS);
      for (let i = 0; i < L; i++) tmpl[i] = 60 * sm[i] / mx * tw[i];
      for (let i = 0; i < n; i++) x[i] = 1.5 * fl[i];
      for (let i = 1; i < n; i++) {
        if (mk[i - 1] <= 0.5 && mk[i] > 0.5) for (let j = 0; j < L && i + j < n; j++) x[i + j] += tmpl[j];
      }
    }
    return x;
  }

  /* tracé « inactif » / supprimé (< 10 µV) */
  function suppressed(durS, seed, amp = 1.2) {
    const rng = D.makeRng(seed), x = D.pink(Math.floor(durS * FS), rng, 1.0);
    for (let i = 0; i < x.length; i++) x[i] *= amp;
    return x;
  }

  /* train de décharges périodiques de forme donnée (rate en Hz) */
  function periodic(n, rate, shape, rng, jitter = 0.03) {
    const x = new Float64Array(n); let t = 0.2;
    while (t < n / FS) {
      const i = Math.floor(t * FS), w = shape();
      for (let j = 0; j < w.length && i + j < n; j++) x[i + j] += w[j];
      t += (1 / rate) * (1 + jitter * rng.normal());
    }
    return x;
  }
  const waveTime = (dur) => { const L = Math.floor(dur * FS), tt = new Float64Array(L); for (let i = 0; i < L; i++) tt[i] = i / FS; return tt; };
  const shapes = {
    sharp: (amp = 110) => { const tt = waveTime(0.6); return () => tt.map((t) => amp * (Math.exp(-(((t - 0.05) / 0.025) ** 2)) - 0.45 * Math.exp(-(((t - 0.22) / 0.09) ** 2)))); },
    tri: (amp = 90) => { const tt = waveTime(0.6); return () => tt.map((t) => amp * (-0.35 * Math.exp(-(((t - 0.04) / 0.03) ** 2)) + Math.exp(-(((t - 0.12) / 0.04) ** 2)) - 0.5 * Math.exp(-(((t - 0.3) / 0.08) ** 2)))); },
  };

  /* Motifs de 10 s pour la terminologie ACNS (port de fig_c5_iic, paramètres tirés au sort) */
  function iicPattern(kind, seed, o = {}) {
    const rng = D.makeRng(seed ^ 0x5bd1e995), dur = o.dur || 10, n = Math.floor(dur * FS);
    const side = o.side || "G", other = side === "G" ? "D" : "G";
    const chOf = (s) => CHANNELS.filter(([, x]) => x === s).map(([c]) => c);
    let R, info = { kind, side };
    if (kind === "LPD") {
      const rate = o.rate || rng.uniform(0.7, 1.8);
      R = new Record(dur, seed, { rms: 10 });
      const x = periodic(n, rate, shapes.sharp(rng.uniform(90, 130)), rng);
      const [a, b] = chOf(side); R.addPattern({ [a]: 1, [b]: 0.7 }, x);
      info.rate = rate;
    } else if (kind === "GPD") {
      const rate = o.rate || rng.uniform(1.0, 2.2);
      R = new Record(dur, seed, { rms: 10 });
      const x = periodic(n, rate, shapes.tri(rng.uniform(75, 100)), rng);
      R.addPattern({ "F3-C3": 1, "C3-P3": 0.9, "F4-C4": 1, "C4-P4": 0.9 }, x);
      info.rate = rate; info.side = "bilatéral";
    } else if (kind === "LRDA") {
      const rate = o.rate || rng.uniform(1.2, 2.0);
      R = new Record(dur, seed, { rms: 10 });
      const [a, b] = chOf(side), x1 = new Float64Array(n), x2 = new Float64Array(n), A = rng.uniform(55, 80);
      for (let i = 0; i < n; i++) { const ph = 2 * Math.PI * rate * i / FS; x1[i] = A * Math.sin(ph); x2[i] = A * Math.sin(ph + 0.4); }
      R.addPattern({ [a]: 1 }, x1); R.addPattern({ [b]: 1 }, x2);
      info.rate = rate;
    } else if (kind === "crise") {
      const fS = o.fStart || rng.uniform(4.0, 5.5);
      const Rl = new Record(40, seed, { rms: 10 });
      Rl.seizure(0.5, 39, { side, A1: rng.uniform(150, 190), fStart: fS, fEnd: fS - 1.5, lvf: 1.0, spreadGain: 0.25 });
      const s = Rl.signals(), i0 = Math.floor(18 * FS), out = {};
      for (const [ch] of CHANNELS) out[ch] = s[ch].slice(i0, i0 + n);
      return { sig: out, info: Object.assign(info, { rate: fS - 0.9 }) };
    } else if (kind === "mâchonnement") {
      R = new Record(dur, seed, { rms: 14 }); R.chewing(0, dur, rng.uniform(1.3, 2.0), rng.uniform(60, 80));
      info.side = "bilatéral";
    } else if (kind === "muscle") {
      R = new Record(dur, seed, { rms: 14 }); R.muscle(0, dur, rng.uniform(25, 40), 0.3);
      info.side = "bilatéral";
    } else if (kind === "électrode") {
      R = new Record(dur, seed, { rms: 14 }); R.electrodePops(0, dur, side, rng.uniform(0.6, 1.2));
    } else {
      R = new Record(dur, seed, { rms: 16, wAlpha: rng.uniform(0.5, 1.2) });
      info.side = "—";
    }
    void other;
    return { sig: R.signals(), info };
  }

  G.SYNTH = { CHANNELS, Record, burstSuppression, suppressed, periodic, shapes, iicPattern };
})(window);
