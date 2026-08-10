import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const repositoryRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(repositoryRoot, 'src', 'android', 'web'),
  base: './',
  plugins: [react()],
  build: {
    outDir: path.join(repositoryRoot, 'android', 'app', 'src', 'main', 'assets', 'editor'),
    emptyOutDir: true,
  },
});
