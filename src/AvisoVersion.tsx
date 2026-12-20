// ─────────────────────────────────────────────────────────────
// AvisoVersion.tsx — "Hay una versión nueva — Actualizar ahora" (etapa 20).
//
// ¿Cómo sabe la app que hay versión nueva? El "service worker" (sw.js,
// lo crea vite-plugin-pwa) guarda la app para usarla sin internet.
// Cuando publicas en Vercel, el navegador descarga el sw.js nuevo y lo
// deja "esperando". El hook useRegisterSW nos avisa con needRefresh = true.
// Al tocar "Actualizar ahora", el sw nuevo toma el control y la página
// se recarga con la versión nueva.
// ─────────────────────────────────────────────────────────────
import { useRegisterSW } from 'virtual:pwa-register/react'

const UNA_HORA = 60 * 60 * 1000

export default function AvisoVersion() {
  const {
    needRefresh: [hayNueva, setHayNueva],
    updateServiceWorker,
  } = useRegisterSW({
    // El navegador revisa solo al abrir la app. Como un docente puede dejarla
    // abierta todo el día, también preguntamos cada hora y al volver a la app.
    onRegisteredSW(_url, registro) {
      if (!registro) return
      const revisar = () => {
        if (navigator.onLine) void registro.update()
      }
      setInterval(revisar, UNA_HORA)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') revisar()
      })
    },
  })

  if (!hayNueva) return null

  return (
    <div
      role="status"
      className="print:hidden fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:w-96 z-[60] bg-slate-900 text-white rounded-xl shadow-lg p-4 flex flex-wrap items-center gap-3"
    >
      <span className="flex-1 min-w-40">🎉 Hay una versión nueva de EduGrado</span>
      <button className="text-sm text-slate-300 px-2 py-1" onClick={() => setHayNueva(false)}>
        Después
      </button>
      <button
        className="bg-blue-600 hover:bg-blue-500 rounded-lg px-3 py-1 font-medium"
        onClick={() => void updateServiceWorker(true)}
      >
        Actualizar ahora
      </button>
    </div>
  )
}
