# Next.js fixture

Next.js copies data between the server and the browser in several ways, and a value that depends on object identity can break when that happens. This fixture runs the same scenarios against `semantic-values` (`sv`) and `sealed-semantics` 0.5.2 (`ss`), in Next.js 16.5.1 with React 19.3.1. Each scenario runs under `next dev`, and under `next build` followed by `next start`.

## Run

```sh
cd ../.. && mkdir -p fixtures/nextjs/vendor && npm run build && npm pack --pack-destination fixtures/nextjs/vendor
cd fixtures/nextjs && mv vendor/semantic-values-*.tgz vendor/semantic-values.tgz && npm install
# npm caches file: tarballs by their hash. After you pack again, move node_modules/semantic-values
# somewhere else and run:
# npm install --no-save --no-package-lock ./vendor/semantic-values.tgz
node run.mjs dev
node run.mjs prod
```

Each run writes `report-dev.json` or `report-prod.json`.

## Scenarios

- `rsc-handle`: a server component passes a decoded value to a client component as a prop.
- `rsc-encoded`: the server passes the encoded wire value, and the client decodes it.
- `rsc-evidence`: the server passes a mint (in `sealed-semantics`, a process value) as a prop.
- `hydrate-state`: the client component decodes during render, first on the server and then again in the browser.
- `identity-deps`: the component decodes on every render and uses the value in a React effect's dependency list.
- `client-render-key`, `server-render-key`: the code uses a value as a string, for example as a React `key`.
- `action-handle`, `action-encoded`: the client sends a decoded value, or its wire value, to a server action.
- `action-returns-handle`: a server action returns a decoded value.
- `client-evidence`: the client creates a mint and calls `JSON.stringify` on it.
- `edge`: a route handler that runs in the edge runtime decodes and reads a value.
- `hmr` (dev only): the runner edits the definition module while the page is open, then reads a value that the component kept in state from before the edit.

## Results for semantic-values 0.3.0

- Brands are plain strings at runtime. `rsc-handle`, `action-handle`, `action-returns-handle`, `hydrate-state`, the render-key scenarios and `edge` all pass in dev and prod. `is` and `read` succeed on the copy that arrives.
- `hmr` passes: the reloaded definition accepts a value that was kept from before the edit.
- `identity-deps` no longer re-renders forever. Equal strings are equal, so the effect dependency doesn't change between renders.
- Mints fail loudly, as intended. `rsc-evidence` returns an HTTP 500 error. In dev the page shows the library's message; in prod it only shows "React error #441", because React hides server error messages in production. `client-evidence` throws on `JSON.stringify`.

In 0.2.0, brands (then called data values) were opaque handles. When Next.js passed them as RSC props or through server actions, their `toJSON` method turned them into plain strings. After that, `is` returned `false` and `read` threw. Hot reload also broke them, because the reloaded definition didn't recognize handles from before, and `identity-deps` re-rendered forever because each decode produced a new object.
