/* =====================================================================
   app.js — navigation par onglets (routage sur le hash de l'URL)
   #accueil · #persyst/<étape> · #formation/<module> · #exercices[/<type>]
   ===================================================================== */
(function (G) {
  "use strict";
  const main = document.getElementById("main");

  function home() {
    const sc = G.EXO.Store.all();
    const tot = Object.values(sc).reduce((a, s) => ({ c: a.c + s.cases, ok: a.ok + s.ok, n: a.n + s.n }), { c: 0, ok: 0, n: 0 });
    main.innerHTML = `<section class="hero"><div>
        <div class="kicker light">Neuro-anesthésie-réanimation · formation IDE et médecins</div>
        <h1>EEG quantifié en neuro-réa</h1>
        <p class="lead">Repérer les <b>crises</b> et l'<b>ischémie cérébrale retardée</b> sur les tendances, et savoir régler <b>Persyst</b> pas à pas. Les exemples sont des EEG synthétiques générés dans votre navigateur : chaque exercice est un cas nouveau.</p>
        <div class="btnrow"><a class="btn primary big" href="#exercices">S'entraîner</a><a class="btn ghost big" href="#persyst">Régler Persyst</a></div>
      </div><div class="hero-fig"></div></section>
      <section class="cards3">
        <a class="tile" href="#persyst"><span class="tile-n">1</span><h3>Régler Persyst</h3><p>Ouvrir, calculer, naviguer EEG ↔ tendances, choisir le panel et la baseline. Maquettes interactives : cliquez sur les bons boutons.</p></a>
        <a class="tile" href="#formation"><span class="tile-n">2</span><h3>Formation</h3><p>Du signal au spectre, spectrogramme, aEEG, crises, ICR, burst-suppression, post-ACR, artefacts. L'essentiel d'abord, les équations ensuite.</p></a>
        <a class="tile" href="#exercices"><span class="tile-n">3</span><h3>Exercices</h3><p>Cas tirés au sort, QCM, clic sur la figure, correction détaillée. ${tot.c ? `<b>Vous avez fait ${tot.c} cas (${Math.round((100 * tot.ok) / Math.max(1, tot.n))} % de bonnes réponses).</b>` : ""}</p></a>
      </section>
      <section class="two">
        <div class="card"><h3 class="teal">Parcours conseillé — IDE</h3><ol>
          <li><a href="#persyst/ouvrir">Persyst : ouvrir</a>, <a href="#persyst/calculer">calculer</a>, <a href="#persyst/naviguer">naviguer</a></li>
          <li><a href="#formation/spectrogramme">Lire un spectrogramme</a> et <a href="#formation/crises">les crises</a></li>
          <li><a href="#formation/icr">L'ICR</a> (cas A, B, pièges) et <a href="#formation/artefacts">les artefacts</a></li>
          <li><a href="#persyst/ide">Rôle de l'IDE</a> : annoter, électrodes, alerter</li>
          <li>Exercices : <a href="#exercices/spectro">spectrogramme</a>, <a href="#exercices/detect">barre rouge</a>, <a href="#exercices/ese">état de mal</a>, <a href="#exercices/icr">ADR</a>, <a href="#exercices/persyst">quiz Persyst</a></li></ol></div>
        <div class="card"><h3 class="blue">Parcours conseillé — médecins</h3><ol>
          <li>Tout le parcours IDE</li><li><a href="#persyst/panel">Panels</a>, <a href="#persyst/lire-vsb">Versus Baseline</a>, <a href="#persyst/baseline">baseline</a></li>
          <li>Modules <a href="#formation/fourier">Fourier</a>, <a href="#formation/aeeg">aEEG</a>, <a href="#formation/sedation">burst-suppression</a>, <a href="#formation/acr">post-ACR</a>, <a href="#formation/preuves">preuves</a></li>
          <li>Exercices : <a href="#exercices/raw">terminologie ACNS</a>, <a href="#exercices/vsb">Versus Baseline</a>, <a href="#exercices/bs">suppression</a></li></ol></div>
      </section>
      <section class="three">
        <div class="card dark center"><h4>Le qEEG trie</h4><p>l'EEG brut et le patient tranchent</p></div>
        <div class="card dark center"><h4>Comparer G et D</h4><p>unilatéral et durable = cérébral jusqu'à preuve du contraire</p></div>
        <div class="card dark center"><h4>Au moindre doute</h4><p>appeler le médecin</p></div>
      </section>`;
    setTimeout(() => {
      if (!main.querySelector(".hero-fig")) return;
      const R = new G.SYNTH.Record(1800, 5); R.seizure(480, 100, { A1: 180 }); R.seizure(1260, 85, { A1: 170 });
      const box = main.querySelector(".hero-fig");
      if (box) G.VIEWS.spectroFig(box, R.signals(), { colorbar: false });
    }, 30);
  }

  function exList() {
    const sc = G.EXO.Store.all();
    main.innerHTML = `<div class="page"><div class="kicker">Exercices</div><h2>S'entraîner sur des cas générés au hasard</h2>
      <p>Chaque exercice fabrique un EEG synthétique nouveau (scénario, côté, moment, durée tirés au sort), pose des questions, puis donne la correction détaillée avec le tracé annoté. Les scores restent dans ce navigateur.</p>
      <div class="btnrow"><button class="btn primary big" id="ex-rand">🎲 Exercice au hasard</button><button class="btn small" id="ex-reset">Réinitialiser mes scores</button></div>
      <div class="exgrid">${G.EXO.TYPES.map((t) => {
        const s = sc[t.id];
        return `<a class="extile" href="#exercices/${t.id}"><div class="ex-kicker">${t.tag} · ${t.level}</div><h3>${t.title}</h3><p>${t.desc}</p>
          <div class="ex-score">${s ? `${s.cases} cas · ${Math.round((100 * s.ok) / Math.max(1, s.n))} % de bonnes réponses` : "pas encore fait"}</div></a>`;
      }).join("")}</div></div>`;
    main.querySelector("#ex-rand").onclick = () => { location.hash = "#exercices/" + G.EXO.TYPES[Math.floor(Math.random() * G.EXO.TYPES.length)].id; };
    main.querySelector("#ex-reset").onclick = () => { if (confirm("Effacer vos scores enregistrés dans ce navigateur ?")) { G.EXO.Store.reset(); exList(); } };
  }

  function route() {
    const [tab, sub] = (location.hash.replace(/^#/, "") || "accueil").split("/");
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));
    if (tab === "persyst") G.PERSYST.render(main, sub);
    else if (tab === "formation") G.FORMATION.render(main, sub);
    else if (tab === "exercices") {
      if (sub && G.EXO.TYPES.some((t) => t.id === sub)) { main.innerHTML = `<div class="page ex"></div>`; G.EXO.run(main.querySelector(".ex"), sub); }
      else exList();
    } else home();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
})(window);
