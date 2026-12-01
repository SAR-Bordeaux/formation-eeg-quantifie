#!/usr/bin/env python3
"""Figures pédagogiques à partir d'EEG SYNTHÉTIQUE (eeg_synth.py).
e* : module épilepsie du guide Persyst (très simple) ; c* : cours qEEG.
Usage : python3 figures_eeg.py <dossier>"""
import os, sys, json
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
import warnings; warnings.filterwarnings("ignore")
import eeg_synth as es

OUT = sys.argv[1] if len(sys.argv) > 1 else "fig"
os.makedirs(OUT, exist_ok=True)
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 15, "axes.labelsize": 15,
    "xtick.labelsize": 13, "ytick.labelsize": 13, "axes.linewidth": 1.0,
    "axes.spines.top": False, "axes.spines.right": False, "savefig.dpi": 200,
    "legend.fontsize": 14,
})
BLUE, RED, ORANGE, INK, GREY, GREEN, PURPLE = "#1f4e9c", "#c0392b", "#e69f00", "#1b2a41", "#8d99ae", "#0e9f8e", "#6a3d9a"
ACC = "#ff6b35"
RES = {}
VMIN, VMAX = -12, 22                     # dB re 1 µV²/Hz


def save(fig, name, tag="SIMULATION"):
    fig.text(0.995, 0.005, tag, ha="right", va="bottom", fontsize=10, color=GREY, fontweight="bold")
    fig.savefig(os.path.join(OUT, name), bbox_inches="tight", facecolor="white")
    plt.close(fig)


def minutes_axis(ax, t0, t1, step=5, unit="min"):
    ticks = np.arange(np.ceil(t0 / (step * 60)) * step * 60, t1 + 1, step * 60)
    ax.set_xticks(ticks)
    ax.set_xticklabels([f"{int(x // 60)}" for x in ticks])
    ax.set_xlim(t0, t1)
    ax.set_xlabel("Temps (min)")


def hours_axis(ax, t0, t1, step_h=1):
    ticks = np.arange(np.ceil(t0 / (step_h * 3600)) * step_h * 3600, t1 + 1, step_h * 3600)
    ax.set_xticks(ticks); ax.set_xticklabels([f"{int(x // 3600)} h" for x in ticks]); ax.set_xlim(t0, t1)


def spectro(ax, sig, side, t0=None, t1=None, label=None, smooth=3, ylab=True):
    f, t, S = es.hemi_spectrogram(sig, side)
    if smooth > 1:
        k = np.ones(smooth) / smooth
        S = np.apply_along_axis(lambda c: np.convolve(c, k, mode="same"), 0, S)
    m = (f >= 0.5) & (f <= 20)
    img = 10 * np.log10(S[:, m] + 1e-3)
    q = ax.pcolormesh(t, f[m], img.T, cmap="turbo", vmin=VMIN, vmax=VMAX, shading="auto", rasterized=True)
    ax.set_ylim(0.5, 20); ax.set_yticks([1, 10, 20])
    if ylab:
        ax.set_ylabel("Hz")
    if label:
        ax.text(0.006, 0.93, label, transform=ax.transAxes, va="top", fontsize=14, fontweight="bold",
                bbox=dict(fc="white", ec="none", alpha=0.85, pad=2))
    if t0 is not None:
        ax.set_xlim(t0, t1)
    return q


def aeeg_band(ax, sig, ch, color, label=None, alpha=0.85):
    t, lo, hi = es.aeeg(sig[ch])
    ax.fill_between(t, es.slog(lo), es.slog(hi), color=color, alpha=alpha, lw=0, step="mid")
    ax.set_ylim(0, 2.3)
    ticks = [0, 5, 10, 25, 50, 100, 200]
    ax.set_yticks(es.slog(ticks)); ax.set_yticklabels([str(v) for v in ticks])
    ax.set_ylabel("µV")
    ax.axhline(1.0, color=GREY, lw=0.6, ls=":")
    if label:
        ax.text(0.006, 0.93, label, transform=ax.transAxes, va="top", fontsize=14, fontweight="bold", color=color,
                bbox=dict(fc="white", ec="none", alpha=0.85, pad=2))
    return t, lo, hi


