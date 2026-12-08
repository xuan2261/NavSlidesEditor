import js from '@eslint/js'
import globals from 'globals'
import reactPlugin from 'eslint-plugin-react'
import reactHooksPlugin from 'eslint-plugin-react-hooks'
import unusedImports from 'eslint-plugin-unused-imports'

const stateBasedWait = {
  selector: 'CallExpression[callee.property.name="waitForTimeout"]',
  message: 'Use state-based waits instead of page.waitForTimeout in E2E tests.',
}

export default [
  js.configs.recommended,
  {
    ignores: [
      'client/dist/**',
      'dist-electron/**',
      'dist-electron*/**',
      '.tmp/**',
      '.playwright/**',
      'server/node_modules/**',
      'server/vendor/**',
      'plans/**',
      'docs/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
      '.claude/**',
      '.omo/**',
      '**/.omo/**',
      'website/.vitepress/dist/**',
      '**/target/**',
    ],
  },
  // Root-level tool configs
  {
    files: ['*.config.js', '*.config.cjs', 'playwright.config.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },
  {
    files: [
      '*.config.mjs',
      'config/**/*.mjs',
      'client/vite.config.js',
      'website/.vitepress/config.mjs',
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'module',
    },
  },
  // Local CommonJS package replacements
  {
    files: ['vendor-overrides/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },
  // Root-level JSDOM setup
  {
    files: ['vitest-setup-*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      sourceType: 'module',
    },
  },
  // Global rule overrides — downgrade common style issues to warnings
  {
    plugins: {
      'unused-imports': unusedImports,
    },
    rules: {
      'no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      'no-undef': 'warn',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-useless-escape': 'warn',
      'no-prototype-builtins': 'warn',
      'no-fallthrough': 'warn',
      'no-cond-assign': 'warn',
      'no-redeclare': 'warn',
      'no-control-regex': 'warn',
      'no-case-declarations': 'warn',
      'no-constant-condition': 'warn',
      'no-extra-boolean-cast': 'warn',
      'no-misleading-character-class': 'warn',
      'no-regex-spaces': 'warn',
      'no-self-assign': 'warn',
      'no-empty-pattern': 'warn',
    },
  },
  // Client (React)
  {
    files: ['client/**/*.{js,jsx}'],
    ignores: ['client/**/*.test.{js,jsx}'],
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        __APP_VERSION__: 'readonly',
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      'react/prop-types': 'off',
      'react/react-in-jsx-scope': 'off',
      // react-hooks v7 compiler-era rules — kept visible but non-blocking
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  // Client unit tests
  {
    files: ['client/**/*.test.{js,jsx}', 'tests/pptx-semantic/**/*.test.jsx'],
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.vitest,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      'react/prop-types': 'off',
      'react/react-in-jsx-scope': 'off',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  // Socket setup intentionally publishes the external connection object from its effect.
  {
    files: ['client/src/hooks/use-game-socket.js'],
    rules: {
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  // Server
  {
    files: ['server/**/*.{js,cjs}'],
    ignores: [
      'server/**/*.test.js',
      'server/services/game-authority-test-fixture.js',
      'server/services/game-live-wire-fixture.js',
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },
  // Server Playwright page.evaluate helpers execute callbacks in browser context.
  {
    files: ['server/utils/server-curved-line-capture.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
      sourceType: 'commonjs',
    },
  },
  // Server + Shared test files and ESM test helpers
  {
    files: [
      'server/**/*.test.js',
      'shared/tests/**/*.js',
      'server/services/game-authority-test-fixture.js',
      'server/services/game-live-wire-fixture.js',
      'server/recovery-test-driver.js',
      'server/routes/portable-package-project-fixture.js',
    ],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.vitest,
      },
      sourceType: 'module',
    },
  },
  // Shared
  {
    files: ['shared/**/*.js'],
    ignores: ['shared/**/*.test.js', 'shared/tests/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
      sourceType: 'commonjs',
    },
  },
  // Plugins (build scripts + browser entrypoints)
  {
    files: ['plugins/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'module',
    },
  },
  {
    files: ['plugins/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      sourceType: 'module',
    },
  },
  // Scripts
  {
    files: ['scripts/**/*.{js,mjs}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.vitest,
      },
      sourceType: 'module',
    },
  },
  {
    files: ['scripts/**/*.cjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },
  // Electron
  {
    files: ['electron/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      sourceType: 'commonjs',
    },
  },
  // Electron offscreen raster provider executes serialized callbacks in browser context.
  {
    files: ['electron/raster-provider.js', 'electron/raster-capture.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
      sourceType: 'commonjs',
    },
  },
  // E2E + Unit tests
  {
    files: ['tests/**/*.{js,cjs}', 'tests/**/*.spec.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
      sourceType: 'module',
    },
    rules: {
      'no-empty': 'off',
    },
  },
  {
    files: ['tests/e2e/**/*.js'],
    languageOptions: {
      globals: {
        Reveal: 'readonly',
        NavSlidesEducation: 'readonly',
        Chart: 'readonly',
      },
    },
    rules: {
      'no-empty-pattern': 'off',
      'no-restricted-syntax': [
        'error',
        stateBasedWait,
        {
          selector:
            ':matches(NewExpression[callee.name="Promise"]:not(:has(CallExpression[callee.property.name=/^(once|on|addEventListener)$/])) > :matches(ArrowFunctionExpression, FunctionExpression) > CallExpression[callee.name="setTimeout"], NewExpression[callee.name="Promise"]:not(:has(CallExpression[callee.property.name=/^(once|on|addEventListener)$/])) > :matches(ArrowFunctionExpression, FunctionExpression) > BlockStatement > ExpressionStatement > CallExpression[callee.name="setTimeout"])',
          message: 'Wait for observable state instead of a timer-backed Promise in E2E tests.',
        },
      ],
    },
  },
  {
    files: ['tests/e2e/**/*.spec.js'],
    ignores: ['tests/e2e/pptx-import-real-browser-audit.spec.js'],
    rules: { 'max-lines': ['error', { max: 200, skipBlankLines: false, skipComments: false }] },
  },
  // Existing bounded status-polling owners retain their timer intervals.
  {
    files: [
      'tests/e2e/global-setup.js',
      'tests/e2e/pptx-import-fidelity.spec.js',
      'tests/e2e/pptx-import-editor-visual-regression.spec.js',
      'tests/e2e/export/pptx-import-endpoint-roundtrip-across-multiple-fixtures.spec.js',
      'tests/e2e/fixtures/test-fixtures.js',
      'tests/e2e/helpers/pptx-import-api-helper.js',
    ],
    rules: { 'no-restricted-syntax': ['error', stateBasedWait] },
  },
]
