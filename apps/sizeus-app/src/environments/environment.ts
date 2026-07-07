import { appEnvironmentConfig } from '@sneat/app';
import { IEnvironmentConfig } from '@sneat/core';

// Single environment for the standalone sizechart.app host — fail-safe by
// construction. appEnvironmentConfig
// returns this production config on every deployed domain and the Firebase
// emulator config only on localhost (decided at runtime from the hostname). No
// environment.prod.ts / fileReplacements: a mis-built or mis-deployed bundle can
// never point real users at the emulator.
//
// Reuses the shared sneat production Firebase project (sneat-eur3-1) — the
// standalone product shares auth (Sneat auth), spaces and Firestore with the
// rest of the sneat ecosystem: NO separate account or people database.
// sizechart.app is already in the Sneat platform allowed-origins list
// (sneat-go pkg/sneatmain).
export const sizeusAppEnvironmentConfig: IEnvironmentConfig =
  appEnvironmentConfig({
    production: true,
    agents: {},
    firebaseConfig: {
      projectId: 'sneat-eur3-1',
      appId: '1:588648831063:web:303af7e0c5f8a7b10d6b12',
      apiKey: 'AIzaSyCeQu1WC182yD0VHrRm4nHUxVf27fY-MLQ',
      // authDomain intentionally omitted: appEnvironmentConfig defaults it to the
      // current origin, so sign-in stays same-origin whether the app is served at
      // sizechart.app, a *.web.app host, or a preview channel. (The apex domain
      // must be a Firebase Auth authorized domain serving /__/auth/handler.)
      messagingSenderId: '588648831063',
      measurementId: 'G-TYBDTV738R',
    },
    // Full-page redirect sign-in is the robust default for a freshly-deployed
    // domain. BaseAppComponent completes it via getRedirectResult().
    signInMethod: 'redirect',
    // GA4 for the SizeChart product (sizechart.app). Activates the gtag GA4
    // backend auto-wired by getStandardSneatProviders → provideSneatAnalytics;
    // every hit is tagged surface="app".
    googleAnalytics: { measurementId: 'G-3VCQHYVQBJ' },
  });
