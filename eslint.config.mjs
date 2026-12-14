import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  ignores: [
    '**/.nuxt/**',
    '**/.output/**',
    '**/.data/**',
    '**/.nitro/**',
    '**/.cache/**',
    '**/dist/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
    '**/.aws-sam/**',
    'types/database.types.ts',
  ],
}).append({
  files: ['**/*.vue'],
  rules: {
    // Prettier writes native void elements such as date and radio inputs with a closing slash.
    'vue/html-self-closing': [
      'warn',
      { html: { void: 'always', normal: 'never', component: 'always' } },
    ],
  },
})