def raw(ax, sig, t0, dur, chans=None, spacing=160, scale_bar=True, lw=0.9, color=INK):
    chans = chans or [c for c, _ in es.CHANNELS]
    i0, i1 = int(t0 * es.FS), int((t0 + dur) * es.FS)
    tt = np.arange(i1 - i0) / es.FS
    for k, ch in enumerate(chans):
        y = sig[ch][i0:i1] if isinstance(sig, dict) else sig[i0:i1]
        ax.plot(tt, y - k * spacing, color=color, lw=lw)
    ax.set_yticks([-k * spacing for k in range(len(chans))]); ax.set_yticklabels(chans)
    ax.set_xlim(0, dur); ax.set_ylim(-(len(chans) - 0.4) * spacing, 0.7 * spacing)
    for s in ("left", "bottom"):
        ax.spines[s].set_visible(False)
    ax.tick_params(axis="y", length=0); ax.set_xticks([])
    if scale_bar:
        ax.set_ylim(-(len(chans) + 0.5) * spacing, 0.7 * spacing)
        x0 = dur - 1.3; y0 = -(len(chans) - 0.1) * spacing - 100
        ax.plot([x0, x0 + 1], [y0, y0], color="k", lw=2); ax.plot([x0, x0], [y0, y0 + 100], color="k", lw=2)
        ax.text(x0 + 0.5, y0 - 0.12 * spacing, "1 s", ha="center", va="top", fontsize=11)
        ax.text(x0 - 0.08, y0 + 50, "100 µV", ha="right", va="center", fontsize=11)


def label_top(ax, x, text, color=INK, level=0, fs=15):
    ax.annotate(text, xy=(x, 1.0), xycoords=("data", "axes fraction"), xytext=(0, 4 + 20 * level),
                textcoords="offset points", ha="center", va="bottom", fontsize=fs, fontweight="bold", color=color)


def badge_at(ax, x, y, text, coords=("data", "axes fraction"), fs=15):
    ax.annotate(text, xy=(x, y), xycoords=coords, ha="center", va="center", fontsize=fs, fontweight="bold",
                color="white", bbox=dict(boxstyle="circle,pad=0.3", fc=ACC, ec="white", lw=1.5))


# ======================================================================= ÉPILEPSIE (guide)
def e_records():
    R1 = es.Record(1800, 5)
    R1.seizure(480, 100, A1=180); R1.seizure(1260, 85, A1=170)
    return R1


def fig_e1_flamme(R1):
    sig = R1.signals()
    fig, axs = plt.subplots(2, 1, figsize=(11, 4.6), sharex=True)
    q = spectro(axs[0], sig, "G", label="Gauche")
    spectro(axs[1], sig, "D", label="Droite")
    for ev in R1.events:
        label_top(axs[0], ev["t0"] + ev["D"] / 2, "CRISE", color=RED)
    cb = fig.colorbar(q, ax=axs, fraction=0.025, pad=0.01, ticks=[VMIN, VMAX])
    cb.ax.set_yticklabels(["faible", "fort"])
    minutes_axis(axs[1], 0, 1800)
    save(fig, "e1_flamme.png")


def fig_e2_aeeg(R1):
    sig = R1.signals()
    fig, axs = plt.subplots(2, 1, figsize=(11, 4.6), sharex=True)
    t, lo, hi = aeeg_band(axs[0], sig, "F3-C3", BLUE, "Gauche")
    aeeg_band(axs[1], sig, "F4-C4", RED, "Droite")
    for ev in R1.events:
        label_top(axs[0], ev["t0"] + ev["D"] / 2, "CRISE", color=RED)
    e = R1.events[0]
    axs[0].annotate("après : la bande\ns'effondre", xy=(e["t0"] + e["D"] + 120, es.slog(6)), xytext=(e["t0"] + e["D"] + 420, es.slog(3)),
                    fontsize=13, color=INK, arrowprops=dict(arrowstyle="-|>", color=INK, lw=1.5), va="center")
    minutes_axis(axs[1], 0, 1800)
    save(fig, "e2_aeeg.png")
    m_bg = t < 450; m_sz = (t > e["t0"] + 20) & (t < e["t0"] + e["D"] - 5); m_post = (t > e["t0"] + e["D"] + 30) & (t < e["t0"] + e["D"] + 200)
    RES["aeeg_G"] = dict(fond=[round(float(np.median(lo[m_bg])), 1), round(float(np.median(hi[m_bg])), 1)],
                         crise=[round(float(np.median(lo[m_sz])), 1), round(float(np.median(hi[m_sz])), 1)],
                         post=[round(float(np.median(lo[m_post])), 1), round(float(np.median(hi[m_post])), 1)])


