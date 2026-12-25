import vue from '@vitejs/plugin-vue';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, searchForWorkspaceRoot } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
// PINBALL_PORT (default 8236) for the dev server.
const port = Number(process.env.PINBALL_PORT) || 8236;

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [vue()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  server: {
    port,
    host: '0.0.0.0',
    strictPort: true,
    // Inside the monorepo, pnpm may link packages (fonts included) into the root store.
    fs: { allow: [searchForWorkspaceRoot(__dirname), path.resolve(__dirname, '../../node_modules')] },
  },
});
