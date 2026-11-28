import eslint from '@eslint/js';
import angular from 'angular-eslint';
import boundaries from 'eslint-plugin-boundaries';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const sliceImportMessage =
  'A slice never imports another slice. Promote to src/kernel/ or src/shared/.';

export default defineConfig(
  { ignores: ['dist/', '.angular/', 'coverage/', 'node_modules/'] },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { project: './tsconfig.json' } },
      'boundaries/elements': [
        { type: 'slice', pattern: 'src/app/features/*', capture: ['slice'] },
        { type: 'kernel', pattern: 'src/kernel' },
        { type: 'shared', pattern: 'src/shared' },
        { type: 'layout', pattern: 'src/layout' },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'slice' } },
              disallow: { to: { element: { type: 'slice' } } },
              message: sliceImportMessage,
            },
            {
              from: { element: { type: 'slice' } },
              allow: {
                to: {
                  element: {
                    type: 'slice',
                    captured: { slice: '{{ from.element.captured.slice }}' },
                  },
                },
              },
            },
            {
              from: { element: { types: ['kernel', 'shared', 'layout'] } },
              disallow: { to: { element: { type: 'slice' } } },
              message:
                'Kernel, shared and layout never import a slice. Depend on an injection token instead.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
  },
  prettier,
);
