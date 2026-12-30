# External players

Select **Watch** on a film or series page to open the player. Use the source
button over the video to switch providers. Mon Ciné remembers your choice in
the browser.

When a provider reports a playback failure, or a supported player never
reports playback within the timeout, Mon Ciné tries the next available
provider. Players that do not report their state cannot be checked
automatically. The browser or provider may still require a click to start
playback. Availability and languages vary by provider.

## Configured providers

URL templates are included for VidSrc, Vidfast, Vidlove, Vidrift, Vidnest,
DeVideoSrc, and Frembed. DeVideoSrc uses an IMDb ID fetched from TMDB.
Provider URLs may change.

Aether, KinoHub, and HiAnime have no built-in URL templates. KinoHub and
HiAnime can be configured from the source menu by selecting the provider and
entering the HTTPS embed URL supplied for that title or episode. The link is
saved in the current browser and can be edited or removed from the same menu.
Each episode needs its own link. A regular watch-page URL may not work in an
embedded player. Aether can be configured in the source file as described
below.

VidSrc, Vidlove, and Vidrift can report playback progress when their embedded
players send events. Mon Ciné shows 10-second rewind and forward controls
after it receives a usable playback position and duration.

When intro timings are available, these players can also use manual or
automatic skipping. Set custom timings from the source menu, or use available
anime timings. Other providers may require their own controls and manual
progress tracking. Loading an embedded frame does not guarantee that the
video is available.

## Configure a provider

Edit src/externalPlayerConfig.js and replace a provider's null value with
the URL templates supplied by that provider. Set movie, tv, or both. If the
provider uses its own IDs, add a mapping in ids.

This example uses a placeholder address.

~~~js
aether: {
  movie: "https://your-provider.example/movie/{providerId}",
  tv: "https://your-provider.example/tv/{providerId}/{season}/{episode}",
  ids: {
    "movie:123": "film-abc",
    "tv:456": "series-def",
    "tv:456:1:2": "episode-xyz",
  },
},
~~~

Supported placeholders are {tmdb}, {imdb}, {season}, {episode}, and
{providerId}. Episode mappings take precedence over series mappings. For a
provider that accepts TMDB IDs, use {tmdb} and omit ids.

You can override an existing template by adding its key, such as frembed, to
the configuration. Use the provider's authorized HTTPS embed URLs and check
its terms and distribution rights.

## Provider references

- [VidSrc](https://vidsrc.sh/vidsrc/docs/)
- [Vidfast](https://vidfast.vc/)
- [Vidlove](https://vidlove.cc/)
- [Vidrift](https://vidrift.net/docs/)
- [Vidnest](https://vidnest.fun/)
- [DeVideoSrc](https://devideosrc.co/docs)
- [Frembed](https://frembed.pics/premium-webmaster)

The Frembed episode template still needs confirmation from the provider.
Automated project tests do not verify real-world playback.
