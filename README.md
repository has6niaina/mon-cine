# Mon Ciné

**Version 1.0.0 · First Mon Ciné release**

Mon Ciné is a web app for discovering films and series, organizing a personal watchlist, and keeping track of playback. It brings browsing, a personal library, and viewing preferences together in a responsive interface.

## Interface

![Mon Ciné settings showing the version, license and TMDB configuration](docs/screenshots/settings.jpg)

The setup screen includes a built-in guide to getting a TMDB read access token.

![Mon Ciné setup screen with the getting started guide expanded](docs/screenshots/setup.jpg)

## Features

- Browse films and series, search the catalog, and explore cast, collections, seasons, and episodes.
- Save titles, review watch history, resume playback, and mark progress at 25%, 50%, 75%, or 100%.
- Open a player from a title page and switch sources from the player menu. Availability and playback controls depend on the provider.
- Rewind or advance 10 seconds from the player. Skip an intro manually or automatically when timings and player support are available.
- Explore curated free films and see viewing availability from JustWatch through TMDB.
- Play personal videos with subtitles. Selected files remain on your device.
- Customize themes, language, home layout, age limits, and navigation preferences.
- Export and restore a backup of your browser data.

KinoHub and HiAnime can be configured with a provider-supplied HTTPS embed URL for each title or episode. These links are saved in the current browser. See the [player guide](docs/external-players.md) for details.

## Installation

### Requirements

- Node.js 20.19 or newer
- npm
- A modern web browser

Clone the project and start the development server.

~~~bash
git clone https://github.com/has6niaina/mon-cine.git
cd mon-cine
npm install
npm run dev
~~~

Open the local address printed in the terminal.

### TMDB setup

A TMDB read access token is needed for the movie and series catalog.

1. [Create a TMDB account](https://www.themoviedb.org/signup) or sign in.
2. Open [TMDB API settings](https://www.themoviedb.org/settings/api) and request an API key if needed.
3. Copy the **API Read Access Token** from the API settings page. Use the long token, not the shorter API key.
4. Paste it into Mon Ciné and confirm.

The same steps are available under **Getting started** on the setup screen and in **Settings → General**. The token is stored in the current browser and is excluded from exported backups. Free films and personal videos can be opened without a token.

For more information, see the [TMDB getting started documentation](https://developer.themoviedb.org/docs/getting-started).

For a public deployment and custom domain, see the [deployment guide](docs/deployment.md).

## Development

~~~bash
npm test
npm run build
npm run preview
~~~

The production build is written to `dist/`. Mon Ciné is a static web app and uses relative asset paths, so the build can be deployed to a static host, including a GitHub Pages project path.

To update a local checkout, save any local changes before running

~~~bash
git pull
npm install
npm run dev
~~~

## Data and playback

Preferences, watch history, and saved titles are stored in the browser. Clearing browser data can remove them. Use **Settings → Backup & Restore** to keep a copy.

External players vary in availability and may require interaction before playback. Some cannot report playback progress or support seeking. In those cases, use the manual progress controls. Check the terms and rights applicable to any media you use.

## Project and license

Copyright © 2026 Hasina for the Mon Ciné contributions.

Mon Ciné is distributed under the [GNU General Public License v3.0](LICENSE). See [NOTICE.md](NOTICE.md) for original copyright, third-party credits, and modification notices.

### Data and media credits

- Film and series data from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API and is not endorsed or certified by TMDB.
- Viewing availability from [JustWatch](https://www.justwatch.com/). Anime data and timings from [AniList](https://anilist.co/) and [AniSkip](https://aniskip.com/).
- Free films from [Wikimedia Commons](https://commons.wikimedia.org/), [Internet Archive](https://archive.org/), and [Blender Foundation](https://studio.blender.org/films/). Rights vary by title and location. Blender Foundation open movies use Creative Commons BY.
- Bebas Neue and DM Sans fonts are distributed under the SIL Open Font License.
