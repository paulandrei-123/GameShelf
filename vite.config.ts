import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js with the list of built files, so the app opens without signal after the first visit. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', './manifest.json', './icon.svg', ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `./${f}`)];
    const html = bundle['index.html'];
    const version = createHash('sha256')
      .update(files.join())
      .update(html?.type === 'asset' ? html.source : '')
      .digest('hex')
      .slice(0, 12);
    const source = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8')
      .replace('__VERSION__', version)
      .replace('__FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

export default defineConfig({
  plugins: [react(), offline()],
  base: './',
});
