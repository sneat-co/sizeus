import nx from '@nx/eslint-plugin';
import baseConfig from '../../eslint.config.mjs';

export default [
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
  ...baseConfig,
  {
    files: ['**/*.ts'],
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'sizeus',
          style: 'camelCase',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@ionic/angular$',
              message: 'Import Ionic components from focused @ionic/angular/ion-* subpaths.',
            },
          ],
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'sizeus',
          style: 'kebab-case',
        },
      ],
      // Newly enabled by angular-eslint 22's recommended preset (nx.configs
      // ['flat/angular']). Angular's own v22 upgrade migration
      // (change-detection-eager) added `changeDetection:
      // ChangeDetectionStrategy.Eager` to app.ts, sizeus-home-page and
      // my-profile-page specifically to PRESERVE their pre-v22 (non-OnPush)
      // change detection across the major bump — `Eager` is Angular 22's
      // renamed, non-deprecated form of the old CheckAlways/`Default`
      // strategy (OnPush, not Eager, is what @angular/core's own d.ts now
      // documents as "enabled by default"). Switching them to OnPush now
      // would be a behavior change needing its own review, not a drive-by
      // lint fix — tracked for a later pass.
      '@angular-eslint/prefer-on-push-component-change-detection': 'off',
    },
  },
  {
    files: ['**/*.html'],
    // Override or add rules here
    rules: {},
  },
];
