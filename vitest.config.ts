import { defineConfig } from 'vitest/config'
import { harnessedDecorators } from '@harnessed-ts/core/vite'

// Vitest runs the unit tests of every package (`packages/*/tests/**/*.test.ts`).
const root = import.meta.dirname

export default defineConfig({
  resolve: {
    alias: [
      // A test imports the source of the other packages, not their build.
      { find: /^@railyard-ts\/([\w-]+)$/, replacement: `${root}/packages/$1/src/index.ts` },
    ],
  },
  // TC39 decorators and `accessor` fields (the Harnessed base harness in test-support).
  plugins: [harnessedDecorators({ include: /\/packages\/[\w-]+\/.*\.ts$/ })],
  test: {
    include: ['packages/*/tests/**/*.test.ts'],
  },
})
