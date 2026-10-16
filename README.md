# sizeus

The Sizeus implementation repository and standalone SizeChart application. Its
public frontend contract is owned and published only by
[`ext-sizeus`](https://github.com/sneat-co/ext-sizeus).

## Stack

- **Nx** workspace (`@nx/angular` 22)
- **Angular 21** + **Ionic 8**
- **Firebase** auth via the shared Sneat platform packages (`@sneat/app`,
  `@sneat/auth-ui`, …)
- **Vitest** unit tests, **Playwright** e2e

## Layout

```
apps/
  sizeus-app/        # the Ionic app (composition root)
  sizeus-app-e2e/    # Playwright e2e
libs/extensions/sizeus/
  runtime/              # @sneat/extension-sizeus — providers, routes, pages and implementation
landings/              # static Astro marketing site (the public apex) — see docs/HOSTING.md
```

Sizeus has no separate UI package because no sibling source library reuses its
components. Both SizeChart and Sneat.app consume the same runtime routes.

## Wiring extension services

Consumers use tokens from `@sneat/extension-sizeus-contract`. The runtime binds
them once at app composition:

```ts
// libs/extensions/sizeus/runtime/src/lib/provide-sizeus.ts
export function provideSizeus(): Provider[] {
  return [ListService, { provide: SIZEUS_SERVICE, useExisting: ListService }];
}
```

Only app bootstrap and app routing import the runtime. Other extension libraries
must use the contract and, where needed, an explicitly reusable UI package.

## Develop

```sh
pnpm install
pnpm exec nx serve sizeus-app          # dev server
pnpm exec nx build sizeus-app          # production build -> dist/apps/sizeus-app/browser
pnpm exec nx run-many -t lint test build
```

## Landing site (`landings/`)

A static **Astro** marketing site that owns the public apex domain. The Angular
app is mounted at the **root of the same origin**; Cloudflare static
assets (no Worker script: `landings/public/_redirects` + the SPA fallback) serve
the landing at `/`, `/{locale}/*` and static files, and the app shell for
everything else. `pnpm build` produces the
combined distribution. The scaffold is apex-only by default with `example.com`
placeholders. See the routing model in [`docs/HOSTING.md`](docs/HOSTING.md).

```sh
cd landings && pnpm install && pnpm dev
```

**Read [`docs/HOSTING.md`](docs/HOSTING.md) before deploying** — it covers custom
domains, the apex-only recommendation, how to add a `www → apex` redirect (a zone
Redirect Rule, *not* a worker), and the exact Cloudflare token scopes each step
needs. Reference implementations: `surpriseless` and `requoter`.

## Notes

- The app's `appId` is cast `as SneatApp` because the placeholder id isn't in
  `@sneat/core`'s `SneatApp` union. Once your id is registered (or `SneatApp`
  accepts any string), the cast can be dropped.
- Dependency updates are managed by Renovate via `.github/renovate.json`
  (`extends: github>sneat-co/sneat-renovate-nx`).

## Standards

This is a **Sneat extension** — build it against the shared platform standards:

- **[Sneat extension standards](https://github.com/sneat-co/sneat-libs/blob/main/docs/extension-standards/README.md)** — backend wiring, frontend apps, and UX conventions.
- **[Frontend UX standards](https://github.com/sneat-co/sneat-specs/blob/main/standards/frontend-ux/README.md)** — cards, buttons, lists, page layout, forms, modals, and loading/empty/error states.
- **[Screen flows & the UI component checklist](https://github.com/sneat-co/sneat-specs/blob/main/standards/frontend-ux/flows.md)** — read **before** building any form, page, or wizard: it covers how screens connect (entry → action → exit) so they don't end up orphaned.
