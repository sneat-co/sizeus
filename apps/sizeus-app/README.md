# sizeus-app — the standalone SizeChart product (sizechart.app)

This app is the standalone surface of the **sizeus** extension, branded
**SizeChart** and served at **sizechart.app** (the brand/domain differ from the
extension id on purpose: the app id stays `sizeus`, the platform extension id).

## One model, two surfaces

Verifies: sizeus#ac:one-model-two-surfaces

The same size records and history are visible from two surfaces:

1. **Sneat.app extension** — sneat-apps mounts `space/.../sizes` (space Sizes
   matrix) and `contact/:contactID/sizes` (contact Sizes aspect) from the same
   `@sneat/extension-sizeus-*` libraries.
2. **sizechart.app standalone** — this app mounts the very same routes/pages
   (`libs/extensions/sizeus/shared` → `sizeusRoutes`) under its own space shell
   (`src/app/space/sizeus-space.routes.ts`).

They share one model because they share every layer below the shell:

- **Same libraries** — both surfaces lazy-load the identical page components
  from `@sneat/extension-sizeus-shared`; there is no standalone-only fork of
  any Sizes UI.
- **Same contract package** — all model types (`ISizeRecord`, size types,
  systems) come from `@sneat/extension-sizeus-contract`, mirrored by the Go backend in
  `backend/`.
- **Same Space-scoped API** — every read/write goes through the
  `SIZEUS_API_SERVICE` token (`ISizeusApiService`), whose real implementation
  targets the per-Space Firestore docs `/spaces/{spaceID}/ext/sizeus/...` —
  the same documents regardless of which surface wrote them.
- **Same Sneat auth, same people** — the app reuses the shared Sneat Firebase
  project (`sneat-eur3-1`, see `src/environments/environment.ts`) for sign-in
  and spaces; contacts are the Space's members/contacts. `sizechart.app` is in
  the Sneat platform allowed-origins list (`sneat-go` `pkg/sneatmain`).

**No separate account or people database exists in this repo:** the app has no
user store and no contact store — search for writes anywhere outside
`SIZEUS_API_SERVICE` and you will find none. Signing in on sizechart.app is
signing in to Sneat.

## What remains to flip on the real backend

The composition root (`src/main.ts` → `provideSizeusInternal()`) currently
binds `SIZEUS_API_SERVICE` to `InMemorySizeusApiService` because the Go backend
(`backend/`, facade4sizeus) is not deployed yet. Flipping to production is a
single injectable swap in `libs/extensions/sizeus/internal`:

1. Implement the HTTP-backed `ISizeusApiService` calling
   `/spaces/{spaceID}/ext/sizeus/...` with the Sneat auth token.
2. Bind it instead of the in-memory service in `provideSizeusInternal()`.

No page, route, or contract changes are needed — both surfaces pick up the
real backend from the same binding.

## E2e coverage of the AC

`apps/sizeus-app-e2e/src/one-model-two-surfaces.spec.ts` proves the shareable
half mechanically: a record created via the contact Sizes aspect route (the
exact component the Sneat.app extension mounts) is visible — with identical
history — from the space-level standalone screens against the same service
instance. The literal cross-deployment assertion (create in Sneat.app, read on
sizechart.app) is deferred to post-publish verification: it needs the deployed
backend and the sneat-apps surface swapped from its placeholder to the
published `@sneat/extension-sizeus-*` packages.
