# Mon Ciné

Application web pour trouver des films et des séries, suivre ce que tu regardes et lire tes propres vidéos, dans le navigateur.

**Version web modifiée de [Streambert](https://github.com/truelockmc/streambert) 2.7.0, de [truelockmc](https://github.com/truelockmc).**
Modifiée par Hasina, le 30 décembre 2026. Les changements sont résumés dans [NOTICE.md](NOTICE.md).

« Mon Ciné » est un nom provisoire : il se change à un seul endroit, dans [`src/config.js`](src/config.js).

## Ce que fait l'application

- Tendances, recherche, recommandations, fiches des films et des séries, saisons et épisodes, distribution, sagas
- Bandes-annonces officielles (YouTube, mode confidentialité renforcée)
- **Lecteurs externes** : choix et configuration dans le [guide des lecteurs](docs/lecteurs-externes.md).
- **Où regarder** : les services légaux qui proposent le titre dans ton pays (données JustWatch, via TMDB)
- **Films gratuits** : 34 films complets et légaux qui démarrent en un clic, puis la recherche dans les films du domaine public d'Internet Archive
- Bouton **Regarder** quand le film peut se lire dans l'application, **Où regarder** dans les autres cas
- Filtre **Lisibles maintenant** dans la recherche et la bibliothèque
- **Mes vidéos** : lecture de tes propres fichiers, avec sous-titres `.srt` et `.vtt`. Rien n'est envoyé sur internet
- Liste, historique, reprise de lecture, titres vus, épisode suivant, génériques d'anime (AniSkip)
- Limite d'âge, thèmes, couleurs, taille du texte, français et anglais
- Lecteur : reprise, changement de source, fenêtre flottante, vitesse, plein écran gardé d'un épisode à l'autre
- Clavier et manette, ordinateur et téléphone
- Sauvegarde et restauration. Une sauvegarde de l'application de bureau Streambert s'importe aussi

L'application n'a pas de serveur : tes données restent dans ton navigateur.

## Démarrer

Il faut [Node.js](https://nodejs.org) 20.19 ou plus récent.

```bash
npm install
npm run dev
```

Ouvre ensuite l'adresse affichée (en général `http://localhost:5173`).

### Le jeton TMDB

Les fiches viennent de [TMDB](https://www.themoviedb.org), avec un jeton gratuit :

1. Crée un compte sur [themoviedb.org](https://www.themoviedb.org/signup).
2. Ouvre [Paramètres → API](https://www.themoviedb.org/settings/api) et demande une clé pour un usage personnel.
3. Copie le **jeton d'accès en lecture à l'API** (le long texte qui commence par `eyJ`).
4. Colle-le dans l'application au premier lancement.

Le jeton est gardé dans ton navigateur. Ne l'écris jamais dans le code. Les pages Films gratuits et Mes vidéos marchent sans jeton.

## D'où viennent les films gratuits

| Source | Ce qui est pris | Pourquoi c'est permis |
|---|---|---|
| [Wikimedia Commons](https://commons.wikimedia.org) | 24 films du domaine public | Commons n'accepte que des œuvres libres ou du domaine public, et permet d'afficher ses fichiers sur d'autres sites |
| [Fondation Blender](https://studio.blender.org/films/), sur Commons | 10 films ouverts | Licence Creative Commons BY, © Blender Foundation |
| [Internet Archive](https://archive.org) | Recherche dans les films de 1963 et avant, déclarés du domaine public | Licence déclarée par la personne qui a mis le film en ligne |

La liste est dans [`src/data/freeFilms.js`](src/data/freeFilms.js). Le domaine public dépend du pays : vérifie les règles du tien avant de partager ou de réutiliser un film.

## Mettre à jour

```bash
git pull
npm install
npm run dev
```

## Mettre en ligne

```bash
npm run build
```

Le dossier `dist/` contient un site statique qui marche à n'importe quelle adresse, GitHub Pages compris. Si d'autres personnes l'utilisent, la licence demande qu'elles puissent obtenir le code source : mets l'adresse de ton dépôt dans `SOURCE_URL`, dans `src/config.js`, et rends le dépôt accessible.

## Navigateurs

| | Chrome, Edge (ordinateur) | Firefox, Safari, téléphones |
|---|---|---|
| Lire ses fichiers | oui | oui |
| Garder la liste des fichiers | oui | non, à rajouter à chaque visite |
| Ajouter un dossier entier | oui | non |
| Sauvegarde automatique dans un dossier | oui | un clic pour enregistrer le fichier |

Les fichiers MP4 (H.264) et WebM marchent le mieux. Les MKV, AVI et certains H.265 dépendent du navigateur.

## Tests

```bash
npm test
```

## Licence et crédits

Logiciel libre sous [GNU GPL version 3](LICENSE), sans garantie, comme l'original.

- © truelockmc — Streambert, le projet d'origine
- © 2026 Hasina — modifications de cette version

Polices [Bebas Neue](https://fonts.google.com/specimen/Bebas+Neue) et [DM Sans](https://fonts.google.com/specimen/DM+Sans), sous licence SIL Open Font.

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data by [JustWatch](https://www.justwatch.com). Free films hosted by [Wikimedia Commons](https://commons.wikimedia.org), including open movies © [Blender Foundation](https://studio.blender.org/films/) under a Creative Commons BY licence, and by the [Internet Archive](https://archive.org), declared public domain by the person who uploaded them. Anime data by [AniList](https://anilist.co) and [AniSkip](https://aniskip.com).