def fig_e3_detection():
    R = es.Record(2400, 9)
    R.seizure(300, 90, A1=180)                                   # vraie crise, détectée
    R.chewing(840, 70)                                            # artefact, faux positif
    R.seizure(1440, 30, A1=90, spread_gain=0.1, post_depth=0.3)  # crise courte focale, ratée
    R.seizure(1920, 80, A1=170)                                   # vraie crise, détectée
    sig = R.signals()
    t = np.arange(0, 2400, 2.0)
    p = 0.05 + 0.04 * np.abs(np.sin(t / 97.0))
    def bump(t0, t1, h):
        return h * np.clip((t - t0) / 15, 0, 1) * np.clip((t1 - t) / 15, 0, 1)
    p = np.maximum.reduce([p, bump(320, 410, 0.95), bump(860, 920, 0.88), bump(1446, 1472, 0.35), bump(1940, 2005, 0.93)])
    fig, axs = plt.subplots(2, 1, figsize=(11, 4.6), sharex=True, gridspec_kw=dict(height_ratios=[0.8, 1.4]))
    ax = axs[0]
    ax.plot(t, p, color="k", lw=1.2)
    det = p > 0.6
    ax.fill_between(t, 0, 1, where=det, color=RED, lw=0, step="mid")
    ax.set_ylim(0, 1.05); ax.set_yticks([0, 1]); ax.set_ylabel("Détection")
    spectro(axs[1], sig, "G", label="Spectrogramme gauche")
    for x, txt, c, lv in ((355, "✓ crise", GREEN, 0), (880, "✗ artefact", RED, 0), (1452, "crise ratée", ORANGE, 0), (1960, "✓ crise", GREEN, 0)):
        label_top(ax, x, txt, color=c, level=lv, fs=14)
    minutes_axis(axs[1], 0, 2400)
    save(fig, "e3_detection.png")


def fig_e4_brut():
    R = es.Record(400, 21)
    R.seizure(60, 90, A1=180)
    R.chewing(250, 60)
    sig = R.signals()
    fig, axs = plt.subplots(1, 2, figsize=(11, 4.4), sharey=True)
    raw(axs[0], sig, 60 + 40, 6, spacing=200)
    raw(axs[1], sig, 250 + 20, 6, spacing=200)
    axs[0].set_title("CRISE", fontsize=18, fontweight="bold", color=RED, loc="left")
    axs[1].set_title("ARTEFACT (mâchonnement)", fontsize=18, fontweight="bold", color=GREY, loc="left")
    save(fig, "e4_brut.png")


def fig_e5_etat_de_mal():
    rng = np.random.default_rng(3)
    R = es.Record(7200, 17)
    t = 300.0; onsets = []
    while t < 4400:
        D = rng.uniform(80, 100)
        R.seizure(t, D, A1=rng.uniform(160, 190), post_tau=150, post_depth=0.6)
        onsets.append((t, D))
        t += D + rng.uniform(140, 230)
    sig = R.signals()
    fig, axs = plt.subplots(2, 1, figsize=(11, 4.8), sharex=True)
    spectro(axs[0], sig, "G", label="Spectrogramme gauche", smooth=5)
    aeeg_band(axs[1], sig, "F3-C3", BLUE, "aEEG gauche")
    ttt = 4700
    for ax in axs:
        ax.axvline(ttt, color=GREEN, lw=3, ls="--")
    axs[0].annotate("traitement", xy=(ttt, 1.0), xycoords=("data", "axes fraction"), xytext=(8, 4),
                    textcoords="offset points", ha="left", va="bottom", fontsize=15, fontweight="bold", color=GREEN)
    axs[0].annotate("", xy=(onsets[0][0], 1.08), xytext=(onsets[-1][0] + onsets[-1][1], 1.08), xycoords=("data", "axes fraction"),
                    arrowprops=dict(arrowstyle="<->", lw=2, color=RED), annotation_clip=False)
    axs[0].text((onsets[0][0] + onsets[-1][0]) / 2, 1.12, "crises qui se répètent", transform=axs[0].get_xaxis_transform(),
                ha="center", va="bottom", fontsize=15, fontweight="bold", color=RED)
    hours_axis(axs[1], 0, 7200)
    axs[1].set_xlabel("Temps")
    save(fig, "e5_etat_de_mal.png")
    # charge critique sur la première heure de crises
    w0 = onsets[0][0]; w1 = w0 + 3600
    burden = sum(max(0, min(t0 + D, w1) - max(t0, w0)) for t0, D in onsets) / 3600
    RES["etat_de_mal"] = dict(n_crises=len(onsets), charge_1h_pct=round(100 * burden, 1),
                              duree_moy_s=round(float(np.mean([D for _, D in onsets])), 0))


