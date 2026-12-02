# J.A.R.V.I.S. 4.0 — INTELLIGENCE UPDATE (Windows 11 Desktop Edition)

Application de bureau Windows 11 optimisée pour **Lenovo IdeaPad 320-15IKB** (Intel Core i5-7200U / 8 Go RAM / Intel HD Graphics 620 / SSD 256 Go).

## Nouveautés J.A.R.V.I.S. 4.0 — Intelligence Update

- **Fiabilité vocale & Auto-récupération** :
  - Correction de la cause racine des erreurs rouges après 4 à 5 interactions vocales (historique Gemini normalisé en alternance stricte, bascule automatique sur `gemini-3.1-flash-lite` en cas de quota/503, et refroidissement TTS automatique sur la voix locale Windows).
  - Nettoyage complet des flux `AudioContext` et récupération automatique vers l'état Prêt.
- **JARVIS Vision (avec autorisation explicite)** :
  - Analyse votre écran uniquement sur votre demande explicite et après confirmation.
  - Trois modes dédiés : *Expliquer l'écran*, *Corriger une erreur*, et *Guider dans un logiciel*.
- **Mémoire intelligente persistante & personnalisable** :
  - Priorisation contextuelle, épinglage, niveaux d'importance, tags, recherche instantanée, import/export JSON et déduplication automatique.
- **Météo réelle de Casablanca & Briefing enrichi** :
  - Données météorologiques en direct via Open-Meteo (température, ressenti, vent, humidité, prévisions sur 3 jours), sans aucune simulation.
- **Assistant Voyage Espagne amélioré** :
  - Météo en direct des villes espagnoles (Madrid, Barcelone, Séville, Málaga, Valence), convertisseur bidirectionnel temps réel **MAD ↔ EUR**, checklist intelligente et compte à rebours dynamique (26 décembre 2026 par défaut).
- **Optimisation 8 Go RAM** :
  - Suspension des animations Canvas lorsque la fenêtre est masquée/minimisée, limite mémoire V8 Electron (`512 Mo`) et réduction des requêtes en arrière-plan.

## Mise à jour propre avec UPDATE.bat (recommandé)

Si vous utilisez déjà JARVIS 3.x :
1. Extrayez la nouvelle archive dans votre dossier JARVIS existant (ou un nouveau dossier).
2. Double-cliquez sur **`UPDATE.bat`** :
   - Sauvegarde automatiquement `%APPDATA%\JARVIS-Ultimate\` (`jarvis-memory.db`, `secrets.bin`, `google-tokens.bin`) et l'ancien code applicatif.
   - Met à jour les dépendances uniquement si nécessaire, recompile l'interface et exécute `tests/verify-core.js`.
   - Restaure automatiquement votre version précédente et vos données en cas d'erreur.

## Installation initiale & Exécutables

1. Double-cliquez sur **`install.bat`** lors de la première installation.
2. Double-cliquez sur **`start.bat`** pour lancer JARVIS 4.0.
3. Double-cliquez sur **`build.bat`** pour générer `dist-win\JARVIS-Setup.exe` et `dist-win\JARVIS-Portable.exe`.
