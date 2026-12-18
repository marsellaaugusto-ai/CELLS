/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/**
 * KaTeX lists each of its fonts in three formats (woff2, woff, ttf). Every browser Cells runs on
 * reads woff2, so the other two are left out: the single-page build (fonts inlined) is ~1.4 MB lighter.
 */
function katexWoff2Only(): Plugin {
  return {
    name: 'katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/katex(\.min)?\.css/.test(id)) return null;
      return code.replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\("(?:woff|truetype)"\)/g, '');
    },
  };
}

// `--mode artifact` builds one self-contained page (no separate chunks) to publish on claude.ai.
export default defineConfig(({ mode }) => ({
  plugins: [katexWoff2Only(), react()],
  base: './',
  // Only the app's page: the prototype pages in docs/ hold template markers that aren't JS.
  optimizeDeps: { entries: ['index.html'] },
  // The browser tests in e2e/ run with Playwright (npm run e2e), not with vitest.
  test: { exclude: ['e2e/**', 'node_modules/**'] },
  build:
    mode === 'artifact'
      ? {
          outDir: 'dist-artifact',
          assetsInlineLimit: Number.MAX_SAFE_INTEGER,
          cssCodeSplit: false,
          chunkSizeWarningLimit: 4000,
          rolldownOptions: { output: { codeSplitting: false } },
        }
      : {},
}));
