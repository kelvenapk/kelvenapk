import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://kelvenapk.github.io',
  base: '/kelvenapk',
  output: 'static',
  build: {
    format: 'file',
    assets: '_assets',
    inlineStylesheets: 'never',
  },
  compressHTML: true,
  vite: {
    build: {
      assetsInlineLimit: 0,
      cssMinify: 'lightningcss',
    },
  },
});
