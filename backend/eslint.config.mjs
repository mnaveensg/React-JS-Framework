import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import controllerErrorHandling from './eslint-rules/require-controller-error-handling.mjs';

export default [
  { ignores: ['coverage', 'logs', 'node_modules'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: globals.node },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['error'] }],
    },
  },
  // Tests use ES module syntax (Vitest transforms it); source files are CommonJS.
  {
    files: ['tests/**/*.js', 'vitest.config.mjs'],
    languageOptions: { sourceType: 'module' },
  },
  {
    // Controller entry points are the HTTP boundary: every one must log and forward its own failures.
    files: ['src/**/*.controller.js'],
    plugins: { local: controllerErrorHandling },
    rules: { 'local/require-controller-error-handling': 'error' },
  },
  prettier,
];
