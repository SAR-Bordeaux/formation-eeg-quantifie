/* =====================================================================
   persyst.js — onglet « Régler Persyst » : pas-à-pas + maquettes interactives
   Les maquettes sont des SCHÉMAS SIMPLIFIÉS de l'interface (pas des captures).
   ===================================================================== */
(function (G) {
  "use strict";
  const D = G.DSP, S = G.SYNTH, V = G.VIEWS, P = G.PLOT, C = P.C;
  const b = (n) => `<span class="nb">${n}</span>`;

  /* ---------------------------------------------------------------- moteur « entraînement » */
  function practice(root, steps, doneMsg) {
    const bar = { set innerHTML(h) { const e = root.querySelector(".pr-bar"); if (e) e.innerHTML = h; }, querySelector: (q) => root.querySelector(".pr-bar " + q) };
    let i = -1;
    const clear = () => root.querySelectorAll(".pr-target").forEach((e) => e.classList.remove("pr-target"));
    const go = () => {
      i++; clear();
      if (i >= steps.length) { bar.innerHTML = `<span class="ok">✔ ${doneMsg || "Bravo, c'est la bonne séquence !"}</span> <button class="btn small" data-r>Recommencer</button>`; bar.querySelector("[data-r]").onclick = restart; return; }
      const s = steps[i];
      bar.innerHTML = `<b>Étape ${i + 1}/${steps.length}</b> · ${s.prompt}`;
      if (s.before) s.before(root);
    };
    const restart = () => { i = -1; if (steps.reset) steps.reset(root); go(); };
    root.addEventListener("click", (ev) => {
      if (i < 0 || i >= steps.length) return;
      const s = steps[i], el = ev.target.closest("[data-k]");
      if (!el || !root.contains(el)) return;
      if (el.dataset.k === s.target || (s.accept && s.accept.includes(el.dataset.k))) {
        el.classList.add("pr-flash"); setTimeout(() => el.classList.remove("pr-flash"), 500);
        if (s.after) s.after(root, el);
        go();
      } else {
        el.classList.add("pr-shake"); setTimeout(() => el.classList.remove("pr-shake"), 450);
        bar.innerHTML = `<b>Étape ${i + 1}/${steps.length}</b> · ${s.prompt} <span class="bad">— ${s.hint || "pas ici, réessayez"}</span>`;
        if (s.showTarget !== false) setTimeout(() => { const t = root.querySelector(`[data-k="${s.target}"]`); if (t) t.classList.add("pr-target"); }, 900);
      }
    });
    restart();
    return { restart };
  }

  /* ---------------------------------------------------------------- maquettes */
  const RIBBON_TABS = ["Enregistrer", "Relecture", "Relecture rapide", "LiveView", "Outils", "Analyses", "Rapports", "Configurer", "Fenêtre", "Info", "Aide"];
  function ribbonMock() {
    return `<div class="mock ribbon">
      <div class="mock-title">ProFusion EEG <span class="muted">— schéma simplifié</span></div>
      <div class="rb-tabs">${RIBBON_TABS.map((t) => `<span class="rb-tab ${t === "Analyses" ? "n1" : ""}" data-k="tab-${t}">${t}${t === "Analyses" ? b(1) : ""}</span>`).join("")}</div>
      <div class="rb-body">
        <div class="rb-placeholder">Onglet « Relecture » : boutons de relecture…</div>
        <div class="rb-groups hidden">
          <div class="rb-group"><div class="rb-btns">
            <span class="rb-btn" data-k="hfo"><i>〰</i>Détection HFO</span><span class="rb-btn" data-k="cs"><i>⚡</i>Crise et Spike</span>
            <span class="rb-btn" data-k="tend"><i>▤</i>Tendances</span><span class="rb-btn n2" data-k="persyst"><i>✺</i>Persyst${b(2)}</span>
          </div><div class="rb-gname">Détection</div></div>
          <div class="rb-group"><div class="rb-btns"><span class="rb-btn" data-k="carto"><i>◍</i>Cartographie</span><span class="rb-btn" data-k="carto2"><i>◍</i>Cartographie avancée</span><span class="rb-btn" data-k="carto3"><i>Hz</i>Cartographie spectrale</span></div><div class="rb-gname">Cartographies</div></div>
          <div class="rb-group"><div class="rb-btns"><span class="rb-btn" data-k="pca"><i>≋</i>PCA/ICA</span><span class="rb-btn" data-k="src"><i>⌖</i>Source</span></div><div class="rb-gname">Localisation de source</div></div>
        </div>
      </div>
      <div class="rb-screen"><div class="rb-eeg">Tracé EEG ProFusion</div></div>
    </div>`;
  }
  const SIDEBAR = [["eeg", "〰", "EEG"], ["trends", "▥", "Trends"], ["split", "◫", "Split Screen"], ["process", "⟳", "Process"], ["clear", "⊗", "Clear"], ["patient", "☺", "Patient"], ["prefs", "⚙", "Preferences"], ["spike", "⌕", "Spike Review"], ["tools", "⚒", "Tools"], ["full", "⤢", "Full Screen"], ["help", "?", "Help"]];
  function sidebarMock(nums = {}) {
    return `<div class="ps-side">${SIDEBAR.map(([k, ic, l]) => `<span class="ps-sbtn" data-k="${k}"><i>${ic}</i><span class="lbl">${l}</span>${nums[k] ? b(nums[k]) : ""}</span>`).join("")}</div>`;
  }
  function numericPanel() {
    return `<div class="ps-num"><div class="ps-num-h">Numeric Panel</div><div class="ps-num-s">Seizure Detector</div><div class="ps-num-bar"></div>
      <div class="ps-num-s">aEEG Median, Left Hemi</div><div class="ps-num-v">18.4 uV</div>
      <div class="ps-num-s">aEEG Median, Right Hemi</div><div class="ps-num-v">38.9 uV</div>
      <div class="ps-num-s">Heart Rate</div><div class="ps-num-v">80 bpm</div>
      <div class="ps-num-s">Electrode Signal Quality</div>${headSvg()}</div>`;
  }
  function headSvg(bad) {
    const el = [["FP1", 38, 18], ["FP2", 62, 18], ["FZ", 50, 30], ["T3", 14, 48], ["C3", 30, 48], ["CZ", 50, 48], ["C4", 70, 48], ["T4", 86, 48], ["PZ", 50, 66], ["O1", 38, 80], ["O2", 62, 80]];
    return `<svg viewBox="0 0 100 92" class="head"><circle cx="50" cy="49" r="42" fill="#fff" stroke="#8d99ae"/><path d="M45 8 L50 2 L55 8" fill="none" stroke="#8d99ae"/>
      ${el.map(([n, x, y]) => `<g><circle cx="${x}" cy="${y}" r="5.2" fill="${bad === n ? "#e69f00" : "#9aa5b1"}" stroke="${bad === n ? "#c0392b" : "#1fb45a"}" stroke-width="2"/><text x="${x}" y="${y - 7}" font-size="5" text-anchor="middle" fill="#1b2a41">${n}</text></g>`).join("")}</svg>`;
  }
  function trendsPlaceholder(progress) {
    const rows = ["Artifact Intensity", "FFT Spectrogram, Left Hemisphere", "FFT Spectrogram, Right Hemisphere", "Asymmetry, Relative Spectrogram", "FFT PowerRatio 8-13/1-4 Hz, Left", "RAV (2 min) Left Hemisphere", "FFT PowerRatio 8-13/1-4 Hz, Right", "RAV (2 min) Right Hemisphere"];
    return `<div class="ps-trends">${rows.map((r, i) => `<div class="ps-row ${i === 1 || i === 2 ? "spec" : ""}"><span>${r}</span><div class="ps-fill" style="width:${progress}%"></div></div>`).join("")}
      <div class="ps-axis"><span>d1 14:45</span><span>d1 14:50</span><span>d1 14:55</span><span>d1 15:00</span><span>d1 15:05</span></div></div>`;
  }
  function persystWindow(o = {}) {
    return `<div class="mock persyst ${o.full ? "full" : ""}"><div class="mock-title">Persyst <span class="muted">— schéma simplifié</span><span class="mock-state"></span></div>
      <div class="ps-main">${sidebarMock(o.nums)}<div class="ps-center">${o.toolbar || ""}${o.center || trendsPlaceholder(o.progress || 0)}</div>${o.noNum ? "" : numericPanel()}</div></div>`;
  }
  function toolbarMock(o = {}) {
    return `<div class="ps-tool">
      <span class="tb" data-k="tb-panel">☰ ${o.panel || "VsBaseline Comprehensive"} ▾${o.nums ? b(1) : ""}</span>
      <span class="tb" data-k="tb-dur">⇔ <span class="dur">${o.dur || "30 min"}</span> ▾${o.nums ? b(2) : ""}</span>
      <span class="tb" data-k="tb-add">⊕ Add</span>
      <span class="tb" data-k="tb-range">⇹ Select Range${o.nums ? b(3) : ""}</span>
      <span class="tb" data-k="tb-base">⌖ Baseline ${o.base || "Automatic"} ▾${o.nums ? b(4) : ""}</span>
      <span class="tb" data-k="tb-comment">✎ Comment${o.nums ? b(5) : ""}</span>
      <span class="tb" data-k="tb-print">⎙ Print</span>
      <div class="tb-menu hidden"></div></div>`;
  }

  /* ---------------------------------------------------------------- étapes */
  const STEPS = [
    {
      id: "parcours", title: "Le parcours en 5 étapes", short: "Vue d'ensemble",
      html: () => `
        <div class="flow">${[["Ouvrir Persyst", "ProFusion › Analyses › Persyst"], ["Calculer", "Trends › Process › Full Screen"], ["Naviguer", "EEG · Trends · Split Screen"], ["Choisir le panel", "Standard ou Versus Baseline"], ["Interpréter", "ICR · Crises"]]
          .map(([t, s], i) => `<a class="flow-step" href="#persyst/${["ouvrir", "calculer", "naviguer", "panel", "interpreter"][i]}"><span class="nb big">${i + 1}</span><b>${t}</b><span>${s}</span></a>`).join('<span class="flow-arrow">›</span>')}</div>
        <div class="banner dark">Persyst est une aide à la lecture : toute alerte se vérifie sur l'EEG brut et au lit du patient.</div>
        <p>Les <b class="acc">repères orange numérotés</b> sur les schémas correspondent aux numéros du texte. Chaque étape propose un <b>mode entraînement</b> : cliquez sur les bons boutons dans la maquette.</p>
        <div class="card soft"><b>Pour qui ?</b> IDE : ouvrir Persyst, lancer le calcul, surveiller les tendances à chaque tour, annoter les soins, vérifier les électrodes, alerter. Médecins : en plus, choisir les panels et la baseline, interpréter, décider.</div>`,
    },
    {
      id: "ouvrir", title: "Étape 1 · Ouvrir Persyst depuis ProFusion", short: "Ouvrir",
      html: () => `<div class="two"><div>
          <ol class="steps"><li>${b(1)} Onglet <b>« Analyses »</b> dans le ruban en haut de ProFusion.</li>
          <li>${b(2)} Bouton <b>« Persyst »</b>, groupe Détection, à droite de « Tendances ».</li></ol>
          <p class="result">Résultat : Persyst s'ouvre dans ProFusion, à gauche de l'EEG ProFusion.</p>
        </div><div class="pr"><div class="pr-bar"></div>${ribbonMock()}</div></div>`,
      mount(el) {
        const root = el.querySelector(".pr");
        const steps = [
          { prompt: "Ouvrez l'onglet qui contient Persyst.", target: "tab-Analyses", hint: "Persyst est dans l'onglet des analyses", after: (r) => { r.querySelector(".rb-groups").classList.remove("hidden"); r.querySelector(".rb-placeholder").classList.add("hidden"); r.querySelectorAll(".rb-tab").forEach((t) => t.classList.toggle("active", t.dataset.k === "tab-Analyses")); } },
          { prompt: "Lancez Persyst.", target: "persyst", hint: "groupe Détection", after: (r) => { r.querySelector(".rb-screen").innerHTML = `<div class="rb-split"><div class="rb-ps">Persyst</div><div class="rb-eeg">EEG ProFusion</div></div>`; } },
        ];
        steps.reset = (r) => { r.querySelector(".rb-groups").classList.add("hidden"); r.querySelector(".rb-placeholder").classList.remove("hidden"); r.querySelector(".rb-screen").innerHTML = `<div class="rb-eeg">Tracé EEG ProFusion</div>`; r.querySelectorAll(".rb-tab").forEach((t) => t.classList.toggle("active", t.dataset.k === "tab-Relecture")); };
        practice(root, steps, "Persyst est ouvert à gauche de l'EEG ProFusion.");
      },
    },
    {
      id: "calculer", title: "Étape 2 · Calculer les tendances, plein écran", short: "Calculer",
      html: () => `<div class="two"><div>
          <ol class="steps"><li>${b(1)} <b>« Trends »</b> affiche les tendances quantitatives.</li>
          <li>${b(2)} <b>« Process »</b> lance le calcul ; pendant le calcul le bouton devient <b>« Pause »</b> (cliquer = suspendre).</li>
          <li>${b(3)} <b>« Full Screen »</b> : Persyst occupe tout l'écran ; <b>« Restore »</b> pour revenir.</li></ol>
          <div class="card soft"><b>À savoir.</b> Le calcul part du <b>début de l'enregistrement</b> : tant qu'il n'a pas rattrapé l'heure actuelle, la partie droite des tendances reste vide.<br>Panneau de droite : aEEG médian G/D, fréquence cardiaque, qualité des électrodes.</div>
        </div><div class="pr"><div class="pr-bar"></div>${persystWindow({ nums: { trends: 1, process: 2, full: 3 }, progress: 0 })}</div></div>`,
      mount(el) {
        const root = el.querySelector(".pr");
        let timer;
        const setProg = (p) => root.querySelectorAll(".ps-fill").forEach((f) => (f.style.width = p + "%"));
        const steps = [
          { prompt: "Affichez les tendances.", target: "trends", after: (r) => r.querySelector('[data-k="trends"]').classList.add("on") },
          {
            prompt: "Lancez le calcul.", target: "process", hint: "le bouton avec les flèches circulaires", after: (r) => {
              const btn = r.querySelector('[data-k="process"]'); btn.querySelector(".lbl").textContent = "Pause"; btn.querySelector("i").textContent = "⏸";
              r.querySelector(".mock-state").textContent = " · calcul en cours…"; let p = 0; clearInterval(timer);
              timer = setInterval(() => { p = Math.min(100, p + 4); setProg(p); if (p >= 100) { clearInterval(timer); btn.querySelector(".lbl").textContent = "Process"; btn.querySelector("i").textContent = "⟳"; r.querySelector(".mock-state").textContent = " · à jour"; } }, 120);
            },
          },
          { prompt: "Passez Persyst en plein écran.", target: "full", after: (r) => { r.querySelector(".mock").classList.add("full"); const f = r.querySelector('[data-k="full"]'); f.querySelector(".lbl").textContent = "Restore"; f.querySelector("i").textContent = "⤡"; } },
        ];
        steps.reset = (r) => { clearInterval(timer); r.innerHTML = `<div class="pr-bar"></div>${persystWindow({ nums: { trends: 1, process: 2, full: 3 }, progress: 0 })}`; };
        practice(root, steps, "Tendances calculées et affichées en plein écran.");
      },
    },
    {
      id: "naviguer", title: "Étape 3 · Naviguer EEG ↔ tendances", short: "Naviguer",
      html: () => `<div class="two"><div>
          <ol class="steps"><li>${b(1)} <b>EEG</b> : tracé brut dans Persyst.</li><li>${b(2)} <b>Trends</b> : tendances seules.</li>
          <li>${b(3)} <b>Split Screen</b> : EEG et tendances côte à côte.</li>
          <li>${b(4)} <b>Clic sur une tendance</b> : place le curseur ▼ ; l'EEG s'affiche au même instant.</li>
          <li>${b(5)} <b>Lire l'heure</b> : « d1 15:02 » = jour 1 de l'enregistrement, 15 h 02.</li></ol>
          <div class="banner dark">Réflexe : repérer sur les tendances → cliquer → vérifier l'EEG brut</div>
        </div><div><div class="card soft"><b>Essayez !</b> Ci-dessous, un « split screen » simulé (30 min, signal synthétique). <b>Cliquez sur le spectrogramme</b> : l'EEG brut des 8 secondes correspondantes s'affiche. Trouvez la crise, puis comparez avec un moment calme.</div>
          <div class="split-demo"><div class="sd-time">Curseur ▼ : <b class="sd-clock">—</b></div><div class="sd-trend"></div><div class="sd-raw"><p class="muted small">Cliquez sur le spectrogramme…</p></div></div></div></div>`,
      mount(el) {
        const tBox = el.querySelector(".sd-trend"), rBox = el.querySelector(".sd-raw"), clock = el.querySelector(".sd-clock");
        tBox.innerHTML = `<div class="loading"><span class="spin"></span> Génération…</div>`;
        setTimeout(() => {
          const R = new S.Record(1800, 4242); R.seizure(760, 95, { side: "G", A1: 180 }); R.chewing(1350, 60);
          const sig = R.signals(); tBox.innerHTML = "";
          let cur = null;
          const fig = V.spectroFig(tBox, sig, {
            aeeg: false, onClick: (info) => {
              cur = Math.max(0, Math.min(1790, info.value));
              const tot = 14 * 3600 + 30 * 60 + cur, hh = Math.floor(tot / 3600), mm = Math.floor((tot % 3600) / 60), ss = Math.floor(tot % 60);
              clock.textContent = `d1 ${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
              fig.setOverlay((ctx, W, H, api) => { for (const p of fig.P.rows) api.vline(p, cur, "#fff", { lw: 2 }); api.text(fig.P.G.X(cur), fig.P.G.y - 10, "▼", { color: C.blue, fs: 16 }); });
              rBox.innerHTML = ""; V.rawFig(rBox, sig, Math.min(cur, 1792), 8, { spacing: 200 });
            },
          });
        }, 30);
      },
    },
    {
      id: "outils", title: "La barre d'outils des tendances", short: "Barre d'outils",
      html: () => `<div class="two"><div>
          <ol class="steps"><li>${b(1)} <b>Choix du panel</b> : Standard, Versus Baseline…</li><li>${b(2)} <b>Durée affichée</b> : de 1 min à 8 h, « More » au-delà.</li>
          <li>${b(3)} <b>Select Range</b> : sélectionner une période.</li><li>${b(4)} <b>Baseline</b> : Automatic ou baseline nommée.</li>
          <li>${b(5)} <b>Comment</b> : ajouter une annotation.</li><li>${b(6)} <b>Barre rose</b> : période de baseline utilisée.</li><li>${b(7)} <b>Curseur ▼</b> : instant affiché sur l'EEG.</li></ol>
          <div class="banner dark">Durée d'affichage : 1–2 h pour les crises, 8 h ou plusieurs jours pour l'ICR</div>
        </div><div class="pr"><div class="pr-bar"></div>
          ${persystWindow({ noNum: true, toolbar: toolbarMock({ nums: true }), center: `<div class="ps-trends small-tr">${trendsPlaceholder(100).replace('<div class="ps-axis">', `<div class="ps-pink">${b(6)}</div><div class="ps-cursor">▼${b(7)}</div><div class="ps-axis">`)}</div>` })}</div></div>`,
      mount(el) {
        const root = el.querySelector(".pr"), menu = root.querySelector(".tb-menu");
        const DUR = ["1 min", "5 min", "10 min", "30 min", "1 h", "2 h", "4 h", "8 h", "More…"];
        const openDur = () => { menu.innerHTML = DUR.map((d) => `<span class="mi" data-k="dur-${d}">${d}</span>`).join(""); menu.classList.remove("hidden"); menu.style.left = root.querySelector('[data-k="tb-dur"]').offsetLeft + "px"; };
        const setDur = (d) => { root.querySelector(".dur").textContent = d; menu.classList.add("hidden"); };
        const steps = [
          { prompt: "Surveillance des crises : ouvrez le menu de la <b>durée affichée</b>.", target: "tb-dur", after: openDur },
          { prompt: "Choisissez une durée adaptée aux <b>crises</b>.", target: "dur-1 h", accept: ["dur-2 h"], hint: "crises : 1–2 h", after: (r, e) => setDur(e.textContent) },
          { prompt: "Maintenant le dépistage de l'<b>ICR</b> : rouvrez le menu de la durée.", target: "tb-dur", after: openDur },
          { prompt: "Choisissez une durée adaptée à l'<b>ICR</b>.", target: "dur-8 h", accept: ["dur-More…"], hint: "ICR : 8 h ou plusieurs jours", after: (r, e) => setDur(e.textContent === "More…" ? "3 jours" : e.textContent) },
          { prompt: "Ajoutez une <b>annotation</b> (ex. « toilette »).", target: "tb-comment" },
        ];
        steps.reset = (r) => { setDur("30 min"); };
        practice(root, steps, "Durées et annotation réglées.");
      },
    },
    {
      id: "panel", title: "Étape 4 · Standard ou Versus Baseline ?", short: "Choisir le panel",
      html: () => `<div class="two"><div>
          <div class="card soft"><b class="teal">Standard</b> — <i>Quel est l'état de l'EEG maintenant ?</i><br>Valeurs absolues : puissance, ratio alpha/delta, aEEG en µV, suppression en %.<br>Panels utiles : aEEG, Comprehensive, Alpha-Delta Ratios, Relative Alpha Variability, Asymmetry, Suppression Ratio.</div>
          <div class="card soft"><b class="red">Versus Baseline</b> — <i>Qu'est-ce qui a changé depuis la baseline ?</i><br>Écart au patient lui-même, en z-scores : <b class="blue">bleu = baisse</b>, blanc = inchangé, <b class="red">rouge = hausse</b>.<br>Panels : Comprehensive Plus, FFT by Channel, Quad FFT Asym.</div>
          <div class="banner orange">⚠️ Dans notre configuration, « VsBaseline Comprehensive » ne contient <b>aucun z-score</b>. Pour les z-scores : « <b>VsBaseline Comprehensive Plus</b> ».</div>
        </div><div class="pr"><div class="pr-bar"></div>
          <div class="mock menu-mock"><div class="mock-title">Menu des panels <span class="muted">— schéma simplifié</span></div>
          <div class="mm"><div class="mm-col">
            <span class="mm-i sub" data-k="m-vsb">Versus Baseline ▸</span><span class="mm-i sub" data-k="m-std">Standard ▸</span><span class="mm-i sub" data-k="m-sleep">Sleep/Wake ▸</span><span class="mm-i sub" data-k="m-other">Other Panels ▸</span>
            <hr><span class="mm-i" data-k="m-add">Add Panel</span><span class="mm-i" data-k="m-dup">Duplicate Panel</span><span class="mm-i" data-k="m-ren">Rename Panel</span><span class="mm-i" data-k="m-del">Delete Current Panel</span><span class="mm-i" data-k="m-grp">Panel Grouping…</span>
          </div><div class="mm-col mm-sub"></div></div></div></div></div>`,
      mount(el) {
        const root = el.querySelector(".pr"), sub = root.querySelector(".mm-sub");
        const VSB = ["VsBaseline Comprehensive", "VsBaseline Comprehensive Plus", "VsBaseline FFT by Channel", "VsBaseline Quad FFT Asym"];
        const STD = ["aEEG", "Comprehensive", "Rhythmicity by Channel", "Alpha-Delta Ratios (Quadrant)", "Relative Alpha Variability (Quadrant)", "Suppression Ratio", "Asymmetry", "Power by Frequency Band", "Peak Envelope", "Heart Rate", "SignalQuality"];
        const show = (arr) => { sub.innerHTML = arr.map((x) => `<span class="mm-i" data-k="p-${x}">${x}</span>`).join(""); };
        root.addEventListener("click", (e) => { const k = e.target.closest("[data-k]"); if (!k) return; if (k.dataset.k === "m-vsb") show(VSB); if (k.dataset.k === "m-std") show(STD); if (k.dataset.k === "m-sleep" || k.dataset.k === "m-other") sub.innerHTML = `<span class="mm-i muted">…</span>`; }, true);
        const steps = [
          { prompt: "Situation : <b>surveillance des crises</b>. Ouvrez la bonne famille de panels…", target: "m-std", hint: "valeurs absolues = Standard", showTarget: true },
          { prompt: "…et choisissez un panel adapté aux crises.", target: "p-aEEG", accept: ["p-Comprehensive"], hint: "aEEG (ou Comprehensive)" },
          { prompt: "Situation : <b>dépistage de l'ICR</b> (valeurs absolues). Famille ?", target: "m-std" },
          { prompt: "Choisissez le panel du rapport alpha/delta par quadrant.", target: "p-Alpha-Delta Ratios (Quadrant)", accept: ["p-Relative Alpha Variability (Quadrant)"], hint: "ADR (ou RAV)" },
          { prompt: "Situation : vous voulez les <b>z-scores</b> par rapport à la baseline. Famille ?", target: "m-vsb" },
          { prompt: "Choisissez le panel qui contient vraiment les z-scores dans notre configuration.", target: "p-VsBaseline Comprehensive Plus", hint: "attention au « Plus »" },
          { prompt: "Situation : <b>titrer un coma induit</b>. Famille ?", target: "m-std" },
          { prompt: "Choisissez le panel qui chiffre la profondeur du coma.", target: "p-Suppression Ratio" },
        ];
        steps.reset = () => { sub.innerHTML = ""; };
        practice(root, steps, "Vous savez choisir le panel selon la question clinique.");
      },
    },
    {
      id: "lire-vsb", title: "Lire un panel Versus Baseline", short: "Lire Versus Baseline",
      html: () => `<div class="three">
          <div class="card soft">${b(1)} <b>Échelle −6 Z … +6 Z.</b> Bleu = baisse vs baseline, blanc = inchangé, rouge/violet = hausse. Un z-score mesure l'écart au patient, pas une valeur normale.</div>
          <div class="card soft">${b(2)} <b>Bloc violet sur les 4 quadrants.</b> Toutes régions, toutes fréquences au même moment = artefact (soins), pas un événement cérébral.</div>
          <div class="card soft">${b(3)} <b>Barre rose = baseline.</b> La référence utilisée pour calculer les z-scores. Toujours savoir quand elle a été prise.</div></div>
        <div class="vsb-demo"></div>
        <div class="banner dark">Signature évocatrice d'ischémie : bleu en alpha/bêta (8–20 Hz) ± rouge en delta (1–4 Hz), limité à un quadrant, persistant sur des heures</div>
        <details class="deep"><summary>Pour aller plus loin : comment est calculé un z-score ?</summary>
          <p>Pour chaque quadrant q et chaque fréquence f, Persyst compare la puissance (en échelle logarithmique) de l'époque courante à sa distribution pendant la baseline :</p>
          <div class="eq">z(q, f, t) = [ L(q, f, t) − μ_B(q, f) ] ÷ σ_B(q, f)</div>
          <ul class="defs"><li><b>L(q, f, t)</b> : log-puissance du quadrant q, à la fréquence f (Hz), à l'instant t (sans unité, log de µV²/Hz)</li>
          <li><b>μ_B(q, f)</b> : moyenne de L sur la période de baseline B</li><li><b>σ_B(q, f)</b> : écart-type de L sur B</li><li><b>z</b> : sans unité ; |z| ≥ 2–3 = écart inhabituel <i>pour ce patient</i></li></ul>
          <p>Conséquence directe : si B est <b>courte</b> (quelques minutes) ou <b>non représentative</b> (sédation, J0), σ_B est mal estimé et μ_B décalé → z « explose » partout. C'est le piège de la baseline automatique (voir étape suivante). <i>Formule générique d'un z-score ; l'implémentation exacte de Persyst n'est pas publique.</i></p></details>`,
      mount(el) {
        const box = el.querySelector(".vsb-demo");
        box.innerHTML = `<div class="loading"><span class="spin"></span> Calcul…</div>`;
        setTimeout(() => {
          box.innerHTML = "";
          const zs = G.TRENDS.zmapScenario(777, "icr", { quad: 0, ti: 5 * 24 + 20, baseline: "manual" });
          const fig = V.zmapFig(box, zs, 5 * 24 + 6, 6 * 24 + 18, { caption: "Simulation : ICR antérieure gauche à partir de J5 20 h (trait orange). Les traits violets verticaux sur les 4 quadrants sont des soins." });
          fig.setOverlay((ctx, W, H, api) => { api.vline(fig.P.rows[0], 5 * 24 + 21, C.orange, { lw: 2, dash: [5, 3] }); });
        }, 30);
      },
    },
    {
      id: "baseline", title: "Étape 4 bis · Bien choisir la baseline", short: "La baseline",
      html: () => `<div class="timeline"><div class="tl-bar"></div>
          <div class="tl-seg teal" style="left:${(1 / 14) * 100}%;width:${(2 / 14) * 100}%">Baseline J1–J3</div>
          <div class="tl-seg red" style="left:${(4 / 14) * 100}%;width:${(10 / 14) * 100}%">Fenêtre de vasospasme et d'ICR (≈ J4–J14)</div>
          <div class="tl-ticks">${[0, 2, 4, 6, 8, 10, 12, 14].map((d) => `<span style="left:${(d / 14) * 100}%">J${d}</span>`).join("")}</div></div>
        <div class="two"><div class="card soft"><b class="teal">« Baseline Automatic » (par défaut)</b><ul>
            <li>Environ <b>5 minutes juste après le début</b> de l'enregistrement (barre rose).</li><li>Souvent à J0–J1 : sédation, suite d'embolisation, électrodes qui se stabilisent.</li><li>Référence courte et peu représentative : <b>z-scores instables</b>.</li></ul></div>
          <div class="card soft"><b class="teal">Baseline manuelle recommandée pour l'ICR</b><ul>
            <li><b>J1–J3</b>, après sécurisation de l'anévrisme, avant la fenêtre d'ICR.</li><li>Patient stable : sédation habituelle, normothermie, PIC contrôlée, pas de crise.</li>
            <li><b>Plusieurs heures</b> (au moins 1 h) sans artefact.</li><li>À refaire si changement durable : sédation, chirurgie, montage.</li></ul></div></div>
        <p><b>Comment :</b> sélectionner la période avec <b>Select Range</b>, puis la choisir dans le menu <b>Baseline</b>.</p>
        <div class="pr"><div class="pr-bar"></div>
          <div class="mock"><div class="mock-title">Choisir la période de baseline <span class="muted">— exercice</span></div>
          <div class="bl-pick">${[["bl-j0", "J0 21 h – 21 h 05 : juste après l'embolisation, sous sédation"], ["bl-j2t", "J2 08 h – 08 h 30 : toilette et réfection du pansement"], ["bl-j2", "J2 09 h – 13 h : patient stable, normotherme, PIC contrôlée, pas de crise"], ["bl-j6", "J6 10 h – 14 h : en pleine fenêtre de vasospasme"]].map(([k, t]) => `<span class="mi block" data-k="${k}">${t}</span>`).join("")}</div>
          ${toolbarMock({ base: "Automatic" })}</div></div>
        <div class="pitfall"></div>`,
      mount(el) {
        const root = el.querySelector(".pr");
        const steps = [
          { prompt: "Quelle période choisir comme baseline pour le dépistage de l'ICR ?", target: "bl-j2", hint: "J1–J3, stable, plusieurs heures, sans soins" },
          { prompt: "Elle est sélectionnée avec quel outil ?", target: "tb-range" },
          { prompt: "Puis on la choisit dans quel menu ?", target: "tb-base", after: (r) => { r.querySelector('[data-k="tb-base"]').innerHTML = "⌖ Baseline J2 stable ▾"; } },
        ];
        steps.reset = (r) => { r.querySelector('[data-k="tb-base"]').innerHTML = "⌖ Baseline Automatic ▾"; };
        practice(root, steps, "Baseline manuelle définie : J2, patient stable, 4 h.");
        const pf = el.querySelector(".pitfall");
        pf.innerHTML = `<h3>Piège : la baseline automatique</h3><p>Même patient, même ICR antérieure gauche, mêmes données : seule la baseline change.</p><div class="two pf-figs"><div class="pf-a"></div><div class="pf-m"></div></div>`;
        setTimeout(() => {
          const a = G.TRENDS.zmapScenario(31337, "icr", { quad: 0, ti: 6 * 24, baseline: "auto", recStart: 20 });
          const m = G.TRENDS.zmapScenario(31337, "icr", { quad: 0, ti: 6 * 24, baseline: "manual", recStart: 20 });
          V.zmapFig(pf.querySelector(".pf-a"), a, 5 * 24, 8 * 24, { quads: [0, 1], caption: "<b class='red'>✘ Baseline AUTOMATIQUE</b> (6 min à J0 sous sédation) : tout est coloré, on ne voit rien." });
          V.zmapFig(pf.querySelector(".pf-m"), m, 5 * 24, 8 * 24, { quads: [0, 1], caption: "<b class='teal'>✔ Baseline MANUELLE</b> (J2, stable) : l'ICR gauche saute aux yeux." });
        }, 40);
      },
    },
    {
      id: "interpreter", title: "Étape 5 · Interpréter : aide-mémoire", short: "Aide-mémoire",
      html: () => `<table class="tbl big"><tr><th>Situation</th><th>Panel</th><th>Durée affichée</th><th>Que regarder</th></tr>
          <tr><td><b>Surveillance des crises</b></td><td>Standard › aEEG (ou Comprehensive)</td><td>1–2 h</td><td>Flamme sur le spectrogramme, saut de la bande aEEG, barre rouge → EEG brut</td></tr>
          <tr><td><b>Dépistage de l'ICR (HSA)</b></td><td>Standard › Alpha-Delta Ratios (Quadrant) + Relative Alpha Variability</td><td>8 h à plusieurs jours</td><td>Gauche ≠ droite pendant des heures ; RAV plate</td></tr>
          <tr><td><b>Changement vs baseline</b></td><td>Versus Baseline › Comprehensive Plus (baseline manuelle J1–J3)</td><td>2–8 h</td><td>Bleu sur α ± rouge sur δ d'un seul côté</td></tr>
          <tr><td><b>Coma induit</b></td><td>Standard › Suppression Ratio</td><td>4–8 h</td><td>% de suppression (burst-suppression : 50–99 %)</td></tr>
          <tr><td><b>Vue d'ensemble</b></td><td>Standard › Comprehensive</td><td>1–4 h</td><td>Suppression, asymétrie, spectrogramme</td></tr></table>
        <div class="three"><div class="card dark"><span class="nb big">1</span><h4>ICR</h4><p>UN SEUL CÔTÉ · PLUSIEURS HEURES · VÉRIFIER (EEG brut, électrodes, soins)</p><b class="acc">Si 1 + 2 + 3 → appeler le médecin</b></div>
          <div class="card dark"><span class="nb big">2</span><h4>Crises</h4><p>FLAMME brutale qui penche · VÉRIFIER (clic → brut + patient) · SI ÇA SE RÉPÈTE = état de mal = urgence</p><b class="acc">Au moindre doute → appeler</b></div>
          <div class="card dark"><span class="nb big">3</span><h4>Toujours</h4><p>Toute alerte Persyst se confirme sur l'EEG brut et au lit du patient.</p><b class="acc">Pas de barre rouge ≠ pas de crise</b></div></div>
        <p>Pour vous entraîner à l'interprétation : <a href="#exercices">onglet Exercices</a>.</p>`,
    },
    {
      id: "ide", title: "Pièges fréquents et rôle de l'IDE", short: "Rôle de l'IDE",
      html: () => `<div class="two"><div class="card soft"><h4 class="teal">Ce qui fausse les tendances</h4><ol class="steps">
          <li>${b(1)} <b>Soins, mobilisation, toilette</b> : artefact sur toutes les régions et fréquences en même temps.</li>
          <li>${b(2)} <b>Bolus ou titration de sédation</b> : changement diffus et symétrique, sans valeur localisatrice.</li>
          <li>${b(3)} <b>Fièvre, hypercapnie, troubles métaboliques</b> : modifications globales, à interpréter avec la clinique.</li>
          <li>${b(4)} <b>Électrode décollée</b> : anomalie isolée sur une région, valeurs aberrantes.</li></ol></div>
          <div><div class="card soft"><h4 class="teal">Rôle de l'IDE</h4>
            <div class="pr"><div class="pr-bar"></div><div class="mock annot"><div class="mock-title">Annoter dans ProFusion <span class="muted">— schéma</span></div>
              <div class="an"><div class="an-col"><div class="an-h">Catégorie</div>${["Crise", "Crise : Clinique", "Crise : Corrélation", "Crise : EEG Snapshot", "Routine"].map((x) => `<span class="mi" data-k="cat-${x}">${x}</span>`).join("")}</div>
              <div class="an-col"><div class="an-h">Annotations</div>${["départ scan", "kiné", "nurse", "pansement", "soins fini", "toilette", "toilette terminée"].map((x) => `<span class="mi" data-k="an-${x}">${x}</span>`).join("")}</div></div></div></div>
            <p class="small">Annoter : toilette, kiné, soins, départ scanner, bolus… Cela permet d'expliquer les artefacts sur les tendances.</p>
            <div class="eqrow"><div>${headSvg("C3")}</div><p class="small"><b>Qualité des électrodes</b> : pastilles vertes = signal correct ; reprendre une électrode qui se dégrade (ici C3).</p></div>
          </div><div class="banner dark">Signaler au médecin : détection de crise, changement de tendance, signe clinique</div></div></div>`,
      mount(el) {
        const root = el.querySelector(".pr");
        practice(root, [
          { prompt: "Vous commencez la toilette du patient : choisissez la catégorie…", target: "cat-Routine" },
          { prompt: "…puis l'annotation correspondante.", target: "an-toilette" },
          { prompt: "La toilette est finie : annotez-le.", target: "an-toilette terminée" },
        ], "Soins annotés : les artefacts seront expliqués sur les tendances.");
      },
    },
  ];

  function render(container, stepId) {
    const cur = STEPS.find((s) => s.id === stepId) || STEPS[0], k = STEPS.indexOf(cur);
    container.innerHTML = `<div class="layout">
      <nav class="side">${STEPS.map((s, i) => `<a href="#persyst/${s.id}" class="${s === cur ? "active" : ""}"><span class="sn">${i}</span>${s.short}</a>`).join("")}</nav>
      <article class="content"><div class="kicker">Régler Persyst · ${k}/${STEPS.length - 1}</div><h2>${cur.title}</h2>${cur.html()}
        <div class="pager">${k > 0 ? `<a class="btn" href="#persyst/${STEPS[k - 1].id}">‹ ${STEPS[k - 1].short}</a>` : "<span></span>"}${k < STEPS.length - 1 ? `<a class="btn primary" href="#persyst/${STEPS[k + 1].id}">${STEPS[k + 1].short} ›</a>` : `<a class="btn primary" href="#exercices/persyst">Quiz Persyst ›</a>`}</div>
        <p class="disclaimer">Schémas simplifiés réalisés d'après notre guide interne ; ils ne reproduisent pas l'interface exacte. Persyst® et ProFusion™ sont des marques de leurs propriétaires respectifs ; ce site n'y est pas affilié.</p></article></div>`;
    if (cur.mount) cur.mount(container.querySelector(".content"));
  }

  G.PERSYST = { render, STEPS };
})(window);
