// ─────────────────────────────────────────────────────────────
// Avisos.tsx — Avisos para padres de un grupo (etapa 23).
// Tres pestañas: ✉️ Enviar, 📇 Contactos y 🕓 Historial.
// ─────────────────────────────────────────────────────────────
import type { Pantalla } from '../../App'
import { useAvisos } from '../../avisos/datos'
import Enviar from './Enviar'
import Contactos from './Contactos'
import Historial from './Historial'
import { Contact, History, Package, Send } from 'lucide-react'
import { Pestanas, Regresar, TituloPantalla } from '../../ui/navegacion'

export type PestanaAvisos = 'enviar' | 'contactos' | 'historial'

// Etapa 32: íconos en vez de emojis
const PESTANAS = [
  { id: 'enviar' as const, texto: 'Enviar', icono: <Send size={17} /> },
  { id: 'contactos' as const, texto: 'Contactos', icono: <Contact size={17} /> },
  { id: 'historial' as const, texto: 'Historial', icono: <History size={17} /> },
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
      <Regresar texto={volver ? 'Volver' : 'Grupos'} onClick={() => ir(volver ?? { tipo: 'grupos' })} />
      <TituloPantalla
        detalle={av.grupo?.nombre}
        acciones={
          // Compartir tus plantillas con otros docentes (etapa 25)
          <button
            className="inline-flex items-center gap-1.5 text-sm font-semibold ring-1 ring-slate-300 rounded-lg px-3 py-2 bg-white hover:bg-slate-50"
            onClick={() => ir({ tipo: 'compartir', volver: { tipo: 'avisos', grupoId, pestana, volver } })}
          >
            <Package size={16} /> Compartir plantillas
          </button>
        }
      >
        Avisos para padres
      </TituloPantalla>

      <Pestanas<PestanaAvisos>
        opciones={PESTANAS.map((p) =>
          p.id === 'historial' && av.historial.length > 0 ? { ...p, texto: `Historial (${av.historial.length})` } : p,
        )}
        activa={pestana}
        elegir={(id) => ir({ tipo: 'avisos', grupoId, pestana: id, volver })}
      />

      {av.cargando ? (
        <p className="text-slate-500">Cargando…</p>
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
