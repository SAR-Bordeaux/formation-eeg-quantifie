/* =====================================================================
   exercises.js — exercices générés aléatoirement + QCM + correction
   Chaque type d'exercice expose build(seed, env) qui fabrique un cas :
   { context, questions[], debrief, reveal() } et dessine ses figures.
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP, S = G.SYNTH, T = G.TRENDS, V = G.VIEWS, P = G.PLOT, C = P.C;

  /* ---------------------------------------------------------------- outils */
  const fmtS = (s) => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m ? `${m} min${r ? " " + String(r).padStart(2, "0") + " s" : ""}` : `${r} s`; };
  const fmtMinClock = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}`;
  const sideTxt = (s) => (s === "G" ? "gauche" : s === "D" ? "droit" : s);
  const sideTxtF = (s) => (s === "G" ? "gauche" : s === "D" ? "droite" : s);
  const pct = (v) => `${Math.round(100 * v)} %`;
  function mcq(text, correct, distractors, rng, o = {}) {
    const k = o.n || 4;
    const ds = rng.shuffle(distractors.filter((d) => d !== correct)).slice(0, k - 1);
    const opts = (o.keepOrder ? [correct, ...ds].sort((a, b) => o.keepOrder.indexOf(a) - o.keepOrder.indexOf(b)) : rng.shuffle([correct, ...ds]))
      .map((t) => ({ t, ok: t === correct }));
    return { kind: "mcq", text, options: opts, explain: o.explain || "" };
  }
  const patient = (rng) => `${rng.pick(["Patiente", "Patient"])} de ${rng.int(28, 78)} ans`;

  /* ================================================================
     1. SPECTROGRAMME : « Que montre ce spectrogramme ? »
     ================================================================ */
  const SPEC_KINDS = {
    crise: {
      label: "Crise électrographique",
      why: (c) => `Début <b>brutal</b>, « <b>flamme</b> » large bande dont la fréquence <b>décroît</b> (≈ 7 → 2,5 Hz), nettement prédominante à <b>${sideTxtF(c.side)}</b> (l'autre côté ne reçoit qu'une propagation atténuée), puis <b>assombrissement</b> (dépression post-critique). Sur l'aEEG, les deux marges montent d'un coup puis s'effondrent.`,
      action: "Cliquer pour vérifier l'EEG brut, regarder le patient et appeler le médecin",
    },
    "mâchonnement": {
      label: "Artefact de mâchonnement / morsure de sonde",
      why: () => `Bloc <b>bref</b> et <b>symétrique</b> (G = D), toutes fréquences, <b>sans pente</b> : la fréquence ne décroît pas et il n'y a <b>pas d'assombrissement</b> après. Sur le brut : bouffées hérissées très rapides (EMG), rythmiques, sur toutes les voies, synchrones d'un geste.`,
      action: "Regarder le patient (mâchonne-t-il ? sonde ?), vérifier le brut et annoter",
    },
    soins: {
      label: "Soins / mobilisation",
      why: () => `Bloc rouge sombre en <b>très basse fréquence</b> (< 2 Hz), <b>des deux côtés en même temps</b>, de quelques minutes, sans évolution de fréquence ni dépression après : grandes ondes lentes de mouvement.`,
      action: "Annoter « soins » (heure, type de soin) dans ProFusion",
    },
    bolus: {
      label: "Bolus / titration de sédation",
      why: () => `Changement <b>diffus et symétrique</b>, <b>durable</b> : apparition d'une bande <b>β vers 13 Hz</b> (fuseaux) et d'un excès de <b>delta</b>, avec baisse du fond α/θ. Aucune valeur localisatrice.`,
      action: "Annoter l'heure du bolus ou de la titration ; pas d'alarme",
    },
    "électrode": {
      label: "Électrode défectueuse",
      why: (c) => `<b>Un seul côté</b> (${sideTxt(c.side)}), toutes fréquences, <b>début et fin nets</b>, valeurs aberrantes en très basse fréquence ; l'autre côté est strictement normal et il n'y a ni pente de fréquence ni dépression après.`,
      action: "Vérifier l'électrode (impédance, gel, fixation) et la reprendre",
    },
    muscle: {
      label: "Artefact musculaire (EMG)",
      why: () => `Hausse des <b>hautes fréquences</b> (> 12–15 Hz) des deux côtés, « en plateau », sans évolution de fréquence ni dépression après. Fréquent lors d'un réveil, de frissons, d'une agitation.`,
      action: "Regarder le patient (réveil, frissons, agitation) et lire les tendances avec prudence sur cette période",
    },
    rien: {
      label: "Pas d'événement notable",
      why: () => `Fond stable et symétrique, sans flamme, sans bloc ni bande nouvelle : les petites variations de couleur sont la variabilité normale du tracé.`,
      action: "Continuer la surveillance habituelle",
    },
  };
  const WRONG_ACTION = ["Augmenter la sédation sans prévenir", "Ignorer : les tendances ne sont pas fiables", "Débrancher puis rebrancher l'EEG"];

  function buildSpectro(seed, env) {
    const rng = D.makeRng(seed);
    const kind = rng.pick(["crise", "crise", "crise", "mâchonnement", "soins", "bolus", "électrode", "muscle", "rien"]);
    const dur = 1800, R = new S.Record(dur, seed + 1, { rms: rng.uniform(13, 19), wAlpha: rng.uniform(0.2, 0.6) });
    const c = { kind, side: rng.pick(["G", "D"]), events: [] };
    if (kind === "crise") {
      const t0 = rng.uniform(300, 900), Dd = rng.uniform(70, 120);
      R.seizure(t0, Dd, { side: c.side, A1: rng.uniform(150, 190) });
      c.events.push([t0, Dd]);
      const t2 = t0 + Dd + rng.uniform(380, 650);
      if (rng.chance(0.5) && t2 + 110 < dur - 60) { const D2 = rng.uniform(70, 100); R.seizure(t2, D2, { side: c.side, A1: rng.uniform(150, 180) }); c.events.push([t2, D2]); }
    } else if (kind === "mâchonnement") { const t0 = rng.uniform(400, 1300), Dd = rng.uniform(50, 100); R.chewing(t0, Dd, rng.uniform(1.3, 2.0)); c.events.push([t0, Dd]); }
    else if (kind === "soins") { const t0 = rng.uniform(300, 1200), Dd = rng.uniform(150, 300); R.movement(t0, Dd); c.events.push([t0, Dd]); }
    else if (kind === "bolus") { const t0 = rng.uniform(400, 900); R.bolus(t0); c.events.push([t0, dur - t0]); }
    else if (kind === "électrode") { const t0 = rng.uniform(300, 900), Dd = rng.uniform(300, 600); R.electrode(t0, Dd, c.side); c.events.push([t0, Dd]); }
    else if (kind === "muscle") { const t0 = rng.uniform(300, 900), Dd = rng.uniform(300, 600); R.muscle(t0, Dd, rng.uniform(30, 45)); c.events.push([t0, Dd]); }
    const sig = R.signals();
    const fig = V.spectroFig(env.figBox, sig, { colorbar: true, onClick: env.onClick });
    const K = SPEC_KINDS[kind];
    const labels = Object.values(SPEC_KINDS).map((k) => k.label);
    const qs = [mcq("Quelle est l'interprétation la plus probable ?", K.label, labels, rng, { n: 5, explain: K.why(c) })];
    if (kind === "crise" || kind === "électrode")
      qs.push({
        kind: "mcq", text: kind === "crise" ? "De quel côté la crise prédomine-t-elle ?" : "Quel côté est touché ?",
        options: [{ t: "Gauche", ok: c.side === "G" }, { t: "Droite", ok: c.side === "D" }, { t: "Les deux de façon symétrique", ok: false }],
        explain: kind === "crise" ? `La flamme est la plus intense à ${sideTxtF(c.side)} ; de l'autre côté on ne voit qu'une propagation atténuée et retardée. Comparer toujours G et D.` : `Seul le côté ${sideTxt(c.side)} est touché, avec des bords nets : c'est l'électrode, pas le cerveau.`,
      });
    if (kind === "crise") {
      const [t0, Dd] = c.events[0];
      qs.push({
        kind: "click", fig, text: "Cliquez sur le spectrogramme ou l'aEEG au <b>début</b> de la (première) crise.",
        check: (v) => v >= t0 - 45 && v <= t0 + 0.35 * Dd,
        truth: (api, Pp) => { for (const p of Pp.rows) api.vline(p, t0, C.green, { lw: 2.5 }); },
        explain: `La crise commence à ${fmtMinClock(t0)} (début brutal de la flamme) ; tolérance acceptée : −45 s à +${Math.round(0.35 * Dd)} s.`,
      });
    }
    qs.push(mcq("Que faites-vous ?", K.action, [...Object.values(SPEC_KINDS).map((k) => k.action), ...WRONG_ACTION], rng, {
      n: 4, explain: kind === "crise" ? "Flamme brutale qui penche = crise jusqu'à preuve du contraire : clic → EEG brut, examen du patient, appel du médecin. Pas de convulsion ≠ pas de crise." : "Le qEEG trie, l'EEG brut et le patient tranchent : identifier la cause, l'annoter, et ne pas déclencher d'alarme inutile.",
    }));
    return {
      context: `${patient(rng)}, coma en neuro-réanimation, EEG continu 4 voies (F3-C3, C3-P3, F4-C4, C4-P4). Vous relisez les <b>30 dernières minutes</b> dans Persyst.`,
      questions: qs,
      debrief: `<p><b>${K.label}.</b> ${K.why(c)}</p>`,
      reveal(box) {
        const col = kind === "crise" ? C.red : kind === "rien" ? C.grey : C.acc;
        fig.setOverlay(V.eventsOverlay(fig, c.events.map(([a, d]) => ({ span: true, t0: a, t1: a + d, color: col, label: kind === "crise" ? "CRISE" : K.label.split(" ")[0] }))));
        const tr = c.events.length ? c.events[0][0] + Math.min(c.events[0][1] * 0.55, 200) : rng.uniform(300, 1500);
        const h = document.createElement("div"); h.className = "debrief-fig";
        h.innerHTML = `<p class="small">Le réflexe : <b>repérer → cliquer → vérifier l'EEG brut</b>. Voici 8 s de tracé brut à ${fmtMinClock(tr)} :</p>`;
        box.appendChild(h);
        V.rawFig(h, sig, tr, 8, { spacing: 200 });
      },
    };
  }

  /* ================================================================
     2. EEG BRUT : crise, continuum ictal-interictal ou artefact ?
     ================================================================ */
  const RAW_KINDS = {
    crise: { label: "Crise électrographique", lat: true, why: (i) => `Décharges pointues <b>rythmiques à ≈ ${i.rate.toFixed(1)} Hz</b> (> 2,5 Hz), d'<b>un seul côté</b> (${sideTxt(i.side)}), de grande amplitude, qui persistent et évoluent : critère ACNS de crise électrographique.` },
    LPD: { label: "LPD : décharges périodiques latéralisées", lat: true, why: (i) => `Décharges <b>pointues</b> qui reviennent à <b>intervalle quasi régulier</b> (≈ ${i.rate.toFixed(1)} Hz), séparées par du fond, d'<b>un seul côté</b> (${sideTxt(i.side)}).` },
    GPD: { label: "GPD : décharges périodiques généralisées", lat: false, why: (i) => `Décharges (aspect triphasique) <b>périodiques</b> à ≈ ${i.rate.toFixed(1)} Hz, <b>synchrones sur toutes les voies</b>, des deux côtés.` },
    LRDA: { label: "LRDA : activité delta rythmique latéralisée", lat: true, why: (i) => `Ondes <b>delta sinusoïdales rythmiques</b> (≈ ${i.rate.toFixed(1)} Hz), <b>sans pointes</b> ni intervalle entre elles, d'un seul côté (${sideTxt(i.side)}). Selon l'ACNS 2021, une LRDA n'entre dans le continuum ictal-interictal que si > 1 Hz avec modificateur « + » ou fluctuation.` },
    "mâchonnement": { label: "Artefact de mâchonnement", lat: false, why: () => `Bouffées <b>hérissées très rapides</b> (EMG) rythmiques, sur <b>toutes les voies</b> à la fois, avec un potentiel lent : artefact lié à un geste. Regarder le patient.` },
    muscle: { label: "Artefact musculaire (EMG)", lat: false, why: () => `Activité <b>très rapide, hérissée et continue</b> sur toutes les voies, qui masque le fond : artefact musculaire (réveil, frissons, agitation).` },
    "électrode": { label: "Artefact d'électrode", lat: true, why: (i) => `Déflexions <b>brusques et isolées</b> en <b>opposition de phase</b> sur les deux dérivations qui partagent l'électrode ${i.side === "G" ? "C3 (F3-C3 et C3-P3)" : "C4 (F4-C4 et C4-P4)"}, absentes ailleurs : aucun champ électrique cérébral cohérent → « pop » d'électrode.` },
    normal: { label: "Tracé de fond sans anomalie", lat: false, why: () => `Activité de fond <b>continue et symétrique</b>, sans grapho-élément pathologique.` },
  };
  function buildRaw(seed, env) {
    const rng = D.makeRng(seed);
    const kind = rng.pick(["crise", "crise", "LPD", "LPD", "GPD", "LRDA", "mâchonnement", "muscle", "électrode", "normal"]);
    const side = rng.pick(["G", "D"]);
    const o = { side };
    if (kind === "LPD") o.rate = rng.uniform(1.05, 2.0);
    if (kind === "GPD") o.rate = rng.uniform(1.1, 2.2);
    const { sig, info } = S.iicPattern(kind, seed + 7, o);
    const fig = V.rawFig(env.figBox, sig, 0, 10, { spacing: 170, lw: 0.85 });
    const K = RAW_KINDS[kind];
    const qs = [mcq("Comment décrivez-vous ce tracé ?", K.label, Object.values(RAW_KINDS).map((k) => k.label), rng, { n: 5, explain: K.why(info) })];
    if (K.lat) qs.push({
      kind: "mcq", text: "De quel côté ?", explain: `Comparez les deux voies du haut (F3-C3, C3-P3 : hémisphère gauche) et les deux du bas (F4-C4, C4-P4 : droit). Ici : <b>${sideTxt(info.side)}</b>.`,
      options: [{ t: "Gauche", ok: info.side === "G" }, { t: "Droite", ok: info.side === "D" }, { t: "Bilatéral et symétrique", ok: false }],
    });
    if (["crise", "LPD", "GPD"].includes(kind)) {
      const ok = kind === "crise" ? "Crise électrographique" : "Continuum ictal-interictal : « crise possible », à discuter en équipe";
      qs.push(mcq("Selon la terminologie ACNS 2021, ce motif (présent depuis plusieurs minutes) correspond à :", ok,
        ["Crise électrographique", "Continuum ictal-interictal : « crise possible », à discuter en équipe", "Ni crise ni continuum : motif sans signification", "Artefact"], rng, {
          n: 4, keepOrder: ["Crise électrographique", "Continuum ictal-interictal : « crise possible », à discuter en équipe", "Ni crise ni continuum : motif sans signification", "Artefact"],
          explain: kind === "crise" ? `Décharges > 2,5 Hz pendant ≥ 10 s (ou évolution nette pendant ≥ 10 s) = <b>crise électrographique</b>. Si ≥ 10 min d'affilée ou ≥ 20 % d'une heure : état de mal électrographique.` :
            `Décharges périodiques à ${info.rate.toFixed(1)} Hz : entre 1 et 2,5 Hz, sans atteindre le critère de crise (> 2,5 Hz) → <b>continuum ictal-interictal</b> (IIC). Discussion en équipe, éventuellement épreuve thérapeutique.`,
        }));
    }
    return {
      context: `${patient(rng)}, trouble de conscience inexpliqué. Le motif ci-dessous (10 s, montage bipolaire 4 voies) est présent <b>depuis plusieurs minutes</b>.`,
      questions: qs,
      debrief: `<p><b>${K.label}.</b> ${K.why(info)}</p>`,
      reveal() {},
    };
  }

  /* ================================================================
     3. aEEG : quel aspect ?
     ================================================================ */
  const AE_KINDS = {
    continu: { label: "Continu", why: "Marge inférieure > 5 µV, marge supérieure 10–50 µV, bande étroite et stable : fond continu (normal ou sédation légère)." },
    discontinu: { label: "Discontinu", why: "Marge inférieure <b>variable, < 5 µV</b>, bande large : fond discontinu (sédation, encéphalopathie)." },
    bs: { label: "Burst-suppression", why: "Marge inférieure <b>très basse (≈ 0–2 µV)</b> et bouffées > 25 µV : bande très large et haute → burst-suppression (coma profond, anesthésie)." },
    inactif: { label: "Inactif", why: "Les deux marges <b>< 5 µV</b>, bande étroite et basse : tracé inactif, suppression sévère (vérifier d'abord la technique : électrodes, gain)." },
    crises: { label: "Crises", why: "<b>Élévations brutales des deux marges</b> en arches, suivies d'une chute (dépression post-critique) : crises récurrentes." },
  };
  const LO_BINS = [["< 2 µV", 0, 2], ["2–5 µV", 2, 5], ["5–10 µV", 5, 10], ["> 10 µV", 10, 1e9]];
  function buildAeeg(seed, env) {
    const rng = D.makeRng(seed);
    const kind = rng.pick(Object.keys(AE_KINDS));
    let x;
    const dur = 1200;
    if (kind === "continu") x = new S.Record(dur, seed + 1, { rms: rng.uniform(14, 22) }).signals()["F3-C3"];
    else if (kind === "discontinu") x = S.burstSuppression(dur, seed + 2, () => rng.uniform(0.22, 0.3), { burstAmp: 1.6 });
    else if (kind === "bs") { const p = rng.uniform(0.7, 0.88); x = S.burstSuppression(dur, seed + 3, () => p, { burstAmp: rng.uniform(2.6, 3.4) }); }
    else if (kind === "inactif") x = S.suppressed(dur, seed + 4, rng.uniform(1.0, 1.4));
    else {
      const R = new S.Record(dur, seed + 5); let t = rng.uniform(60, 160);
      while (t < dur - 150) { const Dd = rng.uniform(70, 110); R.seizure(t, Dd, { A1: rng.uniform(150, 190), postTau: 120, postDepth: 0.6 }); t += Dd + rng.uniform(200, 330); }
      x = R.signals()["F3-C3"];
    }
    const fig = V.aeegFig(env.figBox, x, { label: "aEEG (F3-C3)", caption: "20 minutes d'aEEG, échelle semi-logarithmique (linéaire 0–10 µV, logarithmique au-delà)." });
    const K = AE_KINDS[kind];
    const loMed = D.median(fig.ae.lo);
    const qs = [mcq("Quel est l'aspect de cet aEEG ?", K.label, Object.values(AE_KINDS).map((k) => k.label), rng, { n: 5, keepOrder: Object.values(AE_KINDS).map((k) => k.label), explain: K.why })];
    if (kind !== "crises") {
      const bin = LO_BINS.find(([, a, b]) => loMed >= a && loMed < b);
      const near = [2, 5, 10].some((v) => Math.abs(loMed - v) / v < 0.12);
      if (!near) qs.push({
        kind: "mcq", text: "Où se situe (en médiane) la marge inférieure ?", options: LO_BINS.map(([t]) => ({ t, ok: t === bin[0] })),
        explain: `Marge inférieure médiane calculée : <b>${loMed.toFixed(1)} µV</b>. Attention à l'échelle : linéaire de 0 à 10 µV, logarithmique au-dessus. La marge inférieure reflète le « fond » entre les ondes : c'est la plus informative.`,
      });
    }
    if (rng.chance(0.35)) qs.push(mcq("Quelle partie de la bande aEEG est la plus informative ?", "La marge inférieure (le fond entre les ondes)",
      ["La marge inférieure (le fond entre les ondes)", "La marge supérieure (les plus grandes ondes)", "La couleur de la bande", "La largeur seule"], rng, { explain: "La marge inférieure dit si le fond est continu (> 5 µV), discontinu ou supprimé ; la marge supérieure est très sensible aux artefacts et aux grandes ondes." }));
    return {
      context: `${patient(rng)} en neuro-réanimation. Voici 20 minutes d'aEEG sur une voie.`,
      questions: qs,
      debrief: `<p><b>${K.label}.</b> ${K.why}</p><table class="tbl"><tr><th>Aspect</th><th>Critère visuel</th><th>Contexte</th></tr>
        <tr><td>Continu</td><td>marge inf. > 5 µV, sup. 10–50 µV</td><td>fond normal ou sédation légère</td></tr>
        <tr><td>Discontinu</td><td>marge inf. variable < 5 µV</td><td>sédation, encéphalopathie</td></tr>
        <tr><td>Burst-suppression</td><td>marge inf. ≈ 0–2 µV, bouffées > 25 µV</td><td>coma profond, anesthésie</td></tr>
        <tr><td>Inactif</td><td>< 5 µV</td><td>suppression sévère</td></tr>
        <tr><td>Crises</td><td>élévation brutale des 2 marges</td><td>puis dépression post-critique</td></tr></table>`,
      reveal() {},
    };
  }

  /* ================================================================
     4. ÉTAT DE MAL : charge critique sur 1 h
     ================================================================ */
  const BURDEN_BINS = [["< 10 %", 0, 0.1], ["10–20 %", 0.1, 0.2], ["20–50 %", 0.2, 0.5], ["> 50 %", 0.5, 1.01]];
  const COUNT_BINS = [["Aucune", 0, 0], ["1", 1, 1], ["2 à 4", 2, 4], ["5 à 9", 5, 9], ["10 ou plus", 10, 99]];
  function planESE(rng) {
    const dur = 3600;
    for (let it = 0; it < 60; it++) {
      const sc = rng.pick(["cluster", "cluster", "sparse", "long", "single"]);
      const ev = [];
      if (sc === "cluster") {
        let t = rng.uniform(120, 500); const dm = rng.uniform(70, 120), gap = rng.uniform(70, 220);
        while (t + dm < dur - 60) { const Dd = dm * rng.uniform(0.85, 1.15); ev.push([t, Dd]); t += Dd + gap * rng.uniform(0.75, 1.3); }
      } else if (sc === "sparse") {
        const k = rng.int(2, 4); let t = rng.uniform(150, 400);
        for (let i = 0; i < k && t < dur - 200; i++) { const Dd = rng.uniform(60, 110); ev.push([t, Dd]); t += Dd + rng.uniform(380, 800); }
      } else if (sc === "long") { const Dd = rng.uniform(660, 900); ev.push([rng.uniform(400, dur - Dd - 400), Dd]); }
      else { const Dd = rng.uniform(70, 130); ev.push([rng.uniform(600, 2600), Dd]); }
      const burden = ev.reduce((a, [, d]) => a + d, 0) / dur, maxD = Math.max(0, ...ev.map(([, d]) => d));
      const nearB = [0.1, 0.2, 0.5].some((b) => Math.abs(burden - b) < 0.03);
      if (!nearB && (maxD < 540 || maxD > 640)) return { sc, ev, burden, maxD, dur };
    }
    return null;
  }
  function buildESE(seed, env) {
    const rng = D.makeRng(seed);
    const plan = planESE(rng), side = rng.pick(["G", "D"]);
    const R = new S.Record(plan.dur, seed + 11, { rms: rng.uniform(14, 18) });
    for (const [t0, Dd] of plan.ev) R.seizure(t0, Dd, { side, A1: rng.uniform(150, 190), postTau: 150, postDepth: 0.6, fEnd: Dd > 400 ? 2.0 : 2.5 });
    const sig = R.signals();
    const fig = V.spectroFig(env.figBox, sig, { smooth: 5, onClick: env.onClick });
    const n = plan.ev.length, ese = plan.maxD >= 600 || plan.burden >= 0.2;
    const cbin = COUNT_BINS.find(([, a, b]) => n >= a && n <= b)[0], bbin = BURDEN_BINS.find(([, a, b]) => plan.burden >= a && plan.burden < b)[0];
    const crit = plan.maxD >= 600 ? "Oui : une crise dure ≥ 10 min d'affilée" : plan.burden >= 0.2 ? "Oui : crises ≥ 20 % d'une période de 60 min" : "Non";
    const qs = [
      { kind: "mcq", text: "Combien de crises voyez-vous sur cette heure ?", options: COUNT_BINS.map(([t]) => ({ t, ok: t === cbin })), explain: `Il y a <b>${n} crise${n > 1 ? "s" : ""}</b> (chaque flamme qui penche, suivie d'un assombrissement). ${n >= 5 ? "Un « peigne de flammes » = crises qui se répètent." : ""}` },
      { kind: "mcq", text: "Quelle proportion de cette heure est passée en crise (charge critique) ?", options: BURDEN_BINS.map(([t]) => ({ t, ok: t === bbin })), explain: `Somme des durées : ${fmtS(plan.burden * 3600)} sur 60 min, soit <b>${pct(plan.burden)}</b>. Durée de la plus longue crise : ${fmtS(plan.maxD)}.` },
      {
        kind: "mcq", text: "Le critère d'état de mal électrographique (ACNS 2021) est-il rempli ?",
        options: ["Oui : une crise dure ≥ 10 min d'affilée", "Oui : crises ≥ 20 % d'une période de 60 min", "Oui : il y a au moins 3 crises", "Non"].map((t) => ({ t, ok: t === crit })),
        explain: `État de mal électrographique = crise <b>≥ 10 min d'affilée</b> ou crises totalisant <b>≥ 20 % d'une période de 60 min</b> (le nombre de crises n'est pas un critère). Ici : plus longue crise ${fmtS(plan.maxD)}, charge ${pct(plan.burden)} → <b>${ese ? "état de mal" : "pas d'état de mal (mais des crises)"}</b>.`,
      },
      mcq("Que faites-vous ?", ese ? "Appeler le médecin tout de suite : c'est une urgence" : "Prévenir rapidement le médecin : des crises sont à traiter",
        ese ? ["Appeler le médecin tout de suite : c'est une urgence", "Noter et en parler à la relève", "Rien : le patient ne convulse pas", "Attendre la relecture du neurophysiologiste demain"]
          : ["Prévenir rapidement le médecin : des crises sont à traiter", "Rien : moins de 20 %, ce n'est pas grave", "Rien : le patient ne convulse pas", "Attendre la relecture du neurophysiologiste demain"], rng, {
          explain: ese ? "Peigne de flammes ou crise prolongée → appeler TOUT DE SUITE. En réanimation, la plupart des crises sont non convulsives : seul l'EEG les voit." : "Toute crise se signale au médecin, même sous le seuil d'état de mal : pas de convulsion ≠ pas de crise.",
        }),
    ];
    return {
      context: `${patient(rng)}, ${rng.pick(["état de mal convulsif traité il y a 12 h", "hématome intraparenchymateux, trouble de conscience fluctuant", "méningo-encéphalite, coma"])}. Vous relisez la <b>dernière heure</b> (spectrogrammes et aEEG).`,
      questions: qs,
      debrief: `<p><b>${n} crise${n > 1 ? "s" : ""}, charge critique ${pct(plan.burden)}, plus longue crise ${fmtS(plan.maxD)} → ${ese ? "<span class='bad'>état de mal électrographique : urgence</span>" : "<span class='warn'>crises sans critère d'état de mal</span>"}.</b> Rappel ACNS 2021 : crise = décharges > 2,5 Hz ≥ 10 s ou évolution nette ≥ 10 s ; état de mal = ≥ 10 min d'affilée ou ≥ 20 % d'une heure.</p>`,
      reveal() {
        fig.setOverlay(V.eventsOverlay(fig, plan.ev.map(([a, d]) => ({ span: true, t0: a, t1: a + d, color: C.red, alpha: 0.22 }))));
      },
    };
  }

  /* ================================================================
     5. DÉTECTION AUTOMATIQUE : vrai positif, fausse alarme, crise ratée
     ================================================================ */
  const DET_ANS = { TP: "Vraie crise, détectée", FP: "Fausse alarme (artefact détecté)", FN: "Crise non détectée", TN: "Artefact non détecté : rien à signaler" };
  function buildDetect(seed, env) {
    const rng = D.makeRng(seed), dur = 2400;
    const pool = rng.shuffle(["TP", "FP", "FN", "TN", rng.pick(["TP", "FP", "FN"])]).slice(0, rng.int(3, 4));
    if (!pool.includes("TP") && !pool.includes("FN")) pool[0] = "TP";
    const R = new S.Record(dur, seed + 21, { rms: rng.uniform(14, 18) });
    const slots = [], k = pool.length, seg = (dur - 300) / k;
    const ev = pool.map((type, i) => {
      const t0 = 150 + i * seg + rng.uniform(40, seg - 200), side = rng.pick(["G", "D"]);
      let Dd, h;
      if (type === "TP") { Dd = rng.uniform(70, 110); R.seizure(t0, Dd, { side, A1: rng.uniform(160, 190) }); h = rng.uniform(0.85, 0.97); }
      else if (type === "FN") { Dd = rng.uniform(25, 40); R.seizure(t0, Dd, { side, A1: rng.uniform(80, 100), spreadGain: 0.1, postDepth: 0.3 }); h = rng.uniform(0.15, 0.4); }
      else if (type === "FP") { Dd = rng.uniform(50, 80); R.chewing(t0, Dd, rng.uniform(1.4, 1.9)); h = rng.uniform(0.75, 0.93); }
      else { Dd = rng.uniform(120, 220); R.movement(t0, Dd); h = rng.uniform(0.1, 0.35); }
      slots.push(t0);
      return { type, t0, D: Dd, side, h };
    });
    const tt = [], pp = [];
    const ph = rng.uniform(50, 120);
    for (let t = 0; t < dur; t += 2) {
      let p = 0.05 + 0.04 * Math.abs(Math.sin(t / ph));
      for (const e of ev) {
        const a = e.t0 + Math.min(15, e.D * 0.2), b = e.t0 + e.D;
        p = Math.max(p, e.h * Math.min(1, Math.max(0, (t - a) / 12)) * Math.min(1, Math.max(0, (b - t) / 12)));
      }
      tt.push(t); pp.push(p);
    }
    const sig = R.signals();
    const fig = V.spectroFig(env.figBox, sig, {
      aeeg: false, detect: { t: tt, p: pp }, onClick: env.onClick,
      draw: (ctx, W, H, api, Pp) => ev.forEach((e, i) => api.badge(Pp.detect.X(e.t0 + e.D / 2), Pp.detect.y - 13, String(i + 1))),
    });
    const qs = ev.map((e, i) => ({
      kind: "mcq", text: `Événement n° ${i + 1} : de quoi s'agit-il ?`,
      options: Object.values(DET_ANS).map((t) => ({ t, ok: t === DET_ANS[e.type] })),
      explain: {
        TP: `Barre rouge <b>et</b> flamme qui penche (${sideTxt(e.side)}), suivie d'un assombrissement : vraie crise. Clic → EEG brut pour confirmer.`,
        FP: "Barre rouge, mais le spectrogramme montre un bloc bref, symétrique, sans pente ni dépression après : artefact (mâchonnement). L'ordinateur propose, vous vérifiez.",
        FN: `Petite flamme courte, d'un seul côté (${sideTxt(e.side)}), sans barre rouge : crise brève et focale <b>manquée</b> par l'algorithme. Pas de barre ≠ pas de crise.`,
        TN: "Bloc de très basse fréquence bilatéral (soins/mouvement), non détecté : correct, rien à signaler (mais annoter les soins).",
      }[e.type],
    }));
    return {
      context: `${patient(rng)}, surveillance des crises. Persyst affiche en haut la <b>probabilité de crise</b> calculée par l'algorithme (barre rouge si elle dépasse le seuil) et, en dessous, les spectrogrammes. Quatre périodes ont attiré votre attention.`,
      questions: qs,
      debrief: `<p><b>Barre rouge → clic → EEG brut. Pas de barre ≠ pas de crise.</b> Le détecteur automatique (Persyst 14) a une sensibilité ≈ 78 % pour ≈ 1 faux positif par jour (Scheuer 2021) : il manque surtout les crises brèves, focales ou de faible amplitude.</p><div class="btnrow" id="det-raw"></div>`,
      reveal(box) {
        fig.setOverlay(V.eventsOverlay(fig, ev.map((e) => ({ span: true, t0: e.t0, t1: e.t0 + e.D, color: e.type === "TP" || e.type === "FN" ? C.red : C.grey, alpha: 0.2 }))));
        const row = box.querySelector("#det-raw"), holder = document.createElement("div");
        box.appendChild(holder);
        ev.forEach((e, i) => {
          const b = document.createElement("button"); b.className = "btn small"; b.textContent = `Brut de l'événement ${i + 1}`;
          b.onclick = () => { holder.innerHTML = ""; V.rawFig(holder, sig, e.t0 + Math.min(e.D * 0.5, 30), 8, { spacing: 200, title: `Événement ${i + 1} : ${DET_ANS[e.type]}` }); };
          row.appendChild(b);
        });
      },
    };
  }

  /* ================================================================
     6. ICR : ADR et RAV sur 14 jours
     ================================================================ */
  const ADR_ANS = {
    icr: "Décrochage d'un seul côté, durable : ICR suspectée",
    sedation: "Baisse des deux côtés, symétrique : cause globale (sédation, fièvre, métabolique…)",
    electrode: "Valeurs aberrantes brutales d'un seul côté : problème d'électrode",
    normal: "Courbes superposées qui fluctuent : rassurant",
  };
  function buildICR(seed, env) {
    const rng = D.makeRng(seed);
    const kind = rng.pick(["icr", "icr", "icr", "normal", "sedation", "electrode"]);
    const sc = T.adrScenario(seed + 31, kind, { spikes: kind === "icr" && rng.chance(0.35) });
    const m = sc.meta;
    const fig = V.adrFig(env.figBox, sc, { spikes: true, onClick: env.onClick, caption: "ADR = puissance α (8–13 Hz) / puissance δ (1–4 Hz), région antérieure, une valeur toutes les 10 min." });
    const center = kind === "icr" ? m.ti : kind === "normal" ? rng.uniform(5 * 24, 8 * 24) : m.ts;
    const r0 = Math.max(48, center - 48), r1 = Math.min(14 * 24, r0 + 96);
    const ravBox = document.createElement("div"); env.figBox.appendChild(ravBox);
    const rfig = V.ravFig(ravBox, sc, r0, r1, { caption: "RAV (variabilité relative de l'alpha) du même patient, zoom sur 4 jours." });
    const qs = [mcq("Que montre la tendance ADR ?", ADR_ANS[kind], Object.values(ADR_ANS), rng, {
      n: 4, keepOrder: Object.values(ADR_ANS),
      explain: {
        icr: `La courbe ${sideTxtF(m.side)} (${m.side === "G" ? "bleue" : "rouge"}) <b>décroche</b> de l'autre et reste basse <b>pendant des heures</b> : un seul côté + plusieurs heures = alerte.`,
        sedation: "Les deux courbes baissent <b>ensemble</b> et restent superposées : changement global (sédation, fièvre, hypercapnie, troubles métaboliques), sans valeur localisatrice.",
        electrode: `Un seul côté, mais <b>bords à pic</b> et valeurs <b>aberrantes</b> (${m.high ? "très hautes" : "proches de zéro"}), sans transition : technique (électrode), pas cerveau.`,
        normal: "Gauche = droite, les courbes se superposent et bougent (soins, éveil, jour/nuit) : cerveau vivant, rassurant.",
      }[kind],
    })];
    if (kind === "icr") {
      qs.push({ kind: "mcq", text: "Quel côté est concerné ?", options: [{ t: "Gauche", ok: m.side === "G" }, { t: "Droit", ok: m.side === "D" }, { t: "Les deux", ok: false }], explain: `Côté <b>${sideTxt(m.side)}</b> : c'est sa courbe qui s'écarte de la courbe controlatérale.` });
      qs.push({
        kind: "click", fig, text: "Cliquez sur la courbe ADR au moment où l'<b>alerte EEG</b> aurait dû être donnée (début du décrochage).",
        check: (v) => v >= m.ti - 6 && v <= m.ti + 14,
        truth: (api, Pp) => { api.vline(Pp.adr, m.ti + 1, C.orange, { lw: 2.5 }); },
        explain: `Le décrochage commence vers <b>${T.dayLabel(m.ti + 1)}</b> (tolérance −7 h / +13 h).`,
      });
      qs.push(mcq(`Sur la RAV du côté ${sideTxt(m.side)}, que voit-on pendant l'ischémie ?`, "Elle devient plate : perte de variabilité",
        ["Elle devient plate : perte de variabilité", "Elle oscille davantage", "Elle monte nettement", "Rien ne change"], rng, { explain: "Courbe plate = le cortex ne réagit plus : signe de souffrance. Du côté sain, la RAV continue d'osciller." }));
    }
    if (kind === "electrode") qs.push({ kind: "mcq", text: "Quel côté est concerné ?", options: [{ t: "Gauche", ok: m.side === "G" }, { t: "Droit", ok: m.side === "D" }, { t: "Les deux", ok: false }], explain: `Côté ${sideTxt(m.side)}.` });
    const act = {
      icr: "Vérifier EEG brut, électrodes et soins, puis appeler le médecin (Doppler, imagerie de perfusion, examen)",
      sedation: "Corréler aux traitements et à la clinique (sédation, température…) ; pas d'alerte ICR",
      electrode: "Vérifier et reprendre l'électrode ; ne pas interpréter la période",
      normal: "Continuer la surveillance",
    }[kind];
    qs.push(mcq("Quelle conduite ?", act, [
      "Vérifier EEG brut, électrodes et soins, puis appeler le médecin (Doppler, imagerie de perfusion, examen)",
      "Corréler aux traitements et à la clinique (sédation, température…) ; pas d'alerte ICR",
      "Vérifier et reprendre l'électrode ; ne pas interpréter la période", "Continuer la surveillance", "Attendre le déficit clinique pour agir"], rng, {
      n: 4, explain: kind === "icr" ? "L'EEG oriente (alarme ≈ 2 j avant le déficit en médiane, Rosenthal 2018) ; le Doppler, l'imagerie de perfusion et la clinique confirment. Si 1 côté + plusieurs heures + vérifié → appeler." : "Avant toute alerte : un seul côté ? plusieurs heures ? vérifié sur le brut, les électrodes et les soins ?",
    }));
    return {
      context: `${patient(rng)}, <b>HSA grave</b> (anévrisme ${rng.pick(["de la communicante antérieure", "sylvien gauche", "sylvien droit", "carotido-ophtalmique"])} embolisé à J0), EEG continu depuis J1. Vous relisez les tendances <b>J1–J14</b>.`,
      questions: qs,
      debrief: kind === "icr"
        ? `<p><b>ICR ${sideTxtF(m.side)}</b> : décrochage de l'ADR à ${T.dayLabel(m.ti + 1)}, déficit clinique à ${T.dayLabel(m.td)} → <b>${Math.round(m.td - m.ti - 1)} h d'avance</b>.${m.spikes ? " Des <b>pointes nouvelles</b> du même côté ont précédé le ralentissement : nouvelles pointes après J3 = penser ICR, pas qu'épilepsie." : ""} Règle : <b>un seul côté + plusieurs heures + vérifié → appeler le médecin</b>.</p>`
        : `<p>${{ sedation: "Baisse symétrique = cause globale.", electrode: "Aberrant et brutal d'un seul côté = électrode.", normal: "Courbes collées qui bougent = rassurant." }[kind]} Rappel ICR : un seul côté, plusieurs heures, vérifié.</p>`,
      reveal() {
        if (kind === "icr") fig.setOverlay((ctx, W, H, api) => {
          const p = fig.P.adr;
          api.vline(p, m.ti + 1, C.orange, { lw: 2.5 }); api.vline(p, m.td, C.ink, { lw: 2.5, dash: [6, 4] });
          api.text(p.X(m.ti + 1) - 4, p.y + 10, "ALERTE EEG", { align: "right", color: C.orange, bold: true });
          api.text(p.X(m.td) + 4, p.y + 10, "DÉFICIT", { align: "left", color: C.ink, bold: true });
          api.text((p.X(m.ti + 1) + p.X(m.td)) / 2, p.y + 28, `${Math.round(m.td - m.ti - 1)} h`, { bold: true });
          if (fig.P.spikes && m.spikes) api.vline(fig.P.spikes, m.tsp + 6, C.purple, { dash: [4, 3] });
        });
        if (kind === "sedation" || kind === "electrode") fig.setOverlay((ctx, W, H, api) => api.span(fig.P.adr, m.ts, m.te, kind === "electrode" ? C.purple : C.grey, 0.15));
        if (kind === "icr") rfig.setOverlay((ctx, W, H, api) => api.span(rfig.P[m.side], m.ti + 3, m.td + 8, C.blue, 0.12));
      },
    };
  }

  /* ================================================================
     7. VERSUS BASELINE : cartes de z-scores
     ================================================================ */
  const VSB = {
    icr: (q) => `ICR probable (${T.QUADS[q]})`,
    sedation: "Sédation / médicament : diffus et symétrique",
    electrode: "Électrode défectueuse : un seul quadrant, brutal",
    normal: "Seulement des soins : rien d'inquiétant",
    auto: "Baseline inadaptée : carte ininterprétable",
  };
  function buildVsB(seed, env) {
    const rng = D.makeRng(seed);
    const kind = rng.pick(["icr", "icr", "sedation", "electrode", "normal", "auto"]);
    const quad = rng.pick([0, 0, 1, 1, 2, 3]);
    const zs = T.zmapScenario(seed + 41, kind === "auto" ? "icr" : kind, { quad, baseline: kind === "auto" ? "auto" : "manual" });
    const m = zs.meta, ev = m.ti || m.ts || rng.uniform(5.5 * 24, 6.5 * 24);
    const t0 = Math.max(zs.t[0] + 1, ev - 20), t1 = t0 + 60;
    const fig = V.zmapFig(env.figBox, zs, t0, t1, { caption: "VsBaseline, FFT Spectrogram par quadrant, 0,5–20 Hz, échelle −6 … +6 Z." });
    const icrLabel = VSB.icr(quad);
    const correct = kind === "icr" ? icrLabel : VSB[kind];
    const opts = [icrLabel, VSB.sedation, VSB.electrode, VSB.normal, VSB.auto];
    const qs = [mcq("Quelle est l'interprétation la plus probable ?", correct, opts, rng, {
      n: 5, keepOrder: opts,
      explain: {
        icr: `<b>Bleu</b> sur α/β (l'alpha disparaît) ± <b>rouge</b> sur δ (le delta augmente), limité à <b>${T.QUADS[quad]}</b> (± un peu le quadrant voisin du même côté), qui <b>persiste des heures</b>. Les traits violets verticaux sur les 4 quadrants sont des soins.`,
        sedation: "Changement sur <b>les 4 quadrants à la fois</b>, de même aspect (rouge sur δ et vers 13 Hz), qui dure quelques heures : sédation / médicament, sans valeur localisatrice.",
        electrode: `<b>Un seul quadrant</b> (${T.QUADS[quad]}), <b>toutes fréquences</b>, violet intense à bords nets : électrode. Vérifier l'impédance.`,
        normal: "Fond essentiellement blanc (inchangé) ; seuls des traits verticaux courts sur les 4 quadrants (soins) : rien d'inquiétant.",
        auto: "Tout est coloré partout, depuis le début : la référence (Baseline Automatic, 6 min sous sédation juste après le début de l'enregistrement) n'est pas représentative. On ne peut rien conclure.",
      }[kind],
    })];
    if (kind === "icr" || kind === "electrode")
      qs.push({ kind: "mcq", text: "Quel quadrant est le plus touché ?", options: T.QUADS.map((t, i) => ({ t, ok: i === quad })), explain: `${T.QUADS[quad]}.` });
    if (kind === "icr") qs.push(mcq("Quelle est la signature spectrale évocatrice d'ischémie ?", "Bleu sur α/β ± rouge sur δ, un seul territoire, pendant des heures",
      ["Bleu sur α/β ± rouge sur δ, un seul territoire, pendant des heures", "Violet sur toutes les fréquences des 4 quadrants, quelques minutes", "Rouge sur δ et β des 4 quadrants", "Violet sur toutes les fréquences d'un seul quadrant, bords nets"], rng, { explain: "Le débit baisse → l'alpha disparaît en premier (encore réversible), puis le delta augmente : le cerveau ralentit." }));
    if (kind === "auto") qs.push(mcq("Que faut-il faire ?", "Définir une baseline manuelle J1–J3, patient stable, plusieurs heures sans artefact (Select Range → Baseline)",
      ["Définir une baseline manuelle J1–J3, patient stable, plusieurs heures sans artefact (Select Range → Baseline)", "Garder Baseline Automatic, c'est le réglage par défaut", "Choisir la période la plus récente comme baseline", "Passer en échelle −2 … +2 Z"], rng, { explain: "Baseline Automatic ≈ 5 min juste après le début de l'enregistrement, souvent à J0–J1 sous sédation : référence courte et non représentative." }));
    return {
      context: `${patient(rng)}, HSA, EEG continu. Panel <b>VsBaseline Comprehensive Plus</b>, cartes FFT par quadrant. Baseline : <b>${kind === "auto" ? "« Baseline Automatic » (quelques minutes juste après le début de l'enregistrement, J0)" : "manuelle à J2, 09 h–13 h, patient stable"}</b>. Fenêtre affichée : ${T.dayLabel(t0)} → ${T.dayLabel(t1)}.`,
      questions: qs,
      debrief: `<p><b>Lire un panel Versus Baseline :</b> bleu = baisse par rapport à la baseline du patient, blanc = inchangé, rouge/violet = hausse. Un z-score mesure l'écart <b>au patient lui-même</b>, pas une valeur normale. Partout = soins ou médicaments ; un seul quadrant brutal = électrode ; un territoire, α/β ↓ ± δ ↑, des heures = ICR.</p>`,
      reveal() {
        if (kind === "icr" || kind === "auto") fig.setOverlay((ctx, W, H, api) => { const p = fig.P.rows[quad]; api.vline(p, m.ti + 2, C.orange, { lw: 2.5, dash: [5, 3] }); });
        if (kind === "electrode" || kind === "sedation") fig.setOverlay((ctx, W, H, api) => { for (const p of fig.P.rows) { api.vline(p, m.ts, C.ink, { lw: 1.5, dash: [4, 3] }); api.vline(p, m.te, C.ink, { lw: 1.5, dash: [4, 3] }); } });
      },
    };
  }

  /* ================================================================
     8. SUPPRESSION / BURST-SUPPRESSION (post-ACR, titration)
     ================================================================ */
  const SR_BINS = [["< 10 % (continu)", 0, 10], ["10–49 % (discontinu)", 10, 50], ["50–99 % (burst-suppression)", 50, 99.5], ["> 99 % (suppression)", 99.5, 101]];
  function srOf(x, i0, n) { return D.suppressionRatio(x.subarray(i0, i0 + n), n / D.FS, 0.5, 10).sr[0]; }
  function buildBS(seed, env) {
    const rng = D.makeRng(seed), dur = 20, n = dur * D.FS;
    const target = rng.pick(["continu", "discontinu", "bs", "bs", "supp", "bsid"]);
    let x, sr, tries = 0;
    do {
      const s = seed + 51 + 97 * tries;
      if (target === "continu") x = new S.Record(40, s, { rms: rng.uniform(16, 22), wAlpha: 0.6 }).signals()["C3-P3"];
      else if (target === "discontinu") x = S.burstSuppression(40, s, () => rng.uniform(0.2, 0.35), { burstAmp: 2.2 });
      else if (target === "bs") { const p = rng.uniform(0.6, 0.9); x = S.burstSuppression(40, s, () => p, { burstAmp: 3 }); }
      else if (target === "bsid") x = S.burstSuppression(40, s, () => rng.uniform(0.65, 0.8), { identical: true });
      else x = S.suppressed(40, s, rng.uniform(1.1, 1.5));
      sr = srOf(x, 5 * D.FS, n); tries++;
    } while (tries < 25 && (
      (target === "continu" && sr >= 7) || (target === "discontinu" && (sr < 14 || sr > 45)) ||
      ((target === "bs" || target === "bsid") && (sr < 55 || sr > 97)) || (target === "supp" && sr < 99.9)));
    const bin = SR_BINS.find(([, a, b]) => sr >= a && sr < b)[0];
    const fig = V.traceFig(env.figBox, x, { t0: 5, dur, caption: "20 s d'EEG (C3-P3). Bande bleue : ± 5 µV, soit 10 µV crête-à-crête, le seuil de suppression." });
    const ctxKind = rng.pick(["acr", "titr"]);
    const qs = [{ kind: "mcq", text: "Quelle proportion du temps est supprimée (< 10 µV) ?", options: SR_BINS.map(([t]) => ({ t, ok: t === bin })), explain: `Ratio de suppression calculé sur ces 20 s (fenêtres de 0,5 s, crête-à-crête < 10 µV) : <b>${Math.round(sr)} %</b>. ACNS : discontinu 10–49 %, burst-suppression 50–99 %, suppression = tout < 10 µV.` }];
    const isBS = bin.startsWith("50"), isSupp = bin.startsWith("> 99");
    if (ctxKind === "acr") {
      const malin = isBS || isSupp;
      qs.push(mcq("J3 post-arrêt cardiaque, sans sédation ni hypothermie confondantes. Ce tracé fait-il partie des aspects « hautement malins » ?",
        malin ? "Oui, mais il ne doit jamais être utilisé seul (≥ 2 prédicteurs, ≥ 72 h)" : "Non",
        ["Oui, mais il ne doit jamais être utilisé seul (≥ 2 prédicteurs, ≥ 72 h)", "Oui : il suffit à décider d'une limitation des traitements", "Non"], rng, {
          n: 3, explain: `Hautement malins (> 24 h) : fond supprimé (< 10 µV) avec ou sans décharges périodiques, et burst-suppression (spécificité ≈ 100 %, sensibilité ≈ 50 %, Westhall 2016). Toujours dans une approche multimodale (ERC-ESICM 2021).${target === "bsid" ? " Ici, les bouffées sont <b>identiques</b> entre elles : aspect particulièrement péjoratif." : ""}`,
        }));
    } else {
      const ans = isBS ? "Oui : burst-suppression atteint" : isSupp ? "Trop profond : suppression complète, discuter d'alléger" : "Non : pas assez profond";
      qs.push(mcq("Coma induit pour état de mal réfractaire, cible prescrite : burst-suppression. La cible est-elle atteinte ?", ans,
        ["Oui : burst-suppression atteint", "Trop profond : suppression complète, discuter d'alléger", "Non : pas assez profond"], rng, { n: 3, keepOrder: ["Non : pas assez profond", "Oui : burst-suppression atteint", "Trop profond : suppression complète, discuter d'alléger"], explain: "Le ratio de suppression chiffre la profondeur du coma : 50–99 % = burst-suppression. Attention, le seuil d'amplitude choisi change le chiffre." }));
    }
    return {
      context: ctxKind === "acr" ? `${patient(rng)}, coma <b>post-arrêt cardiaque</b>, J3, sédation arrêtée depuis plus de 24 h, normothermie.` : `${patient(rng)}, <b>état de mal réfractaire</b>, coma induit (propofol ± midazolam), titration en cours.`,
      questions: qs,
      debrief: `<p>Ratio de suppression sur ces 20 s : <b>${Math.round(sr)} %</b> → ${bin}.</p>`,
      reveal() {},
    };
  }

  /* ================================================================
     9. QUIZ PERSYST (banque de questions)
     ================================================================ */
  const PQ = [
    ["Où lance-t-on Persyst depuis ProFusion ?", "Onglet « Analyses » › bouton « Persyst » (groupe Détection)", ["Onglet « Outils » › « Tendances »", "Onglet « Configurer » › « Persyst »", "Clic droit sur le tracé › « Persyst »"], "Ruban du haut : Analyses, puis Persyst, à droite de « Tendances »."],
    ["Quel bouton lance le calcul des tendances ?", "« Process » (il devient « Pause » pendant le calcul)", ["« Trends »", "« Full Screen »", "« Clear »"], "« Trends » affiche les tendances ; « Process » lance le calcul ; « Full Screen » met Persyst en plein écran."],
    ["Pendant le calcul, la partie droite des tendances reste vide. Pourquoi ?", "Le calcul part du début de l'enregistrement et n'a pas encore rattrapé l'heure actuelle", ["Une électrode est débranchée", "Le panel est mal choisi", "Il faut redémarrer ProFusion"], "C'est normal : attendre que le calcul rattrape l'heure actuelle."],
    ["Comment voir l'EEG brut qui correspond à un point d'une tendance ?", "« Split Screen », puis clic sur la tendance : le curseur ▼ se place et l'EEG s'affiche au même instant", ["Ouvrir un second ProFusion", "Faire « Clear » puis « Process »", "Exporter la tendance en PDF"], "Réflexe : repérer sur les tendances → cliquer → vérifier l'EEG brut."],
    ["Que signifie « d1 15:02 » sous les tendances ?", "Jour 1 de l'enregistrement, 15 h 02", ["1er du mois, 15 h 02", "Durée : 1 jour 15 h 02", "Décalage de 15 min 02 s"], "« d » = day (jour) de l'enregistrement."],
    ["Quelle durée afficher pour surveiller les crises ?", "1 à 2 h", ["10 min", "8 h", "Plusieurs jours"], "Crises : 1–2 h ; ICR : 8 h ou plusieurs jours."],
    ["Quelle durée afficher pour dépister une ICR ?", "8 h à plusieurs jours", ["10 min", "1 h", "Le temps du calcul"], "L'ICR se lit sur des heures : un changement durable, pas quelques minutes."],
    ["Quel panel pour dépister une ICR ?", "Standard › Alpha-Delta Ratios (Quadrant) + Relative Alpha Variability", ["Standard › aEEG", "Standard › Heart Rate", "Standard › Suppression Ratio"], "ADR (il baisse) + RAV (elle devient plate) ; compléter par Versus Baseline."],
    ["Dans notre configuration, quel panel Versus Baseline contient les z-scores ?", "VsBaseline Comprehensive Plus", ["VsBaseline Comprehensive", "Standard › Comprehensive", "Standard › Asymmetry"], "⚠️ « VsBaseline Comprehensive » ne contient aucun z-score dans notre configuration."],
    ["Sur un panel Versus Baseline, que signifie le bleu ?", "Une baisse par rapport à la baseline du patient", ["Une valeur normale", "Un artefact", "Une puissance faible en valeur absolue"], "Bleu = baisse, blanc = inchangé, rouge/violet = hausse, toujours par rapport au patient lui-même."],
    ["La barre rose sous les tendances indique :", "La période de baseline utilisée", ["Une crise détectée", "Une période d'artefact", "La partie déjà calculée"], "Toujours savoir quand la baseline a été prise."],
    ["Quand faire la baseline manuelle pour l'ICR ?", "J1–J3, anévrisme sécurisé, patient stable, au moins 1 h sans artefact", ["À J0, juste après l'embolisation", "Au moment de l'alerte", "En pleine fenêtre de vasospasme (J7)"], "Avant la fenêtre d'ICR (≈ J4–J14), sédation habituelle, normothermie, PIC contrôlée, pas de crise."],
    ["Pourquoi se méfier de « Baseline Automatic » ?", "≈ 5 min juste après le début de l'enregistrement, souvent sous sédation à J0–J1 : référence courte et peu représentative", ["Elle change toutes les heures", "Elle est prise sur le côté sain", "Elle supprime les artefacts"], "z-scores instables : tout apparaît coloré."],
    ["Comment définir une baseline manuelle ?", "Sélectionner la période avec « Select Range », puis la choisir dans le menu « Baseline »", ["Clic droit › Baseline", "Menu Patient › Baseline", "« Clear » puis « Process »"], "Select Range → Baseline."],
    ["Quand faut-il refaire la baseline ?", "Après un changement durable : sédation, chirurgie, montage", ["Toutes les heures", "À chaque soin", "Jamais"], "La référence doit ressembler à l'état « habituel » du patient."],
    ["Bloc violet sur les 4 quadrants, toutes fréquences, quelques minutes :", "Artefact (soins)", ["ICR bilatérale", "Crise généralisée", "Sédation"], "Toutes régions, toutes fréquences au même moment = artefact, pas un événement cérébral."],
    ["Que montre le panneau numérique à droite de Persyst ?", "aEEG médian G/D, fréquence cardiaque, qualité des électrodes", ["Les constantes ventilatoires", "Les doses de sédation", "Le score de Glasgow"], "Et en dessous : les commentaires (annotations)."],
    ["Une pastille d'électrode n'est plus verte :", "Signal dégradé : reprendre l'électrode", ["Crise en cours", "Rien, c'est cosmétique", "Batterie faible"], "Pastilles vertes = signal correct."],
    ["La barre rouge de détection de crise signifie :", "L'ordinateur propose une crise : vérifier sur l'EEG brut et au lit", ["Crise certaine : traiter sans vérifier", "Électrode défectueuse", "Fin du calcul"], "Barre rouge → clic → EEG brut."],
    ["Pas de barre rouge signifie :", "Pas de barre ≠ pas de crise : les crises brèves, focales ou de faible amplitude peuvent être manquées", ["Aucune crise possible", "Le détecteur est désactivé", "L'EEG est normal"], "Toujours regarder les spectrogrammes."],
    ["Qu'annote l'IDE dans ProFusion ?", "Soins, toilette, kiné, départ scanner, traitements…", ["Rien : c'est le rôle du neurophysiologiste", "Uniquement les crises cliniques", "Les constantes horaires"], "Les annotations permettent d'expliquer les artefacts sur les tendances."],
    ["Quelle tendance pour titrer un coma induit ?", "Suppression Ratio (Standard)", ["Alpha-Delta Ratios", "Heart Rate", "Rhythmicity by Channel"], "Le ratio de suppression chiffre la profondeur du coma (burst-suppression : 50–99 %)."],
  ];
  function buildPersystQuiz(seed) {
    const rng = D.makeRng(seed);
    const chosen = rng.shuffle(PQ).slice(0, 5);
    return {
      context: "Cinq questions tirées au sort sur l'utilisation de Persyst sous ProFusion (cf. onglet « Régler Persyst »).",
      questions: chosen.map(([q, ok, wrong, ex]) => mcq(q, ok, [ok, ...wrong], rng, { n: 4, explain: ex })),
      debrief: "<p>Revoir au besoin l'onglet <a href='#persyst'>Régler Persyst</a>. Toute alerte Persyst se confirme sur l'EEG brut et au lit du patient.</p>",
      reveal() {},
      noFig: true,
    };
  }

  /* ================================================================ catalogue */
  const TYPES = [
    { id: "spectro", title: "Que montre ce spectrogramme ?", desc: "30 min de spectrogrammes G/D + aEEG : crise, artefact, sédation… puis le geste à faire.", level: "IDE · médecins", tag: "Crises", build: buildSpectro },
    { id: "detect", title: "La barre rouge de détection", desc: "Vraie crise, fausse alarme ou crise ratée par l'algorithme ?", level: "IDE · médecins", tag: "Crises", build: buildDetect },
    { id: "ese", title: "Crises répétées : état de mal ?", desc: "Compter les crises, estimer la charge critique, appliquer les critères ACNS.", level: "IDE · médecins", tag: "Crises", build: buildESE },
    { id: "raw", title: "Crise, continuum ou artefact ?", desc: "10 s d'EEG brut : LPD, GPD, LRDA, crise, artefacts — terminologie ACNS 2021.", level: "Médecins", tag: "EEG brut", build: buildRaw },
    { id: "aeeg", title: "Lire l'aEEG", desc: "Continu, discontinu, burst-suppression, inactif ou crises ?", level: "IDE · médecins", tag: "aEEG", build: buildAeeg },
    { id: "icr", title: "ICR : ADR et RAV", desc: "14 jours de tendances après une HSA : ICR, sédation, électrode ou rien ?", level: "IDE · médecins", tag: "ICR", build: buildICR },
    { id: "vsb", title: "ICR : carte Versus Baseline", desc: "z-scores par quadrant : ICR, soins, sédation, électrode, ou baseline piégée ?", level: "Médecins", tag: "ICR", build: buildVsB },
    { id: "bs", title: "Suppression et burst-suppression", desc: "Ratio de suppression, post-arrêt cardiaque, titration d'un coma induit.", level: "Médecins", tag: "Coma", build: buildBS },
    { id: "persyst", title: "Quiz Persyst", desc: "5 questions sur les réglages et la lecture dans Persyst.", level: "IDE · médecins", tag: "Persyst", build: buildPersystQuiz },
  ];

  /* ================================================================ scores (navigateur uniquement) */
  const KEY = "qeeg-neurorea-scores-v1";
  const Store = {
    all() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } },
    add(id, ok, n) {
      const s = Store.all(); s[id] = s[id] || { cases: 0, ok: 0, n: 0 };
      s[id].cases++; s[id].ok += ok; s[id].n += n;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* stockage indisponible */ }
    },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } },
  };

  /* ================================================================ moteur d'affichage */
  function run(container, typeId, seed, onDone) {
    const type = TYPES.find((t) => t.id === typeId);
    seed = seed == null ? D.newSeed() : seed;
    container.innerHTML = `
      <div class="ex-head"><div><div class="ex-kicker">${type.tag} · ${type.level}</div><h2>${type.title}</h2></div>
        <div class="ex-seed" title="Numéro de cas : permet de retrouver exactement le même exemple">cas n° ${seed}</div></div>
      <div class="ex-context card"></div>
      <div class="ex-figs"></div>
      <div class="ex-qs"></div>
      <div class="ex-debrief hidden card"></div>
      <div class="btnrow ex-next hidden"><button class="btn primary" data-act="again">Nouvel exemple du même type</button><button class="btn" data-act="random">Exercice au hasard</button><button class="btn" data-act="list">Retour à la liste</button></div>`;
    const figBox = container.querySelector(".ex-figs"), qBox = container.querySelector(".ex-qs");
    figBox.innerHTML = `<div class="loading"><span class="spin"></span> Génération d'un EEG synthétique…</div>`;
    const clickRef = { fn: null };
    setTimeout(() => {
      figBox.innerHTML = "";
      let cas;
      try { cas = type.build(seed, { figBox, onClick: (info) => clickRef.fn && clickRef.fn(info) }); }
      catch (e) { figBox.innerHTML = `<div class="card bad">Erreur de génération : ${e.message}</div>`; console.error(e); return; }
      container.querySelector(".ex-context").innerHTML = `<b>Contexte.</b> ${cas.context}`;
      let score = 0, idx = 0;
      const next = () => {
        if (idx >= cas.questions.length) return finish();
        const q = cas.questions[idx], el = document.createElement("div");
        el.className = "q card";
        el.innerHTML = `<div class="q-num">Question ${idx + 1} / ${cas.questions.length}</div><div class="q-text">${q.text}</div><div class="q-opts"></div><div class="q-fb hidden"></div>`;
        qBox.appendChild(el);
        const optBox = el.querySelector(".q-opts"), fb = el.querySelector(".q-fb");
        const answered = (ok, extra) => {
          score += ok ? 1 : 0;
          fb.classList.remove("hidden"); fb.className = "q-fb " + (ok ? "good" : "bad");
          fb.innerHTML = `<b>${ok ? "✔ Bonne réponse." : "✘ Pas tout à fait."}</b> ${extra || ""} ${q.explain || ""}`;
          idx++;
          setTimeout(next, 60);
        };
        if (q.kind === "mcq") {
          q.options.forEach((o) => {
            const b = document.createElement("button"); b.className = "opt"; b.innerHTML = o.t;
            b.onclick = () => {
              optBox.querySelectorAll("button").forEach((x, i) => { x.disabled = true; if (q.options[i].ok) x.classList.add("right"); });
              if (!o.ok) b.classList.add("wrong");
              answered(o.ok);
            };
            optBox.appendChild(b);
          });
        } else if (q.kind === "click") {
          el.classList.add("q-click");
          optBox.innerHTML = `<span class="hint">👆 Cliquez directement sur la figure ci-dessus.</span>`;
          const skip = document.createElement("button"); skip.className = "opt small"; skip.textContent = "Je ne sais pas";
          optBox.appendChild(skip);
          q.fig.wrap.classList.add("awaiting");
          const done = (val) => {
            clickRef.fn = null; q.fig.wrap.classList.remove("awaiting"); skip.disabled = true;
            const ok = val != null && q.check(val);
            q.fig.setOverlay((ctx, W, H, api) => {
              q.truth(api, q.fig.P);
              if (val != null) for (const p of q.fig.P.rows || [q.fig.P.adr]) api.vline(p, val, ok ? C.green : C.red, { lw: 2, dash: [2, 3] });
            });
            answered(ok, val == null ? "" : "Trait pointillé : votre clic ; trait plein : la réponse.");
          };
          clickRef.fn = (info) => done(info.value);
          skip.onclick = () => done(null);
          q.fig.wrap.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        if (idx > 0 && q.kind !== "click") el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      };
      const finish = () => {
        const n = cas.questions.length, db = container.querySelector(".ex-debrief");
        Store.add(type.id, score, n);
        db.classList.remove("hidden");
        db.innerHTML = `<div class="score ${score === n ? "good" : score >= n / 2 ? "warn" : "bad"}">Score : ${score} / ${n}</div><h3>Correction</h3>${cas.debrief}`;
        try { cas.reveal(db); } catch (e) { console.error(e); }
        container.querySelector(".ex-next").classList.remove("hidden");
        db.scrollIntoView({ behavior: "smooth", block: "start" });
        if (onDone) onDone();
      };
      next();
    }, 30);
    container.querySelector(".ex-next").addEventListener("click", (ev) => {
      const act = ev.target.dataset.act;
      if (act === "again") run(container, typeId, null, onDone);
      else if (act === "random") {
        const h = "#exercices/" + D.makeRng(D.newSeed()).pick(TYPES).id;
        if (location.hash === h) run(container, h.split("/")[1], null, onDone); else location.hash = h;
      }
      else if (act === "list") location.hash = "#exercices";
      if (act === "again") container.scrollIntoView({ behavior: "smooth" });
    });
  }

  G.EXO = { TYPES, run, Store };
})(window);
