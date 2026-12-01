/* =====================================================================
   dsp.js — outils de traitement du signal (port JavaScript de eeg_synth.py)
   Unités : temps t en s, fréquence f en Hz, signal x en µV,
   densité spectrale de puissance S en µV²/Hz, FS en Hz.
   ===================================================================== */
(function (G) {
  "use strict";
  const FS = 128; // Hz

  /* ---------- générateur pseudo-aléatoire reproductible (mulberry32) ---------- */
  function makeRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    function random() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    let spare = null;
    function normal() {
      if (spare !== null) { const v = spare; spare = null; return v; }
      let u, v, r;
      do { u = 2 * random() - 1; v = 2 * random() - 1; r = u * u + v * v; } while (r >= 1 || r === 0);
      const m = Math.sqrt(-2 * Math.log(r) / r);
      spare = v * m;
      return u * m;
    }
    return {
      random, normal,
      uniform: (a, b) => a + (b - a) * random(),
      int: (a, b) => a + Math.floor(random() * (b - a + 1)),
      pick: (arr) => arr[Math.floor(random() * arr.length)],
      shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
      },
      chance: (p) => random() < p,
    };
  }
  const newSeed = () => (Math.random() * 4294967296) >>> 0;

  /* ---------- FFT radix-2 en place (tables de twiddles en cache) ---------- */
  const twCache = new Map();
  function twiddles(n) {
    let t = twCache.get(n);
    if (!t) {
      const c = new Float64Array(n / 2), s = new Float64Array(n / 2);
      for (let k = 0; k < n / 2; k++) { c[k] = Math.cos(2 * Math.PI * k / n); s[k] = Math.sin(2 * Math.PI * k / n); }
      t = { c, s };
      if (twCache.size > 8) twCache.clear();
      twCache.set(n, t);
    }
    return t;
  }
  function fft(re, im, inverse) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
        tmp = im[i]; im[i] = im[j]; im[j] = tmp;
      }
    }
    const { c, s } = twiddles(n);
    const sgn = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = c[k], wi = sgn * s[k];
          const a = i + j, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  const nextPow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };

  /* ---------- statistiques élémentaires ---------- */
  function mean(x, a = 0, b = x.length) { let s = 0; for (let i = a; i < b; i++) s += x[i]; return s / Math.max(1, b - a); }
  function std(x, a = 0, b = x.length) {
    const m = mean(x, a, b); let s = 0;
    for (let i = a; i < b; i++) { const d = x[i] - m; s += d * d; }
    return Math.sqrt(s / Math.max(1, b - a));
  }
  function percentileSorted(sorted, p) {
    const pos = (p / 100) * (sorted.length - 1);
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  function median(arr) { const a = Float64Array.from(arr).sort(); return percentileSorted(a, 50); }

  /* moyenne glissante, convention np.convolve(x, ones(w)/w, mode="same") */
  function movingAvgSame(x, w) {
    const n = x.length, cs = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + x[i];
    const s = (w - 1) >> 1, out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const hi = Math.min(n, i + s + 1), lo = Math.max(0, i + s + 1 - w);
      out[i] = (cs[hi] - cs[lo]) / w;
    }
    return out;
  }

  /* ---------- bruits « formés » dans le domaine fréquentiel ----------
     X(f) = [N(0,1) + i·N(0,1)] × g(f), puis transformée inverse,
     normalisation à un écart-type de 1. */
  function shaped(n, rng, gain, fs = FS) {
    const N = nextPow2(n);
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k <= N / 2; k++) {
      const g = gain(k * fs / N);
      re[k] = rng.normal() * g;
      im[k] = (k === 0 || k === N / 2) ? 0 : rng.normal() * g;
      if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; }
    }
    fft(re, im, true);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = re[i];
    const sd = std(out);
    if (sd > 0) for (let i = 0; i < n; i++) out[i] /= sd;
    return out;
  }
  /* bruit en 1/f^α (DSP) */
  const pink = (n, rng, alpha = 1.6, fmin = 0.5) => shaped(n, rng, (f) => (f > 0 ? Math.pow(Math.max(f, fmin), -alpha / 2) : 0));
  /* bruit à bande étroite centré sur f0 (Hz), largeur bw (Hz) */
  const band = (n, rng, f0, bw) => shaped(n, rng, (f) => Math.exp(-0.5 * ((f - f0) / bw) ** 2));
  /* activité musculaire : 20–60 Hz débordant jusqu'à ~12 Hz */
  const emg = (n, rng) => shaped(n, rng, (f) => Math.min(1, Math.max(0, (f - 12) / 10)) * Math.exp(-Math.max(f - 45, 0) / 15));

  /* enveloppe log-normale lente : AR(1) à 1 Hz, interpolé */
  function slowEnv(n, rng, tauS = 90, sigma = 0.15) {
    const m = Math.floor(n / FS) + 2, phi = Math.exp(-1 / tauS);
    const e = new Float64Array(m);
    for (let k = 1; k < m; k++) e[k] = phi * e[k - 1] + rng.normal() * sigma * Math.sqrt(1 - phi * phi);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / FS, k = Math.floor(t), fr = t - k;
      out[i] = Math.exp(e[k] + (e[k + 1] - e[k]) * fr);
    }
    return out;
  }
  function taper(n, ramp) {
    const w = new Float64Array(n).fill(1);
    const r = Math.min(Math.floor(ramp), n >> 1);
    for (let i = 0; i < r; i++) {
      const h = 0.5 - 0.5 * Math.cos(Math.PI * i / Math.max(1, r - 1));
      w[i] = h; w[n - 1 - i] = h;
    }
    return w;
  }

  /* ---------- filtrage : Butterworth ordre 4, passe-bande 2–15 Hz (FS = 128 Hz),
     sections du second ordre calculées par scipy.signal.butter(..., output="sos") ---------- */
  const SOS_AEEG = [
    [0.005085577136733441, 0.010171154273466883, 0.005085577136733441, 1.0, -1.1271550818373937, 0.35805400695100575],
    [1.0, 2.0, 1.0, 1.0, -1.2537694008648148, 0.6680020062322165],
    [1.0, -2.0, 1.0, 1.0, -1.7960725400247892, 0.8100108381462438],
    [1.0, -2.0, 1.0, 1.0, -1.9313734810130152, 0.9411826595660654],
  ];
  function sosfiltInPlace(sos, y) {
    for (const [b0, b1, b2, , a1, a2] of sos) {
      let z1 = 0, z2 = 0;
      for (let i = 0; i < y.length; i++) {
        const xi = y[i], yi = b0 * xi + z1;
        z1 = b1 * xi - a1 * yi + z2;
        z2 = b2 * xi - a2 * yi;
        y[i] = yi;
      }
    }
  }
  /* filtrage aller-retour (phase nulle) avec extension impaire des bords */
  function sosfiltfilt(sos, x) {
    const n = x.length, pad = Math.min(n - 1, 4 * FS);
    const y = new Float64Array(n + 2 * pad);
    for (let i = 0; i < pad; i++) y[i] = 2 * x[0] - x[pad - i];
    for (let i = 0; i < n; i++) y[pad + i] = x[i];
    for (let i = 0; i < pad; i++) y[pad + n + i] = 2 * x[n - 1] - x[n - 2 - i];
    sosfiltInPlace(sos, y); y.reverse();
    sosfiltInPlace(sos, y); y.reverse();
    return y.subarray(pad, pad + n);
  }

  /* ---------- indicateurs qEEG ---------- */
  /* DSP par époques de ep secondes (fenêtre de Hann) :
     S(f) = 2·|X(f)|² / (FS · Σ w²), en µV²/Hz ; renvoie { f, t, S (nT × nF à plat), nT, nF } */
  function spectrogram(x, ep = 2) {
    const L = Math.round(ep * FS), nT = Math.floor(x.length / L), nF = L / 2 + 1;
    const w = new Float64Array(L); let sw = 0;
    for (let i = 0; i < L; i++) { w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (L - 1)); sw += w[i] * w[i]; }
    const S = new Float32Array(nT * nF), re = new Float64Array(L), im = new Float64Array(L);
    for (let e = 0; e < nT; e++) {
      const m = mean(x, e * L, (e + 1) * L);
      for (let i = 0; i < L; i++) { re[i] = (x[e * L + i] - m) * w[i]; im[i] = 0; }
      fft(re, im, false);
      for (let k = 0; k < nF; k++) {
        let p = (re[k] * re[k] + im[k] * im[k]) / (FS * sw);
        if (k > 0 && k < nF - 1) p *= 2;
        S[e * nF + k] = p;
      }
    }
    const f = new Float64Array(nF); for (let k = 0; k < nF; k++) f[k] = k * FS / L;
    const t = new Float64Array(nT); for (let e = 0; e < nT; e++) t[e] = e * ep;
    return { f, t, S, nT, nF, ep };
  }
  function hemiSpectrogram(sig, side, channels, ep = 2) {
    const chs = channels.filter(([, s]) => s === side).map(([c]) => c);
    let out = null;
    for (const ch of chs) {
      const sp = spectrogram(sig[ch], ep);
      if (!out) out = sp; else for (let i = 0; i < out.S.length; i++) out.S[i] += sp.S[i];
    }
    for (let i = 0; i < out.S.length; i++) out.S[i] /= chs.length;
    return out;
  }
  /* puissance de bande P = Σ S(f)·Δf sur [fa, fb[ pour chaque époque */
  function bandPower(sp, fa, fb) {
    const df = sp.f[1] - sp.f[0], out = new Float64Array(sp.nT);
    for (let e = 0; e < sp.nT; e++) {
      let s = 0;
      for (let k = 0; k < sp.nF; k++) if (sp.f[k] >= fa && sp.f[k] < fb) s += sp.S[e * sp.nF + k];
      out[e] = s * df;
    }
    return out;
  }

  /* aEEG : filtre 2–15 Hz, redressement, enveloppe (moyenne glissante de |y| sur 0,5 s, × 2),
     puis marges basse / haute (5e et 95e percentiles) par colonne de colS secondes */
  function aeeg(x, colS = 15) {
    const y = sosfiltfilt(SOS_AEEG, x);
    const ab = new Float64Array(y.length);
    for (let i = 0; i < y.length; i++) ab[i] = Math.abs(y[i]);
    const env = movingAvgSame(ab, Math.round(0.5 * FS));
    const dec = FS / 4, ne = Math.ceil(env.length / dec);
    const e4 = new Float64Array(ne);
    for (let i = 0; i < ne; i++) e4[i] = 2 * env[i * dec];
    const k = 4 * colS, m = Math.floor(ne / k);
    const t = new Float64Array(m), lo = new Float64Array(m), hi = new Float64Array(m);
    for (let c = 0; c < m; c++) {
      const col = e4.slice(c * k, (c + 1) * k).sort();
      t[c] = c * colS; lo[c] = percentileSorted(col, 5); hi[c] = percentileSorted(col, 95);
    }
    return { t, lo, hi, colS };
  }
  /* échelle semi-logarithmique de l'aEEG : linéaire 0–10 µV, logarithmique au-delà */
  const slog = (v) => (v <= 10 ? v / 10 : 1 + Math.log10(Math.max(v, 10) / 10));

  /* ratio de suppression : % de sous-fenêtres de subS secondes dont l'amplitude
     crête-à-crête est < thr (µV), par fenêtre de winS secondes */
  function suppressionRatio(x, winS = 60, subS = 0.5, thr = 10) {
    const L = Math.round(subS * FS), n = Math.floor(x.length / L);
    const supp = new Uint8Array(n);
    for (let j = 0; j < n; j++) {
      let mx = -Infinity, mn = Infinity;
      for (let i = j * L; i < (j + 1) * L; i++) { if (x[i] > mx) mx = x[i]; if (x[i] < mn) mn = x[i]; }
      supp[j] = (mx - mn) < thr ? 1 : 0;
    }
    const k = Math.max(1, Math.round(winS / subS)), m = Math.floor(n / k);
    const t = new Float64Array(m), sr = new Float64Array(m);
    for (let c = 0; c < m; c++) {
      let s = 0; for (let j = c * k; j < (c + 1) * k; j++) s += supp[j];
      t[c] = c * winS; sr[c] = 100 * s / k;
    }
    return { t, sr };
  }

  G.DSP = {
    FS, makeRng, newSeed, fft, nextPow2, mean, std, median, percentileSorted, movingAvgSame,
    shaped, pink, band, emg, slowEnv, taper, SOS_AEEG, sosfiltfilt,
    spectrogram, hemiSpectrogram, bandPower, aeeg, slog, suppressionRatio,
  };
})(window);
