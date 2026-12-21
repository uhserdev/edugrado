import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// Configuración de Vite: aquí "enchufamos" los plugins.
export default defineConfig({
  plugins: [
    react(),        // entiende archivos .tsx (React)
    tailwindcss(),  // estilos con clases tipo "bg-blue-600 p-4"
    VitePWA({       // convierte la web en app instalable y offline
      // Etapa 20: 'prompt' = cuando subes una versión nueva, la app NO se
      // recarga sola: muestra el aviso "Hay una versión nueva" (AvisoVersion.tsx)
      // y tú eliges cuándo actualizar. Así no se pierde lo que estabas escribiendo.
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      // Etapa 6: qué archivos se guardan para usar SIN internet.
      // Agregamos fuentes (woff2), el "motor" de PDF (mjs, wasm)
      // y las fuentes estándar de PDF (pfb, ttf).
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm,pfb,ttf}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024, // el motor de PDF pesa ~1.3 MB
        // Etapa 24: le "pegamos" al service worker nuestro código de notificaciones
        // push (public/sw-push.js). Así llegan avisos aunque la app esté cerrada.
        importScripts: ['sw-push.js'],
      },
      manifest: {
        name: 'EduGrado',
        short_name: 'EduGrado',
        description: 'Asistencia, alumnos y agenda para docentes',
        lang: 'es',
        theme_color: '#2563eb',
        background_color: '#ffffff',
        display: 'standalone', // se abre sin barra del navegador, como app
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
