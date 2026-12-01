"""
Générateur d'EEG SYNTHÉTIQUE pour figures pédagogiques (crises, artefacts, burst-suppression, aEEG).

Ce n'est pas un modèle physiologique validé : il produit des signaux dont l'aspect visuel et
spectral ressemble aux situations décrites en réanimation. Unités : temps t en s, fréquence f en Hz,
signal x en µV, densité spectrale de puissance S en µV²/Hz, fréquence d'échantillonnage FS en Hz.
"""
import numpy as np
from scipy import signal

FS = 128.0                                   # Hz
CHANNELS = [("F3-C3", "G"), ("C3-P3", "G"), ("F4-C4", "D"), ("C4-P4", "D")]
SOS_AEEG = signal.butter(4, [2.0, 15.0], btype="band", fs=FS, output="sos")


# ------------------------------------------------------------------ bruits de base
def _shape(n, rng, gain):
    f = np.fft.rfftfreq(n, 1 / FS)
    X = rng.standard_normal(f.size) + 1j * rng.standard_normal(f.size)
    x = np.fft.irfft(X * gain(f), n)
    s = x.std()
    return (x / s if s > 0 else x).astype(np.float64)


def pink(n, rng, alpha=1.6, fmin=0.5):
    """Bruit en 1/f^alpha (DSP), normalisé à un écart-type de 1."""
    return _shape(n, rng, lambda f: np.where(f > 0, np.maximum(f, fmin) ** (-alpha / 2), 0.0))


def band(n, rng, f0, bw):
    """Bruit à bande étroite centré sur f0 (Hz), largeur bw (Hz)."""
    return _shape(n, rng, lambda f: np.exp(-0.5 * ((f - f0) / bw) ** 2))


def emg(n, rng):
    """Activité musculaire : bruit 20–60 Hz débordant jusqu'à ~12 Hz."""
    return _shape(n, rng, lambda f: np.clip((f - 12) / 10, 0, 1) * np.exp(-np.maximum(f - 45, 0) / 15))


def slow_env(n, rng, tau_s=90.0, sigma=0.15):
    """Enveloppe log-normale lente (processus AR(1) à 1 Hz, interpolé)."""
    m = int(n / FS) + 2
    phi = np.exp(-1 / tau_s)
    z = rng.standard_normal(m) * sigma * np.sqrt(1 - phi ** 2)
    e = np.zeros(m)
    for k in range(1, m):
        e[k] = phi * e[k - 1] + z[k]
    return np.exp(np.interp(np.arange(n) / FS, np.arange(m), e))


def taper(n, ramp):
    w = np.ones(n)
    r = min(int(ramp), n // 2)
    if r > 0:
        h = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, r))
        w[:r] = h; w[-r:] = h[::-1]
    return w


