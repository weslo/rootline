// `pnpm lint`: typescript-eslint's recommended rules everywhere, plus the classic React hooks
// rules on the viewer, where stale closures and missing effect dependencies are the bugs the
// type checker and the tests don't catch.
//
// The hooks plugin's React Compiler rules (refs, immutability, purity, set-state-in-effect
// and the rest) stay off. They are written for code the React Compiler memoises, which the
// viewer is not. The scene keeps its camera, springs and latest handlers in refs, on purpose,
// so it can move at 60 fps without re-rendering hundreds of plates, and those rules flag
// that design rather than bugs.
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/', 'out/', 'node_modules/', '.rootline-cache/', 'examples/**/out/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  tseslint.configs.recommended,
  {
    rules: {
      // a leading underscore marks a parameter kept for its signature
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/viewer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // an error, not a warning: a deliberate exception gets a disable comment saying why
      'react-hooks/exhaustive-deps': 'error',
    },
  },
);
