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
    'types/database.types.ts',
  ],
})
