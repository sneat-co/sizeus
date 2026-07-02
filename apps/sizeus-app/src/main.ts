// Main entry point for the standalone SizeChart product (sizechart.app).
// The app id stays `sizeus` (the extension id registered with the Sneat
// platform); "SizeChart" is only the brand + domain of this standalone surface.
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import {
  getStandardSneatProviders,
  provideAppInfo,
  provideRolesByType,
} from '@sneat/app';
import type { SneatApp } from '@sneat/core';
import { authRoutes } from '@sneat/auth-ui';
import { provideSizeusInternal } from '@sneat/extension-sizeus-internal';
import { App } from './app/app';
import { appRoutes } from './app/app.routes';
import { sizeusAppEnvironmentConfig } from './environments/environment';
import { registerIonicons } from './register-ionicons';

bootstrapApplication(App, {
  providers: [
    ...getStandardSneatProviders(sizeusAppEnvironmentConfig),
    // Bind the template contract token (SIZEUS_SERVICE) to its concrete
    // implementation. The app is the composition root and may wire -internal.
    ...provideSizeusInternal(),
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
