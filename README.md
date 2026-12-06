# SL Radio Live

A dark-themed, in-browser Sri Lankan FM radio player with search, language
filters, and a Spotify-style mobile "now playing" panel.

## Project structure

```
radio/
├── index.html              # page shell only — no station data, no stream URLs
├── css/
│   └── radio.css
├── assets/
│   ├── data/stations.dat    # station list, base64-encoded, fetched at runtime
│   └── icons/default-logo.svg
├── src/                      # TypeScript source (edit this)
│   ├── types.ts              # shared types
│   ├── data.ts                # fetches + validates the station list
│   ├── dom.ts                 # typed element lookups
│   ├── render.ts              # builds channel tiles from station data
│   ├── messages.ts            # loading/error/offline overlay
│   ├── fullscreen.ts           # mobile full-screen player panel + swipe-to-close
│   ├── player.ts                # playback: connect, reconnect, timeouts, errors
│   ├── filters.ts                # search box + language filter buttons
│   └── main.ts                    # wires everything together on page load
├── dist/                     # compiled output (generated, do not edit by hand)
├── tsconfig.json
├── build.sh                  # compiles src/ -> dist/
└── LICENSE
```

## Building

No npm install, no `node_modules`, no `package.json`. The only dependency is
the TypeScript compiler itself (`tsc`), installed once however you like
(`npm install -g typescript`, your OS package manager, etc.). After that:

```sh
./build.sh
```

This runs `tsc -p tsconfig.json` and writes plain ES module JavaScript to
`dist/`. Open `index.html` through a local web server (not `file://`, since
the station list is loaded with `fetch`) — for example:

```sh
python3 -m http.server 8080
```

then visit `http://localhost:8080`.

## How the station list is kept out of the page source

The original version embedded every channel's name, logo, and stream URL as
`data-*` attributes directly in `index.html`, so a plain "View Page Source"
(Ctrl+U) showed every stream URL in plain text.

Now:

- `index.html` only contains the page layout — an empty `#channel-grid` div.
- The channel list lives in `assets/data/stations.dat`, a base64-encoded JSON
  payload, fetched by `dist/data.js` and decoded in memory.
- The grid is built with DOM APIs (`document.createElement`, not
  `innerHTML`), so station data can never be interpreted as markup.
- Fetched station entries are validated (required fields present, stream URL
  is a well-formed `http`/`https` URL) before anything touches the page.

**Honest limitation:** this keeps the URLs out of Ctrl+U and out of a casual
"save page as", but it is *obfuscation*, not real access control. Anyone who
opens the browser's Network tab, or simply decodes the base64 payload, can
still recover every stream URL — the audio has to reach the `<audio>` element
somehow, and a public radio player can't hide that from its own user. If you
need the URLs to be genuinely private, they need to sit behind a server-side
proxy that you control, not client-side JavaScript.

## Other hardening in this version

- **Content-Security-Policy** meta tag: scripts only from the same origin,
  no inline scripts, no `<object>`/`<embed>`, no framing by other sites.
- **Subresource Integrity (SRI)** hash on the Font Awesome stylesheet, so a
  compromised CDN can't silently swap in different CSS/JS.
- `referrerpolicy="no-referrer"` and `crossorigin="anonymous"` on
  third-party resources.
- No `innerHTML` anywhere station data flows through — tiles are built
  node-by-node.
- Station payload is validated before use (shape check + URL parsing) rather
  than trusted blindly.
- TypeScript `strict` mode end to end, so a whole class of null-reference
  and type-mismatch bugs are caught at compile time instead of at runtime.

## Browser support

Any modern evergreen browser (native ES modules, `fetch`, `<audio>`). No
bundler, no transpilation beyond what `tsc` itself does.