# ------------------------------------------------------------------ enregistrement
class Record:
    """Enregistrement 4 voies (2 par hémisphère) : fond + évènements ajoutés."""

    def __init__(self, dur_s, seed, rms=16.0, w_theta=0.5, w_alpha=0.25, w_beta=0.2, bw_alpha=1.5):
        self.rng = rng = np.random.default_rng(seed)
        self.n = n = int(dur_s * FS)
        self.t = np.arange(n) / FS
        shared = pink(n, rng)
        hemi = {s: pink(n, rng) for s in "GD"}
        th = {s: band(n, rng, 6.0, 2.0) for s in "GD"}
        al = {s: band(n, rng, 9.5, bw_alpha) for s in "GD"}
        be = {s: band(n, rng, 16.0, 3.0) for s in "GD"}
        self.bg = {}
        for ch, s in CHANNELS:
            x = (0.45 * shared + 0.55 * hemi[s] + 0.5 * pink(n, rng)
                 + w_theta * th[s] + w_alpha * al[s] + w_beta * be[s])
            self.bg[ch] = x / x.std()
        env = slow_env(n, rng)
        self.gain = {s: rms * env.copy() for s in "GD"}
        self.add = {ch: np.zeros(n) for ch, _ in CHANNELS}
        self.events = []

    # ---- crise focale avec propagation controlatérale atténuée
    def seizure(self, t0, D, side="G", f_start=7.0, f_end=2.5, A1=150.0, spread_delay=15.0,
                spread_gain=0.35, post_tau=240.0, post_depth=0.8, lvf=6.0, label="crise"):
        rng = self.rng
        nD = int(D * FS); n0 = int(t0 * FS)
        tt = np.arange(nD) / FS
        sig = np.zeros(nD)
        m1 = tt < lvf
        sig[m1] = (8 + 25 * tt[m1] / lvf) * np.sin(2 * np.pi * 16 * tt[m1] + rng.uniform(0, 2 * np.pi))
        m2 = ~m1
        tau = (tt[m2] - lvf) / max(D - lvf, 1e-6)
        f = f_start + (f_end - f_start) * tau ** 0.8
        # variabilité cycle à cycle (~10 %) : étale les harmoniques comme sur un vrai tracé
        jit = np.convolve(rng.standard_normal(f.size), np.ones(int(0.4 * FS)) / int(0.4 * FS), mode="same")
        f = f * (1 + 0.10 * jit / (jit.std() + 1e-9))
        ph_c = 2 * np.pi * np.cumsum(f) / FS
        ph = np.mod(ph_c, 2 * np.pi)
        cyc = np.floor(ph_c / (2 * np.pi)).astype(int)
        cyc_amp = 1 + 0.2 * rng.standard_normal(cyc.max() + 2)
        wave = np.exp(-((ph - 0.6) / 0.22) ** 2) - 0.55 * np.exp(-((ph - 2.9) / 0.9) ** 2)
        wave = wave - wave.mean()
        wave /= np.abs(wave).max()
        amp = (35 + (A1 - 35) * np.minimum(1, tau / 0.5)) * cyc_amp[cyc]
        sig[m2] = amp * wave
        sig *= taper(nD, 0.3 * FS)
        for k, (ch, s) in enumerate(CHANNELS):
            g = 1.0 if s == side else spread_gain
            d = 0 if s == side else int(spread_delay * FS)
            gch = 1.0 if k % 2 == 0 else 0.8
            seg = sig[: max(nD - d, 0)]
            self.add[ch][n0 + d: n0 + d + seg.size] += g * gch * seg
        # dépression post-critique (fond atténué puis récupération exponentielle)
        n1 = n0 + nD
        tp = (np.arange(self.n - n1)) / FS
        for s in "GD":
            depth = post_depth if s == side else post_depth * 0.6
            self.gain[s][n1:] *= 1 - depth * np.exp(-tp / post_tau)
            self.gain[s][n0:n1] *= 0.5            # fond masqué pendant la crise
        self.events.append(dict(kind=label, t0=t0, D=D, side=side, A1=A1))

    # ---- mâchonnement / morsure de sonde : bouffées EMG rythmiques + potentiel lent
    def chewing(self, t0, D, rate=1.6, amp=70.0):
        rng = self.rng
        nD = int(D * FS); n0 = int(t0 * FS)
        tt = np.arange(nD) / FS
        ph = np.mod(2 * np.pi * rate * tt, 2 * np.pi)
        bursts = np.exp(-((ph - np.pi) / 0.6) ** 2)
        slow = 25 * np.sin(2 * np.pi * rate * tt)
        for ch, s in CHANNELS:
            e = emg(nD, rng)
            self.add[ch][n0:n0 + nD] += (amp * bursts * e + slow) * taper(nD, 0.5 * FS)
        self.events.append(dict(kind="mâchonnement", t0=t0, D=D))

    # ---- soins / mouvement : grandes ondes lentes + EMG, tous canaux
    def movement(self, t0, D, amp=150.0):
        rng = self.rng
        nD = int(D * FS); n0 = int(t0 * FS)
        common = band(nD, rng, 0.6, 0.6)
        for ch, s in CHANNELS:
            x = amp * (0.7 * common + 0.3 * band(nD, rng, 0.8, 0.8)) + 40 * emg(nD, rng) * (rng.random() * 0.5 + 0.5)
            self.add[ch][n0:n0 + nD] += x * taper(nD, 2 * FS)
        self.events.append(dict(kind="soins", t0=t0, D=D))

    # ---- électrode défectueuse sur un hémisphère
    def electrode(self, t0, D, side="D", amp=220.0):
        rng = self.rng
        nD = int(D * FS); n0 = int(t0 * FS)
        for ch, s in CHANNELS:
            if s == side:
                x = amp * pink(nD, rng, alpha=2.6, fmin=0.1)
                self.add[ch][n0:n0 + nD] += x
        self.events.append(dict(kind="électrode", t0=t0, D=D, side=side))

    # ---- bolus de sédation : plus de delta, fuseaux rapides ~13 Hz, symétrique
    def bolus(self, t0, rise=120.0, decay=1500.0, d_amp=45.0, b_amp=12.0):
        rng = self.rng
        n0 = int(t0 * FS)
        tt = (np.arange(self.n - n0)) / FS
        envb = (1 - np.exp(-tt / rise)) * np.exp(-tt / decay)
        dl = band(self.n - n0, rng, 1.2, 0.6)
        sp = band(self.n - n0, rng, 13.0, 1.0)
        for ch, s in CHANNELS:
            self.add[ch][n0:] += envb * (d_amp * dl + b_amp * sp)
        for s in "GD":
            self.gain[s][n0:] *= 1 - 0.35 * envb       # atténuation de l'alpha/thêta de fond
        self.events.append(dict(kind="bolus", t0=t0))

    def signals(self):
        return {ch: self.bg[ch] * self.gain[s] + self.add[ch] for ch, s in CHANNELS}


