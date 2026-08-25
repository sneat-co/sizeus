// Main entry point for the standalone SizeChart product (sizechart.app).
// The app id stays `sizeus` (the extension id registered with the Sneat
// platform); "SizeChart" is only the brand + domain of this standalone surface.
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import {
  getStandardSneatProviders,
  provideAppInfo,
  provideRolesByType,
} from '@sneat/app';
import type { SneatApp } from '@sneat/core';
import { authRoutes } from '@sneat/auth-ui';
import { provideSizeus } from '@sneat/extension-sizeus';
import { App } from './app/app';
import { appRoutes } from './app/app.routes';
import { sizeusAppEnvironmentConfig } from './environments/environment';
import { registerIonicons } from './register-ionicons';

bootstrapApplication(App, {
  providers: [
    // As of @sneat/app 0.26.4, getStandardSneatProviders() does not wire
    // zoneless change detection itself, and no polyfill loads zone.js (see
    // the "polyfills": [] build option in project.json) — without this call
    // Angular has no change-detection scheduler at all.
    provideZonelessChangeDetection(),
    ...getStandardSneatProviders(sizeusAppEnvironmentConfig),
    ...provideSizeus(),
    // `as SneatApp`: the `sizeus` appId isn't in @sneat/core's SneatApp union
    // yet. Remove the cast once @sneat/core allows any string (or once the
    // `sizeus` id is registered there). appTitle is the SizeChart brand; the
    // appId stays the platform extension id.
    provideAppInfo({ appId: 'sizeus' as SneatApp, appTitle: 'SizeChart' }),
    provideRouter([...appRoutes, ...authRoutes]),
    provideRolesByType(undefined),
  ],
}).catch((err) => console.error(err));

registerIonicons();
