import { defineConfig } from 'vite';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const projectRoot = import.meta.dirname;
const outDir = resolve(projectRoot, 'dist');
const packageJson = JSON.parse(readFileSync(resolve(projectRoot, 'package.json'), 'utf8'));

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(absolute) : [absolute];
  });
}

function pwaAssetsPlugin() {
  return {
    name: 'coffee-lab-pwa-assets',
    closeBundle() {
      mkdirSync(resolve(outDir, 'assets'), { recursive: true });
      cpSync(resolve(projectRoot, 'manifest.webmanifest'), resolve(outDir, 'manifest.webmanifest'));
      cpSync(resolve(projectRoot, 'assets'), resolve(outDir, 'assets'), { recursive: true });

      const assets = [
        './',
        ...listFiles(outDir)
          .filter((file) => !file.endsWith('service-worker.js') && !file.endsWith('.map'))
          .map((file) => `./${relative(outDir, file).replaceAll('\\', '/')}`)
      ];
      const template = readFileSync(resolve(projectRoot, 'service-worker.js'), 'utf8');
      const worker = template
        .replace('__CACHE_VERSION__', packageJson.version)
        .replace('__PRECACHE_ASSETS__', JSON.stringify(assets, null, 2));
      writeFileSync(resolve(outDir, 'service-worker.js'), worker);
    }
  };
}

export default defineConfig({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version)
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022'
  },
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  preview: {
    host: '127.0.0.1',
    port: 4173
  },
  plugins: [pwaAssetsPlugin()]
});
