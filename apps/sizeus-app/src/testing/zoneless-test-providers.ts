import { provideZonelessChangeDetection } from '@angular/core';

// Mirrors main.ts's bootstrap: production runs zoneless (no zone.js polyfill,
// see "polyfills": [] in project.json), so TestBed must opt into the same
// scheduler. Without this, TestBed defaults to zone.js-based change
// detection whenever zone.js/testing happens to be loaded, and a spec can
// pass here while the same component breaks in production.
export const zonelessTestProviders = [provideZonelessChangeDetection()];
