# Code Red

AI build environment. Describe an app, site or game. Claude writes it, and it runs in the live preview.

## Run it

Needs Node 20.6 or later. There is nothing to install.

```sh
cp .env.example .env   # add your Anthropic API key and choose an access code
npm run dev            # http://localhost:3000
```

`npm start` reads settings from the host's environment. `npm test` runs the server tests.

## Parts

| Path | What it does |
| --- | --- |
| `public/index.html` | The whole interface: prompt, live preview, build log, node map, telemetry, files |
| `public/demos/` | The three example builds |
| `server.mjs` | Serves `public/` and streams builds from the Claude API |

## Hosting

The host must run Node. A static host serves the site and examples, but not live builds. Set `ANTHROPIC_API_KEY` and `CODE_RED_ACCESS_CODE` as secrets there, never in the repo.

Builds run in a sandboxed frame with no access to the page, its storage or the access code.

## Limits

- Each build is one HTML file.
- Projects are saved in the visitor's browser only.
- There are no user accounts or billing. One shared access code protects the API key.
