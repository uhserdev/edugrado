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
      registerType: 'autoUpdate', // si subes una versión nueva, se actualiza sola
      includeAssets: ['favicon.svg'],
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