# ------------------------------------------------------------------ burst-suppression
def burst_suppression(dur_s, seed, p_supp, burst_amp=3.0, identical=False, rms=16.0):
    """p_supp(t) : fraction de temps supprimé visée (0–0,99), fonction du temps en s.
    Renvoie x (µV) monovoie."""
    rng = np.random.default_rng(seed)
    n = int(dur_s * FS)
    cont = rms * pink(n, rng, alpha=1.4) * slow_env(n, rng)
    floor = 1.5 * pink(n, rng, alpha=1.0)
    mask = np.ones(n)                    # 1 = activité, 0 = suppression
    gainb = np.ones(n)
    tmpl = None
    t = 0.0
    while t < dur_s:
        p = float(p_supp(t))
        if p < 0.03:
            t += 1.0
            continue
        b = rng.uniform(1.0, 2.5) if not identical else 1.6
        ibi = b * p / (1 - p) * rng.uniform(0.6, 1.4)
        i0, i1 = int(t * FS), int((t + b) * FS)
        j1 = int((t + b + ibi) * FS)
        mask[i1:min(j1, n)] = 0
        gainb[i0:min(i1, n)] = burst_amp if p > 0.3 else 1 + (burst_amp - 1) * p / 0.3
        t += b + ibi
    # lissage des transitions (~0,1 s)
    k = np.ones(int(0.1 * FS)) / int(0.1 * FS)
    mask = np.convolve(mask, k, mode="same")
    gainb = np.convolve(gainb, k, mode="same")
    x = cont * mask * gainb + floor
    if identical:
        # bouffées identiques : on remplace chaque bouffée par un même gabarit
        L = int(1.6 * FS)
        tmpl = rng.standard_normal(L)
        tmpl = np.convolve(tmpl, np.hanning(9) / np.hanning(9).sum(), mode="same")
        tmpl = 60 * tmpl / np.abs(tmpl).max() * taper(L, 0.15 * FS)
        on = np.where(np.diff((mask > 0.5).astype(int)) == 1)[0]
        x = floor.copy()
        for i in on:
            seg = tmpl[: max(0, min(L, n - i))]
            x[i:i + seg.size] += seg
    return x


# ------------------------------------------------------------------ indicateurs
def spectrogram(x, ep=2.0):
    """DSP par époques de ep secondes (fenêtre de Hann) : renvoie f (Hz), t (s), S (µV²/Hz)."""
    L = int(ep * FS); n = len(x) // L
    seg = x[: n * L].reshape(n, L)
    seg = seg - seg.mean(1, keepdims=True)
    w = np.hanning(L)
    X = np.fft.rfft(seg * w, axis=1)
    S = np.abs(X) ** 2 / (FS * np.sum(w ** 2))
    S[:, 1:-1] *= 2
    return np.fft.rfftfreq(L, 1 / FS), np.arange(n) * ep, S


def hemi_spectrogram(sig, side, ep=2.0):
    chs = [ch for ch, s in CHANNELS if s == side]
    out = None
    for ch in chs:
        f, t, S = spectrogram(sig[ch], ep)
        out = S if out is None else out + S
    return f, t, out / len(chs)


def aeeg(x, col_s=15):
    """aEEG : filtre 2–15 Hz, redressement, enveloppe (moyenne glissante de |y| sur 0,5 s, ×2),
    puis marges basse/haute (5e et 95e percentiles) par colonne de col_s secondes.
    Renvoie t (s), bas, haut (µV)."""
    y = signal.sosfiltfilt(SOS_AEEG, x)
    w = int(0.5 * FS)
    env = 2 * np.convolve(np.abs(y), np.ones(w) / w, mode="same")
    env = env[:: int(FS / 4)]                       # 4 valeurs par seconde
    k = 4 * col_s; m = len(env) // k
    cols = env[: m * k].reshape(m, k)
    return np.arange(m) * col_s, np.percentile(cols, 5, axis=1), np.percentile(cols, 95, axis=1)


def slog(v):
    """Échelle semi-logarithmique de l'aEEG : linéaire 0–10 µV, logarithmique au-delà."""
    v = np.asarray(v, dtype=float)
    return np.where(v <= 10, v / 10, 1 + np.log10(np.maximum(v, 10) / 10))


def suppression_ratio(x, win_s=60.0, sub_s=0.5, thr=10.0):
    """% de sous-fenêtres de sub_s secondes dont l'amplitude crête-à-crête < thr (µV), par fenêtre de win_s."""
    L = int(sub_s * FS); n = len(x) // L
    seg = x[: n * L].reshape(n, L)
    supp = (seg.max(1) - seg.min(1)) < thr
    k = int(win_s / sub_s); m = n // k
    return np.arange(m) * win_s, 100 * supp[: m * k].reshape(m, k).mean(1)