# ======================================================================= COURS qEEG
def fig_c1_fft():
    R = es.Record(60, 31, w_theta=0.4, w_alpha=1.3, w_beta=0.3, rms=20)
    x = R.signals()["C3-P3"]
    fig, axs = plt.subplots(1, 2, figsize=(11, 4.0), gridspec_kw=dict(width_ratios=[1.1, 1]))
    i0 = int(10 * es.FS); L = int(4 * es.FS)
    tt = np.arange(L) / es.FS
    axs[0].plot(tt, x[i0:i0 + L], color=INK, lw=1)
    axs[0].set_xlabel("Temps t (s)"); axs[0].set_ylabel("x(t) (µV)")
    axs[0].axvspan(0, 2, color="#ffe08a", alpha=0.35, lw=0)
    axs[0].text(1, axs[0].get_ylim()[1] * 0.92, "1 époque = 2 s", ha="center", fontsize=12, fontweight="bold")
    f, t, S = es.spectrogram(x, ep=2.0)
    Sm = S.mean(0)
    m = (f >= 0.5) & (f <= 30)
    ax = axs[1]
    bands = [(0.5, 4, "δ", "#f4cccc"), (4, 8, "θ", "#fce5cd"), (8, 13, "α", "#cfe2f3"), (13, 30, "β", "#d9ead3")]
    for a, b, n, c in bands:
        ax.axvspan(a, b, color=c, alpha=0.8, lw=0)
        ax.text((a + b) / 2, 0.92, n, transform=ax.get_xaxis_transform(), ha="center", fontsize=18, fontweight="bold")
    ax.semilogy(f[m], Sm[m], color=INK, lw=2.2)
    ax.set_xlim(0.5, 30); ax.set_xlabel("Fréquence f (Hz)"); ax.set_ylabel("S(f) (µV²/Hz)")
    save(fig, "c1_fft.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c2_lecture():
    R = es.Record(3600, 13)
    R.seizure(600, 100, A1=180)
    R.movement(1680, 300)
    R.bolus(2520)
    sig = R.signals()
    fig, ax = plt.subplots(figsize=(11, 3.8))
    q = spectro(ax, sig, "G", smooth=3)
    ax.set_ylabel("Fréquence (Hz)")
    cb = fig.colorbar(q, ax=ax, fraction=0.025, pad=0.01)
    cb.set_label("Puissance (dB)")
    for x, n in ((650, "A"), (1830, "B"), (2800, "C")):
        badge_at(ax, x, 1.1, n)
    minutes_axis(ax, 0, 3600, step=10)
    save(fig, "c2_spectro_lecture.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c3_aeeg_pipeline():
    R = es.Record(1800, 7)
    R.seizure(900, 90, A1=180)
    x = R.signals()["F3-C3"]
    from scipy import signal as ss
    y = ss.sosfiltfilt(es.SOS_AEEG, x)
    w = int(0.5 * es.FS)
    env = 2 * np.convolve(np.abs(y), np.ones(w) / w, mode="same")
    fig = plt.figure(figsize=(11, 6.2))
    gs = fig.add_gridspec(4, 1, height_ratios=[1, 1, 1, 1.6], hspace=0.9)
    i0 = int(300 * es.FS); L = int(8 * es.FS); tt = np.arange(L) / es.FS
    titles = ["1. EEG brut", "2. Filtre 2–15 Hz", "3. Redressement |y| et enveloppe"]
    for k, (title, z) in enumerate(zip(titles, (x, y, np.abs(y)))):
        ax = fig.add_subplot(gs[k])
        ax.plot(tt, z[i0:i0 + L], color=INK, lw=0.9)
        if k == 2:
            ax.plot(tt, env[i0:i0 + L] / 2, color=ACC, lw=2.2)
        ax.set_xlim(0, 8); ax.set_yticks([]); ax.set_xticks([])
        ax.spines["left"].set_visible(False)
        ax.set_title(title, loc="left", fontsize=14, fontweight="bold", pad=3)
    ax.set_xticks([0, 2, 4, 6, 8]); ax.set_xticklabels(["0", "2", "4", "6", "8 s"])
    ax = fig.add_subplot(gs[3])
    aeeg_band(ax, R.signals(), "F3-C3", BLUE)
    tk = [0, 10, 50, 100]
    ax.set_yticks(es.slog(tk)); ax.set_yticklabels([str(v) for v in tk])
    ax.set_title("4. Compression : 1 colonne = 15 s, échelle semi-log (30 min affichées)", loc="left", fontsize=14, fontweight="bold", pad=3)
    minutes_axis(ax, 0, 1800)
    save(fig, "c3_aeeg_pipeline.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c4_aeeg_patterns():
    pats = []
    R = es.Record(1200, 41); pats.append(("Continu", R.signals()["F3-C3"]))
    pats.append(("Discontinu", es.burst_suppression(1200, 42, lambda t: 0.25, burst_amp=1.6)))
    pats.append(("Burst-suppression", es.burst_suppression(1200, 43, lambda t: 0.8, burst_amp=3.0)))
    rng = np.random.default_rng(44)
    pats.append(("Inactif", 1.2 * es.pink(int(1200 * es.FS), rng, alpha=1.0)))
    R = es.Record(1200, 45)
    for t0 in (120, 470, 820):
        R.seizure(t0, 90, A1=180, post_tau=120, post_depth=0.6)
    pats.append(("Crises", R.signals()["F3-C3"]))
    fig, axs = plt.subplots(1, 5, figsize=(11, 3.6), sharey=True)
    for ax, (name, x) in zip(axs, pats):
        t, lo, hi = es.aeeg(x)
        ax.fill_between(t, es.slog(lo), es.slog(hi), color=BLUE, lw=0, step="mid")
        ax.axhline(es.slog(5), color=GREY, lw=0.6, ls=":"); ax.axhline(es.slog(10), color=GREY, lw=0.6, ls=":")
        ax.set_ylim(0, 2.3); ax.set_xticks([]); ax.set_xlim(0, 1200)
        ax.set_title(name, fontsize=14, fontweight="bold")
        RES.setdefault("aeeg_patterns", {})[name] = [round(float(np.median(lo)), 1), round(float(np.median(hi)), 1)]
    ticks = [0, 5, 10, 25, 50, 100, 200]
    axs[0].set_yticks(es.slog(ticks)); axs[0].set_yticklabels([str(v) for v in ticks]); axs[0].set_ylabel("µV")
    fig.text(0.5, 0.0, "20 min par panneau", ha="center", fontsize=12, color=GREY)
    save(fig, "c4_aeeg_patterns.png", tag="SIGNAL SYNTHÉTIQUE")


def _periodic(n, rate, shape_fn, rng, jitter=0.03):
    x = np.zeros(n); t = 0.2
    while t < n / es.FS:
        i = int(t * es.FS)
        w = shape_fn()
        x[i:i + w.size] += w[: max(0, min(w.size, n - i))]
        t += (1 / rate) * (1 + jitter * rng.standard_normal())
    return x


def fig_c5_iic():
    rng = np.random.default_rng(51)
    dur = 10.0; n = int(dur * es.FS)
    tt = np.arange(int(0.6 * es.FS)) / es.FS
    sharp = lambda: 110 * (np.exp(-((tt - 0.05) / 0.025) ** 2) - 0.45 * np.exp(-((tt - 0.22) / 0.09) ** 2))
    tri = lambda: 90 * (-0.35 * np.exp(-((tt - 0.04) / 0.03) ** 2) + np.exp(-((tt - 0.12) / 0.04) ** 2) - 0.5 * np.exp(-((tt - 0.3) / 0.08) ** 2))
    panels = {}
    def bg(seed):
        R = es.Record(dur, seed, rms=10); return R.signals()
    s = bg(52); lpd = _periodic(n, 1.0, sharp, rng)
    for ch, side in es.CHANNELS:
        if side == "G": s[ch] += lpd * (1 if ch == "F3-C3" else 0.7)
    panels["LPD : décharges périodiques\nlatéralisées (~1 Hz)"] = s
    s = bg(53); gpd = _periodic(n, 1.5, tri, rng)
    for ch, side in es.CHANNELS: s[ch] += gpd
    panels["GPD : décharges périodiques\ngénéralisées (~1,5 Hz)"] = s
    s = bg(54); ph = 2 * np.pi * 1.6 * np.arange(n) / es.FS
    for ch, side in es.CHANNELS:
        if side == "G": s[ch] += 70 * np.sin(ph + (0 if ch == "F3-C3" else 0.4))
    panels["LRDA : activité delta rythmique\nlatéralisée (~1,6 Hz)"] = s
    R = es.Record(40, 55, rms=10); R.seizure(0.5, 39, A1=170, f_start=4.5, f_end=3.0, lvf=1.0, spread_gain=0.25)
    s = R.signals(); s = {ch: v[int(18 * es.FS): int(28 * es.FS)] for ch, v in s.items()}
    panels["CRISE : > 2,5 Hz ≥ 10 s\nou évolution nette"] = s
    fig, axs = plt.subplots(2, 2, figsize=(11, 5.6))
    for ax, (name, s), c in zip(axs.ravel(), panels.items(), (INK, INK, INK, RED)):
        raw(ax, s, 0, dur, spacing=170, lw=0.8)
        ax.set_title(name, loc="left", fontsize=13, fontweight="bold", color=c)
    plt.tight_layout()
    save(fig, "c5_iic.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c6_bs():
    def p_of_t(t):
        h = t / 3600
        if h < 1: return 0.0
        if h < 1.5: return 0.75 * (h - 1) / 0.5
        if h < 6: return 0.75
        if h < 7: return 0.75 * (7 - h)
        return 0.0
    x = es.burst_suppression(8 * 3600, 61, p_of_t, burst_amp=3.0)
    t, sr = es.suppression_ratio(x)
    fig = plt.figure(figsize=(11, 5.0))
    gs = fig.add_gridspec(2, 1, height_ratios=[1, 1.2], hspace=0.45)
    ax = fig.add_subplot(gs[0])
    i0 = int(3.5 * 3600 * es.FS); L = int(20 * es.FS); tt = np.arange(L) / es.FS
    ax.axhspan(-5, 5, color="#cfe2f3", lw=0)
    ax.plot(tt, x[i0:i0 + L], color=INK, lw=0.8)
    ax.set_xlim(0, 20); ax.set_ylim(-120, 120); ax.set_ylabel("µV"); ax.set_xlabel("Temps (s)")
    ax.set_title("EEG brut à 3 h 30 : bouffées séparées par des suppressions (< 10 µV, bande bleue)", loc="left", fontsize=13, fontweight="bold")
    ax = fig.add_subplot(gs[1])
    ax.plot(t, sr, color=PURPLE, lw=2)
    ax.set_ylim(0, 100); ax.set_ylabel("Suppression (%)")
    hours_axis(ax, 0, 8 * 3600); ax.set_xlabel("Temps")
    for x0, txt in ((1.0 * 3600, "induction"), (3.75 * 3600, "plateau"), (6.5 * 3600, "sevrage")):
        ax.text(x0, 92, txt, ha="center", fontsize=13, fontweight="bold", color=INK)
    ax.axhspan(50, 99, color="#e8def8", alpha=0.6, lw=0)
    ax.text(8 * 3600 - 300, 55, "burst-suppression\n(50–99 % supprimé)", ha="right", va="bottom", fontsize=12, color=PURPLE)
    save(fig, "c6_bs.png", tag="SIGNAL SYNTHÉTIQUE")
    m = (t > 2.5 * 3600) & (t < 5.5 * 3600)
    RES["bs_plateau_sr"] = round(float(np.median(sr[m])), 0)


def fig_c7_postacr():
    R = es.Record(30, 71, w_alpha=0.8, rms=18); xc = R.signals()["C3-P3"]
    rng = np.random.default_rng(72); xs = 1.5 * es.pink(int(30 * es.FS), rng, alpha=1.0)
    xb = es.burst_suppression(30, 73, lambda t: 0.72, identical=True)
    fig, axs = plt.subplots(3, 1, figsize=(11, 5.0), sharex=True)
    rows = [("Continu, variable", xc, GREEN), ("Suppression < 10 µV : hautement malin", xs, RED),
            ("Burst-suppression (50–99 % supprimé) : hautement malin", xb, RED)]
    L = int(20 * es.FS); tt = np.arange(L) / es.FS
    for ax, (name, x, c) in zip(axs, rows):
        ax.axhspan(-5, 5, color="#cfe2f3", lw=0)
        ax.plot(tt, x[:L], color=INK, lw=0.8)
        ax.set_ylim(-90, 90); ax.set_yticks([-50, 0, 50]); ax.set_ylabel("µV")
        ax.set_title(name, loc="left", fontsize=14, fontweight="bold", color=c, pad=3)
    axs[-1].set_xlabel("Temps (s)"); axs[-1].set_xlim(0, 20)
    save(fig, "c7_postacr.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c8_artefacts():
    specs = [("Muscle (EMG)", "emg"), ("Soins / mouvement", "mov"), ("Électrode droite", "elec"), ("Bolus de sédation", "bolus")]
    fig = plt.figure(figsize=(11, 6.0))
    outer = fig.add_gridspec(2, 2, hspace=0.38, wspace=0.12)
    for j, (name, kind) in enumerate(specs):
        R = es.Record(1200, 80 + j)
        if kind == "emg":
            n0, n1 = int(400 * es.FS), int(900 * es.FS)
            for ch, s in es.CHANNELS:
                R.add[ch][n0:n1] += 35 * es.emg(n1 - n0, R.rng) * es.taper(n1 - n0, 20 * es.FS)
        elif kind == "mov":
            R.movement(500, 240)
        elif kind == "elec":
            R.electrode(450, 420, side="D")
        else:
            R.bolus(400)
        sig = R.signals()
        inner = outer[j // 2, j % 2].subgridspec(2, 1, hspace=0.08)
        a0 = fig.add_subplot(inner[0]); a1 = fig.add_subplot(inner[1], sharex=a0)
        spectro(a0, sig, "G", label="G", ylab=(j % 2 == 0))
        spectro(a1, sig, "D", label="D", ylab=(j % 2 == 0))
        a0.set_title(name, loc="left", fontsize=14, fontweight="bold", pad=4)
        a0.tick_params(labelbottom=False)
        a1.set_xticks([0, 600, 1200]); a1.set_xticklabels(["0", "10", "20 min"])
    save(fig, "c8_artefacts.png", tag="SIGNAL SYNTHÉTIQUE")


def fig_c9_crises(R1):
    sig = R1.signals()
    fig, axs = plt.subplots(3, 1, figsize=(11, 5.4), sharex=True, gridspec_kw=dict(height_ratios=[1, 1, 1.1]))
    spectro(axs[0], sig, "G", label="Spectrogramme G")
    spectro(axs[1], sig, "D", label="Spectrogramme D")
    aeeg_band(axs[2], sig, "F4-C4", RED, alpha=0.55)
    aeeg_band(axs[2], sig, "F3-C3", BLUE, alpha=0.75)
    axs[2].text(0.995, 0.93, "aEEG G (bleu) / D (rouge)", transform=axs[2].transAxes, ha="right", va="top", fontsize=13,
                fontweight="bold", color=INK, bbox=dict(fc="white", ec="none", alpha=0.85, pad=2))
    e = R1.events[0]
    badge_at(axs[0], e["t0"] - 60, 1.12, "1")
    badge_at(axs[0], e["t0"] + e["D"] * 0.75, 1.12, "2")
    badge_at(axs[0], e["t0"] + e["D"] + 150, 1.12, "3")
    badge_at(axs[2], e["t0"] - 90, 0.86, "4", coords=("data", "axes fraction"))
    minutes_axis(axs[2], 0, 1800)
    save(fig, "c9_crises.png", tag="SIGNAL SYNTHÉTIQUE")


if __name__ == "__main__":
    R1 = e_records()
    fig_e1_flamme(R1); fig_e2_aeeg(R1); fig_e3_detection(); fig_e4_brut(); fig_e5_etat_de_mal()
    fig_c1_fft(); fig_c2_lecture(); fig_c3_aeeg_pipeline(); fig_c4_aeeg_patterns(); fig_c5_iic()
    fig_c6_bs(); fig_c7_postacr(); fig_c8_artefacts(); fig_c9_crises(R1)
    json.dump(RES, open(os.path.join(OUT, "resultats_eeg.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(RES, ensure_ascii=False))
