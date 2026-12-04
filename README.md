# Forge 3D — Génération IA texte → 3D

Application web type [Meshy AI](https://www.meshy.ai/) : décrivez un objet en texte, l'IA génère un
modèle 3D texturé, visualisable en temps réel et exportable en **GLB, OBJ, FBX, STL et USDZ**.

Propulsée par l'[API Meshy v2](https://docs.meshy.ai/en/api/text-to-3d) (Meshy 7.1, Meshy 6,
topologie intelligente T2/T2.5), avec :

- **Générateur de prompts** : modèle IA, modèle de texturation, guide de texture, topologie
  (triangles/quads), nombre de polygones cibles, cartes PBR.
- **Galerie de créations** avec statuts et progression en temps réel (polling toutes les 4 s),
  historique conservé localement dans le navigateur.
- **Viewer 3D intégré** (`<model-viewer>` / Web Components) : rotation, zoom, éclairage PBR.
- **Téléchargements proxifiés** par le serveur : la clé API ne quitte jamais le backend et les
  fichiers signés Meshy (qui expirent sous 3 jours) restent téléchargeables via l'app.
- Interface en français, thème sombre, responsive.

## Prérequis

- Node.js 20+
- Une clé API Meshy : créez un compte sur [meshy.ai](https://www.meshy.ai/) puis récupérez votre
  clé dans **Profile → API Keys**. La génération consomme des crédits selon votre plan.

## Installation

```bash
npm install
cp .env.example .env.local
```

Éditez `.env.local` et renseignez votre clé :

```
MESHY_API_KEY=votre_cle_api_meshy
```

## Lancement

```bash
npm run dev
```

Ouvrez [http://localhost:3000](http://localhost:3000), décrivez un modèle, cliquez sur
**Générer le modèle 3D** et suivez la progression dans la galerie.

## Architecture

```
src/
├── app/
│   ├── api/
│   │   ├── generate/route.ts    # POST : crée une tâche Text-to-3D chez Meshy
│   │   ├── tasks/[id]/route.ts  # GET  : statut / progression / résultats d'une tâche
│   │   ├── download/route.ts    # GET  : proxy de téléchargement (GLB, OBJ, FBX, STL, USDZ)
│   │   └── health/route.ts      # GET  : vérifie que la clé API est configurée
│   ├── layout.tsx               # Thème, métadonnées
│   └── page.tsx                 # UI principale (générateur, galerie, modal viewer)
├── components/
│   └── ModelViewer.tsx          # Enveloppe du web component <model-viewer>
└── lib/
    ├── meshy.ts                 # Client API Meshy côté serveur (clé jamais exposée)
    └── types.ts                 # Types partagés et options de modèles
```

## Notes

- Meshy conserve les tâches terminées **3 jours** : téléchargez vos fichiers à temps.
- Les tâches `mode: preview/refine` sont dépréciées : l'app utilise la génération **one-call**
  (`should_texture` + `texture_model`), comme recommandé par Meshy.
- La topologie « quads » n'est pas applicable aux modèles à topologie intelligente (T2/T2.5) ;
  l'option est désactivée automatiquement.
