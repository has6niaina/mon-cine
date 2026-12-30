# Lecteurs externes

Le bouton « Regarder » ouvre directement une source disponible dans l’application. Si aucune source locale ou libre n’est trouvée, le site affiche automatiquement un lecteur externe. Le choix manuel d’un fournisseur est mémorisé dans le navigateur.

## Utilisation

1. Lance le site et ouvre la fiche d’un film ou d’une série.
2. Clique sur « Regarder » ou sélectionne un épisode.
3. Le lecteur apparaît directement. Le menu permet de changer de fournisseur si nécessaire.

Lorsqu’un lecteur transmet un échec ou ne signale pas de lecture après un délai, le site essaie le suivant. Les lecteurs qui ne transmettent pas leur état ne peuvent pas être vérifiés automatiquement. Utilise « Essayer un autre lecteur » si nécessaire. Le navigateur ou le fournisseur peut demander un clic dans le lecteur pour démarrer la vidéo.

La disponibilité et les langues dépendent de chaque fournisseur.

## Fournisseurs

Les modèles d’intégration sont renseignés pour VidSrc, Vidfast, Vidlove, Vidrift, Vidnest, DeVideoSrc et Frembed. DeVideoSrc utilise l’identifiant IMDb récupéré auprès de TMDB. Les adresses des fournisseurs peuvent évoluer. Les modèles sont centralisés dans `src/utils/externalPlayers.js`.

Aether, KinoHub et HiAnime figurent dans la liste pour reprendre le menu de référence. Aucun modèle public adapté à ce projet n’a été identifié pour eux. Ils restent désactivés jusqu’à ce que tu disposes d’une intégration autorisée et de ses identifiants. HiAnime peut également nécessiter un identifiant propre à chaque épisode.

La progression est prise en charge pour VidSrc, Vidlove et Vidrift lorsque le lecteur transmet ses événements. Pour les autres, l’ouverture est enregistrée dans l’historique lorsque le cadre se charge et la progression reste manuelle. Un chargement du cadre ne garantit pas que la vidéo soit disponible.

## Ajouter ou modifier une intégration

1. Ouvre `src/externalPlayerConfig.js`.
2. Remplace la valeur `null` du fournisseur par les modèles d’URL fournis par celui-ci.
3. Renseigne `movie` pour les films et `tv` pour les épisodes. Tu peux omettre un type non pris en charge.
4. Si le fournisseur utilise ses propres identifiants, ajoute une correspondance dans `ids`.

L’exemple suivant utilise une adresse fictive. Remplace-la par celle de ton fournisseur.

```js
aether: {
  movie: "https://your-provider.example/movie/{providerId}",
  tv: "https://your-provider.example/tv/{providerId}/{season}/{episode}",
  ids: {
    "movie:123": "film-abc",
    "tv:456": "serie-def",
    "tv:456:1:2": "episode-xyz",
  },
},
```

Les variables disponibles sont `{tmdb}`, `{imdb}`, `{season}`, `{episode}` et `{providerId}`. Une correspondance d’épisode prend la priorité sur celle de la série. Pour un fournisseur qui accepte directement les identifiants TMDB, utilise simplement `{tmdb}` et laisse `ids` vide.

Tu peux aussi remplacer un modèle existant en ajoutant sa clé, par exemple `frembed`, dans la configuration. Utilise des adresses d’intégration HTTPS et vérifie les conditions d’utilisation et les droits de diffusion du fournisseur.

## Lancer et publier

Depuis le dossier du projet, avec Node.js 20.19 ou plus récent

```bash
npm install
npm run dev
```

Ouvre l’adresse affichée dans le terminal. Le jeton TMDB se configure au premier lancement comme indiqué dans le README.

Pour vérifier les tests et préparer la version à publier

```bash
npm test
npm run build
```

Le site généré se trouve dans `dist/`. Publie ce dossier avec ta méthode habituelle. Les changements de code doivent également être enregistrés et envoyés sur GitHub si ton hébergement déploie depuis le dépôt.

## Documentation des fournisseurs

Les modèles peuvent être ajustés si les fournisseurs changent leurs adresses.

- [VidSrc](https://vidsrc.sh/vidsrc/docs/)
- [Vidfast](https://vidfast.vc/)
- [Vidlove](https://vidlove.cc/)
- [Vidrift](https://vidrift.net/docs/)
- [Vidnest](https://vidnest.fun/)
- [DeVideoSrc](https://devideosrc.co/docs)
- [Frembed](https://frembed.pics/premium-webmaster)

Le modèle des épisodes Frembed reste à confirmer avec le fournisseur. La lecture réelle dépend de chaque service et n’est pas vérifiée par les tests automatisés du projet.
