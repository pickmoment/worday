import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages project path and stable PWA identity on this origin.
export const appPath = '/worday/'

export function offline() {
  return VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    manifest: {
      name: 'Worday · 한 줄 불릿 저널',
      short_name: 'Worday',
      description: '한 줄씩 이어 쓰는 불릿 저널과 5년 일기',
      lang: 'ko',
      theme_color: '#faf7ef',
      background_color: '#faf7ef',
      display: 'standalone',
      id: appPath,
      start_url: appPath,
      scope: appPath,
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // Serve lazy views from the precache on the first visit, before a reload.
      clientsClaim: true,
      globPatterns: ['index.html', 'assets/**/*.{js,css,woff2,webp,svg}', '*.png'],
      navigateFallbackDenylist: [/\/oauth-callback\.html/],
      cleanupOutdatedCaches: true,
    },
  })
}
