# Mon Ciné

A web app for discovering films and series, keeping a watchlist, and playing
available videos. Mon Ciné is a web adaptation of
[Streambert](https://github.com/truelockmc/streambert) 2.7.0 by
[truelockmc](https://github.com/truelockmc). See [NOTICE.md](NOTICE.md) for
credits and modification details.

## Features

- Browse trends, search for titles, explore recommendations, cast, collections,
  seasons, and episodes.
- Watch official trailers and see legal viewing options from JustWatch via TMDB.
- Play curated free films from Wikimedia Commons and Blender Foundation, or
  explore public-domain results from the Internet Archive. Rights can vary by
  country and edition.
- Open available external players directly and switch sources from the player
  menu. Availability and playback controls depend on the provider. See the
  [external player guide](docs/external-players.md).
- Configure KinoHub and HiAnime with a provider-supplied embed URL for each
  title or episode. These links are saved in the current browser.
- Play personal videos with subtitles. Files selected in My Videos stay on
  your device.
- Use **Ad-free** to prefer direct playback of curated free videos and personal
  files. A file may already contain ads. If no direct source is available,
  turn the option off to choose an external player.
- Set intro times from the player menu. For series, times can be applied to an
  episode or a season. Available anime timings come from AniSkip. The skip
  button and automatic mode work in the built-in player and in Vidlove when it
  reports playback time.
- Save progress, resume playback, mark titles as watched, and use the 25%,
  50%, 75%, and 100% progress buttons. External players vary in their ability
  to seek. When seeking is unavailable, a manual mark is saved and automatic
  updates pause until the player is reopened.
- Use themes, keyboard and controller navigation, age limits, and English or
  French. Back up and restore your browser data.

The app is static. Preferences and watch data are stored in your browser.

## Getting started

Install [Node.js](https://nodejs.org) 20.19 or newer, then run

~~~bash
npm install
npm run dev
~~~

Open the address printed in the terminal, usually http://localhost:5173.

### TMDB access token

1. Create an account at [TMDB](https://www.themoviedb.org/signup).
2. Open [Settings → API](https://www.themoviedb.org/settings/api) and request
   an API key for personal use.
3. Copy the **API Read Access Token**, the long value beginning with eyJ.
4. Paste it into Mon Ciné when prompted.

The token is stored in your browser. Do not commit it to the repository.
Free Films and My Videos can be opened without a token.

## Updating a local copy

~~~bash
git pull
npm install
npm run dev
~~~

If you have local changes, save them before pulling.

## Testing and publishing

~~~bash
npm test
npm run build
~~~

The production site is generated in dist/. Publish that directory using your
static hosting service. The build uses relative asset paths and can also be
hosted under a GitHub Pages project path.

## Credits

Curated free films are listed in src/data/freeFilms.js. Open movies by
[Blender Foundation](https://studio.blender.org/films/) are available under
Creative Commons BY. Check each source page for its terms and applicable
rights before sharing a film.

This product uses the TMDB API but is not endorsed or certified by TMDB.
Viewing availability is provided by [JustWatch](https://www.justwatch.com).
Anime data comes from [AniList](https://anilist.co) and
[AniSkip](https://aniskip.com). Fonts are Bebas Neue and DM Sans under the
SIL Open Font License.

The project is distributed under [GPL-3.0](LICENSE).
