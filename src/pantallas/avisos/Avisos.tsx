// ─────────────────────────────────────────────────────────────
// Avisos.tsx — Avisos para padres de un grupo (etapa 23).
// Tres pestañas: ✉️ Enviar, 📇 Contactos y 🕓 Historial.
// ─────────────────────────────────────────────────────────────
import type { Pantalla } from '../../App'
import { useAvisos } from '../../avisos/datos'
import Enviar from './Enviar'
import Contactos from './Contactos'
import Historial from './Historial'

export type PestanaAvisos = 'enviar' | 'contactos' | 'historial'

const PESTANAS: { id: PestanaAvisos; texto: string }[] = [
  { id: 'enviar', texto: '✉️ Enviar' },
  { id: 'contactos', texto: '📇 Contactos' },
  { id: 'historial', texto: '🕓 Historial' },
]

type Props = {
  grupoId: number
  pestana: PestanaAvisos
  // Etapa 26: llegar con el aviso ya preparado (desde la ficha o el panel Hoy)
  alumnoId?: number
  plantilla?: string
  volver?: Pantalla
  ir: (p: Pantalla) => void
}

export default function Avisos({ grupoId, pestana, alumnoId, plantilla, volver, ir }: Props) {
  const av = useAvisos(grupoId)

  return (
    <section>
      <button className="text-blue-600 mb-2" onClick={() => ir(volver ?? { tipo: 'grupos' })}>
        {volver ? '← Volver' : '← Grupos'}
      </button>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-lg font-semibold flex-1">Avisos para padres · {av.grupo?.nombre}</h2>
        {/* Compartir tus plantillas con otros docentes (etapa 25) */}
        <button
          className="text-sm border rounded-lg px-3 py-1 bg-white"
          onClick={() => ir({ tipo: 'compartir', volver: { tipo: 'avisos', grupoId, pestana, volver } })}
        >
          📦 Compartir plantillas
        </button>
      </div>

      <nav className="flex gap-1 mb-4 border-b">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            className={`px-3 py-2 text-sm font-medium -mb-px border-b-2 ${pestana === p.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}
            onClick={() => ir({ tipo: 'avisos', grupoId, pestana: p.id, volver })}
          >
            {p.texto}
            {p.id === 'historial' && av.historial.length > 0 && (
              <span className="ml-1 text-xs bg-slate-200 rounded-full px-1.5">{av.historial.length}</span>
            )}
          </button>
        ))}
      </nav>

      {av.cargando ? (
        <p className="text-slate-500">⏳ Cargando…</p>
      ) : av.infos.length === 0 ? (
        <p className="text-slate-500">
          Este grupo aún no tiene alumnos.{' '}
          <button className="text-blue-600 underline" onClick={() => ir({ tipo: 'alumnos', grupoId })}>
            Agrégalos aquí
          </button>
          .
        </p>
      ) : (
        <>
          {pestana === 'enviar' && (
            <Enviar
              av={av}
              inicial={{ alumnoId, plantilla }}
              irContactos={() => ir({ tipo: 'avisos', grupoId, pestana: 'contactos', volver })}
            />
          )}
          {pestana === 'contactos' && <Contactos av={av} grupoId={grupoId} />}
          {pestana === 'historial' && <Historial av={av} />}
        </>
      )}
    </section>
  )
}

// El tipo de lo que devuelve useAvisos, para pasarlo a las pestañas
export type DatosAvisos = ReturnType<typeof useAvisos>
