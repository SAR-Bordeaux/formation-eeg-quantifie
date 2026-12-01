# formation-eeg-quantifie

Application web d'aide à la formation à l'**EEG quantifié (qEEG) en neuro-réanimation** pour les IDE et les médecins du service :
détection des **crises** et de l'**ischémie cérébrale retardée (ICR)**, et utilisation de **Persyst** sous ProFusion.

Tous les tracés sont des **signaux synthétiques** générés dans le navigateur (aucune donnée de patient).

## Les trois onglets

| Onglet | Contenu |
|---|---|
| **Régler Persyst** | Pas-à-pas en 9 étapes (ouvrir, calculer, naviguer, barre d'outils, panels, Versus Baseline, baseline, aide-mémoire, rôle de l'IDE), avec des maquettes simplifiées et un **mode entraînement** où l'on clique sur les bons boutons. L'étape « Naviguer » contient un *split screen* simulé : cliquer sur le spectrogramme affiche l'EEG brut correspondant. |
| **Formation** | 11 modules : pourquoi quantifier, du signal au spectre (interactif), spectrogramme, aEEG, crises (terminologie ACNS 2021), ICR (ADR, RAV, Versus Baseline, pièges), sédation et burst-suppression, post-arrêt cardiaque, artefacts, preuves et références, organisation pratique. Chaque module commence par « L'essentiel » ; les équations se trouvent dans « Pour aller plus loin ». |
| **Exercices** | 9 types de cas **tirés au sort** à chaque fois, avec QCM, clic sur la figure, correction détaillée et tracé annoté : spectrogramme, barre rouge de détection, état de mal (charge critique), EEG brut (LPD, GPD, LRDA, crise, artefacts), aEEG, ADR/RAV sur 14 jours, carte Versus Baseline, suppression et burst-suppression, quiz Persyst. Les scores restent dans le navigateur. |

Chaque cas porte un numéro (« cas n° … ») qui permet de le retrouver à l'identique : le générateur est déterministe pour une graine donnée.

## Utilisation

- **En local** : ouvrir `index.html` dans un navigateur. Aucune installation, aucun serveur, aucune dépendance externe : fonctionne hors ligne.
- **En ligne** : https://sar-bordeaux.github.io/formation-eeg-quantifie/ (GitHub Pages, branche `main`, dossier `/ (root)`), aussi accessible depuis le [portail des applications du SAR](https://sar-bordeaux.github.io/). Installable sur téléphone (« Sur l'écran d'accueil »).

## Architecture (HTML/CSS/JavaScript, sans compilation)

| Fichier | Rôle |
|---|---|
| `js/dsp.js` | Traitement du signal : PRNG reproductible, FFT radix-2, bruits formés (1/f, bande étroite, EMG), filtre Butterworth 2–15 Hz (aller-retour), spectrogramme (Hann, µV²/Hz), aEEG, échelle semi-log, ratio de suppression |
| `js/synth.js` | Port JavaScript de `tools/eeg_synth.py` (classe `Record` : crises, mâchonnement, soins, EMG, électrode, bolus ; burst-suppression), plus LPD/GPD/LRDA et « pops » d'électrode |
| `js/trends.js` | Modèle de tendances sur plusieurs jours (ADR, RAV, pointes, log-puissance par quadrant et fréquence) ; les z-scores Versus Baseline sont calculés à partir de la baseline choisie (automatique ou manuelle) |
| `js/plots.js`, `js/views.js` | Tracés sur canvas (spectrogramme turbo, aEEG, EEG brut, courbes, cartes z), redessinés à la largeur de l'écran (mobile compris) |
| `js/exercises.js` | Générateurs de cas, banque de questions, moteur de QCM, score |
| `js/persyst.js`, `js/formation.js`, `js/app.js` | Contenu des onglets et navigation (`#persyst/…`, `#formation/…`, `#exercices/…`) |
| `tools/` | Scripts Python d'origine (référence du portage) |

Validation du portage : sur le même scénario (enregistrement de 30 min avec deux crises), les marges aEEG médianes en JavaScript (fond 11,0–22,8 µV ; crise 54,3–89,4 µV ; post-critique 6,7–15,3 µV) sont proches de celles du Python (9,7–20,7 ; 54,4–87,1 ; 6,1–12,1 µV). Les écarts viennent de la différence de générateur aléatoire. Pour une cible de 75 % de suppression, le ratio de suppression médian obtenu est de 67,5 % dans les deux versions.

## Pour modifier

- **Texte des modules** : `js/formation.js` (tableau `MODULES`). **Étapes Persyst** : `js/persyst.js` (tableau `STEPS`).
- **Questions du quiz Persyst** : tableau `PQ` dans `js/exercises.js` (question, bonne réponse, 3 distracteurs, explication).
- **Nouveau type d'exercice** : écrire une fonction `build(seed, env)` qui dessine ses figures dans `env.figBox` et renvoie `{ context, questions, debrief, reveal }`, puis l'ajouter au tableau `TYPES`.

## Avertissement

Outil pédagogique. Il ne remplace ni la relecture par un neurophysiologiste, ni l'examen clinique, ni les procédures du service.
Les maquettes d'interface sont des schémas simplifiés. Persyst® et ProFusion™ sont des marques de leurs propriétaires respectifs ; ce projet n'y est pas affilié.
