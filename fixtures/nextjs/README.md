# Next.js fixture

This fixture runs the same scenarios against `semantic-values` 0.2.0 (`sv`) and `sealed-semantics` 0.5.2 (`ss`) in Next.js 16.5.1 with React 19.3.1. It runs each scenario under `next dev` and under `next build` plus `next start`.

## Run

```sh
cd ../.. && npm run build && npm pack --pack-destination fixtures/nextjs/vendor
cd fixtures/nextjs && mv vendor/semantic-values-*.tgz vendor/semantic-values.tgz && npm install
node run.mjs dev
node run.mjs prod
```

Each run writes `report-dev.json` or `report-prod.json`.

## Scenarios

- `rsc-handle`: a server component passes a decoded value to a client component as a prop.
- `rsc-encoded`: the server passes the encoded wire value and the client decodes it.
- `rsc-evidence`: the server passes a process value or mint as a prop.
- `hydrate-state`: the client component decodes during render, on the server and again in the browser.
- `identity-deps`: the component decodes on every render and uses the value as an effect dependency.
- `client-render-key`, `server-render-key`: the code uses a value as a string, for example as a key.
- `action-handle`, `action-encoded`: the client sends a decoded value or its wire value to a server action.
- `action-returns-handle`: a server action returns a decoded value.
- `client-evidence`: the client creates evidence and calls `JSON.stringify` on it.
- `edge`: an edge-runtime route handler decodes and reads a value.
- `hmr` (dev only): the runner edits the definition module, then reads a value that the component kept in state from before the edit.
