import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Same substitution the real build does (see `vite.config.ts`), so a test reads
// the version the app would ship instead of the "dev" fallback.
const version = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
).version as string

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    testTimeout: 20000,
    hookTimeout: 60000,
  },
})
