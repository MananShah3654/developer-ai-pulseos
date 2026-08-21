import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

/** @type {import('eslint').Linter.Config[]} */
const config = [
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/next-env.d.ts',
    ],
  },

  ...nextCoreWebVitals,
  ...nextTypescript,

  // Disables stylistic rules that would fight Prettier. Must stay last
  // among the shared configs.
  prettier,

  {
    // The Next app does not live at the repository root in this monorepo.
    settings: {
      next: { rootDir: 'apps/web' },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      // Server code logs through the observability package (§51); console
      // output bypasses the redaction rules that keeps secrets out of logs.
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Authorization must be expressed as permissions, never as role
    // comparisons scattered through the codebase (§9). The role -> permission
    // matrix in @pulseos/auth is the single place that inspects a Role, and
    // the domain package is where Role itself is defined.
    files: ['**/*.ts', '**/*.tsx'],
    ignores: ['packages/auth/**', 'packages/domain/**', '**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'BinaryExpression[operator=/^[=!]==$/] > Literal[value=/^(OWNER|PRODUCT_OWNER|MANAGER|DEVELOPER|QA|CLIENT)$/]',
          message:
            'Do not branch on a role directly. Use authorize(ctx, permission) or can(ctx, permission) from @pulseos/auth.',
        },
      ],
    },
  },
];

export default config;
