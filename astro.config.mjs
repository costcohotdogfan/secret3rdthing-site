import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://secret3rdthing.co',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) =>
        !page.endsWith('/play/') &&
        !page.endsWith('/watch/') &&
        !page.endsWith('/subscribe/') &&
        !page.includes('/play-reasonable-man/'),
    }),
  ],
});
