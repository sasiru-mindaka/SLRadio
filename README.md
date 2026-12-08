# SL Radio Live

A dark-themed, in-browser Sri Lankan FM radio player with search, language
filters, and a Spotify-style mobile "now playing" panel.

Pure HTML, CSS and JavaScript — no build step, no npm, no Node.js. Ready to
publish as-is on GitHub Pages or any static host.

## Project structure

```
radio/
├── index.html              # page shell only — no station data, no stream URLs
├── css/
│   └── radio.css
├── assets/
│   ├── data/stations.js     # station list, plain JS array, one comment per channel
│   └── icons/default-logo.svg
├── dist/                     # plain ES module JavaScript (edit directly)
│   ├── types.js
│   ├── data.js                # fetches + validates the station list
│   ├── dom.js                  # element lookups
│   ├── render.js                 # builds channel tiles from station data
│   ├── messages.js                # loading/error/offline overlay
│   ├── fullscreen.js               # mobile full-screen player panel + swipe-to-close
│   ├── player.js                    # playback: connect, reconnect, timeouts, errors
│   ├── filters.js                     # search box + language filter buttons
│   └── main.js                         # wires everything together on page load
└── LICENSE
```

## Running locally

No install step of any kind. Just serve the folder with any static file
server (not `file://`, since the station list is loaded with `fetch`):

```sh
python3 -m http.server 8080
```

then visit `http://localhost:8080`.

## Publishing on GitHub Pages

Commit this `radio/` folder (or its contents, if it's the repo root) and
turn on GitHub Pages for the branch — no build/deploy action needed, since
everything here is already plain, static HTML/CSS/JS.

## Station list

`index.html` only contains the page layout — an empty `#channel-grid` div.
Every channel (name, language, logo, stream URL) lives in plain sight in
`assets/data/stations.js`, one `// Channel Name` comment per entry, so it's
easy to open and add/remove/edit a station by hand:

```js
// Hiru FM
{
  name: "Hiru FM",
  lang: "si",
  logo: "https://...",
  img: "https://...",
  stream: "https://radio.lotustechnologieslk.net:2020/stream/hirufmgarden/stream/1/",
},
```

`dist/data.js` imports this list directly (no `fetch`, no encoding) and
validates every entry (required fields present, `stream`/`logo`/`img` must be
well-formed `https://` URLs) before anything touches the page. The grid
itself is built with DOM APIs (`document.createElement`, not `innerHTML`),
so a station's data can never be interpreted as markup — only ever as text
or as an attribute value.

Because stream URLs are plain text here rather than hidden, remember that
anyone using the site can already see them in the Network tab regardless —
the audio has to reach the `<audio>` element somehow, so there was never
real secrecy to begin with, only obfuscation. Nothing about security is
lost by keeping the list readable.

## Security hardening in this version

- **Content-Security-Policy** meta tag, default-deny: `default-src 'none'`
  with every needed resource type opted back in explicitly (`script-src
  'self'`, `style-src`/`font-src` limited to Google Fonts + cdnjs,
  `media-src https:` only, `img-src 'self' https: data:` — every bundled
  station's `logo`/`img`/`stream` is `https://`), no inline scripts, no
  `<object>`/`<embed>`, no framing by other sites (`frame-ancestors 'none'`),
  no form submissions (`form-action 'none'`), no network fetches at all
  (there's no `connect-src` entry left — the station list is a static
  import, not a `fetch`), and `upgrade-insecure-requests`.
- **Subresource Integrity (SRI)** hash on the Font Awesome stylesheet, so a
  compromised CDN can't silently swap in different CSS/JS.
- `referrer` meta tag plus `referrerpolicy="no-referrer"` /
  `crossorigin="anonymous"` on third-party resources, so station logos and
  CDN assets never leak this site's URL.
- No `innerHTML` anywhere station data flows through — tiles are built
  node-by-node with `textContent`/`createElement`.
- Station payload is validated before use (shape check + URL parsing) rather
  than trusted blindly.
- No third-party or inline `<script>` of any kind — only the same-origin
  `dist/*.js` ES modules referenced from `index.html`.

## Browser support

Any modern evergreen browser (native ES modules, `fetch`, `<audio>`). No
bundler, no transpilation, no server-side code of any kind.
