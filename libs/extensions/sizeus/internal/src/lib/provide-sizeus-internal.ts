import { Provider } from '@angular/core';
import {
  SIZEUS_API_SERVICE,
  SIZEUS_SERVICE,
} from '@sneat/extension-sizeus-contract';
import { InMemorySizeusApiService, ListService } from './services';

// The extension's single root register function: binds EVERY always-on contract
// token to its concrete implementation in one place, so a host enables the whole
// extension by calling provideSizeusInternal() once at bootstrap. Consumers
// depend only on the contract tokens/interfaces and never import this factory or
// the impl classes directly.
//
// Heavy, route-only capabilities (a details page that pulls in a sibling
// extension's service, etc.) are NOT bound here — ship them as lazy, route-scoped
// provider bundles instead, so they load only when their route is opened. See the
// README "Wiring extension services (DI)" section and the frontend-apps standard:
// https://github.com/sneat-co/sneat-libs/blob/main/docs/extension-standards/frontend-apps.md
export function provideSizeusInternal(): Provider[] {
  return [
    ListService,
    { provide: SIZEUS_SERVICE, useExisting: ListService },
    // Sizes API: the backend (facade4sizeus) is not deployed yet, so the
    // standalone app and its e2e run against the in-memory implementation.
    // A later task swaps this binding for the HTTP/Firestore-backed service.
    InMemorySizeusApiService,
    { provide: SIZEUS_API_SERVICE, useExisting: InMemorySizeusApiService },
  ];
}
