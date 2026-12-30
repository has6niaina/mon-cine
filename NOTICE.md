# Notice of modification (GPL-3.0, section 5)

This program is a modified version of **Streambert 2.7.0** by **truelockmc**
(<https://github.com/truelockmc/streambert>, commit `b61acee`), a desktop
application released under the GNU General Public License version 3.

- Original work: © truelockmc
- Modifications: © 2026 Hasina, made on 2026-12-30

It is distributed under the same licence, GPL-3.0, without any warranty. See
[LICENSE](LICENSE).

## What changed

- Added configurable external players, an in-player source selector, direct playback preferences, and a featured-film navigator.
- Added custom intro timings and manual progress controls for films and episodes.

- Runs in a web browser instead of Electron. Data is kept in the browser
  (localStorage, IndexedDB), pages have their own address, and the layout
  adapts to phones.
- Kept from the original, with adaptations: home, search, film and series
  pages, library, settings, themes, keyboard and controller navigation,
  autoplay, intro skip, backup format.
- New: video player for the user's own files with subtitles, "My videos" page,
  "Free films" page (Wikimedia Commons, Blender Foundation open movies and
  Internet Archive public-domain films), "playable now" filter, "where to
  watch" (TMDB and JustWatch), French translation, new name and logo.
- Removed: the original streaming sources, scrapers, video downloader, subtitle
  download services, Discord presence, installer and updater, and the parts that
  only make sense in a desktop window.
