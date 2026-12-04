import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `--mode artifact` builds one self-contained page (no separate chunks) to publish on claude.ai.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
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
