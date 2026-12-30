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
- Rewind or advance 10 seconds with the large buttons in the middle of the player.
- Skip an intro manually or automatically, at times that belong to the video being played. See [Skipping the intro](#skipping-the-intro).
- Watch in English first, even when the app is in French. See [Films in English](#films-in-english).
- Download the free films, with a choice of quality and format. See [Downloading free films](#downloading-free-films).
- Explore curated free films and see viewing availability from JustWatch through TMDB.
- Play personal videos with subtitles. Selected files remain on your device.
- Use it on phones, tablets and wide screens, upright or on their side.
- Customize themes, language, home layout, age limits, and navigation preferences.
- Export and restore a backup of your browser data.

KinoHub and HiAnime can be configured with a provider-supplied HTTPS embed URL for each title or episode. These links are saved in the current browser. See the [player guide](docs/external-players.md) for details.

### Skipping the intro

In the app's own player (free films and personal videos), the times come from the first of these sources that knows the video:

1. the times you typed in from the player menu;
2. the times checked on the pictures of the built-in free films;
3. the chapters written in your file ("Opening", "Intro", "Générique"...);
4. AniSkip, for the first season of an anime;
5. TheIntroDB, for films and series;
6. the comparison with another episode of the same season among your videos, done in the browser.

Times from AniSkip and TheIntroDB are used only when the length of the video matches. When no source knows the video, no button appears: use "Set times" in the player menu.

### Films in English

In the app's own players, whatever the language of the interface:

- **Trailers**: the English one from TMDB, or the one in the language of the pages when there is none.
- **Built-in free films**: original English versions. *Nosferatu* starts with a copy whose title cards are in English. *The Cabinet of Dr. Caligari* starts with the complete film, in German with English subtitles; a shorter copy with English title cards is in the player menu.
- **Internet Archive**: copies marked as English come first. Copies marked as dubbed or in another language are left out of the browsing page, and come last on a film's page. Most items do not give their language.
- **Your own files**: when a file has several sound tracks, the English one is turned on in Safari. Chrome, Edge and Firefox always play the first track; the player then tells you that an English one exists.

### Downloading free films

The **Download** button appears on films hosted by Wikimedia Commons and the Internet Archive. The list shows the files that exist on the site, with their quality, format and size. The Internet Archive is slow to send files to other sites, so each of its files also has a button that opens it in a tab, to be saved from the browser's File menu.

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
- Viewing availability from [JustWatch](https://www.justwatch.com/). Anime data and timings from [AniList](https://anilist.co/) and [AniSkip](https://aniskip.com/). Film and series intro timings from [TheIntroDB](https://theintrodb.org/).
- Free films from [Wikimedia Commons](https://commons.wikimedia.org/), [Internet Archive](https://archive.org/), and [Blender Foundation](https://studio.blender.org/films/). Rights vary by title and location. Blender Foundation open movies use Creative Commons BY.
- Bebas Neue and DM Sans fonts are distributed under the SIL Open Font License.
