// ─────────────────────────────────────────────────────────────
// Calificaciones.tsx — Pantalla principal de calificaciones de un grupo.
// Pestañas: Capturar · Promedios · Participación · Alertas · Configurar
// Arriba se elige el periodo (trimestre, bimestre…) con el que trabajas.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import type { Pantalla, PestanaCalif } from '../../App'
import { hoy } from '../../db'
import { useCalif, periodoInicial, type CalifListo } from '../../calificaciones/datos'
import Asistente from './Asistente'
import Captura from './Captura'
import Promedios from './Promedios'
import Participacion from './Participacion'
import Alertas from './Alertas'
import Configurar from './Configurar'
import FichaAlumno from './FichaAlumno'
import Boletas from './Boletas'
import { BarChart3, Hand, PencilLine, ReceiptText, Settings2, TriangleAlert } from 'lucide-react'
import { Pestanas, Regresar, TituloPantalla } from '../../ui/navegacion'

type Props = { grupoId: number; pestana: PestanaCalif; ir: (p: Pantalla) => void }

// Etapa 32: íconos en vez de emojis
const pestanas = [
  { id: 'captura' as const, texto: 'Capturar', icono: <PencilLine size={17} /> },
  { id: 'promedios' as const, texto: 'Promedios', icono: <BarChart3 size={17} /> },
  { id: 'participacion' as const, texto: 'Participación', icono: <Hand size={17} /> },
  { id: 'alertas' as const, texto: 'Alertas', icono: <TriangleAlert size={17} /> },
  { id: 'boletas' as const, texto: 'Boletas', icono: <ReceiptText size={17} /> },
  { id: 'configurar' as const, texto: 'Configurar', icono: <Settings2 size={17} /> },
]

export default function Calificaciones({ grupoId, pestana, ir }: Props) {
  const calif = useCalif(grupoId)
  const [periodoElegido, setPeriodo] = useState<number | undefined>()
  const [fichaDe, setFichaDe] = useState<number | null>(null)

  if (calif.cargando) return <p className="p-4 text-slate-500">Cargando…</p>

  const volver = <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />

  // Si el grupo todavía no tiene configuración, mostramos el asistente
  if (!calif.datos) {
    return (
      <section>
        {volver}
        <Asistente grupoId={grupoId} nombreGrupo={calif.grupo?.nombre ?? ''} />
      </section>
    )
  }

  const listo = calif as CalifListo
  const { datos, alumnos, resultados } = listo
  const conActividades = new Set(datos.actividades.map((a) => a.periodoId))
  // Si el periodo elegido se borró, volvemos al inicial
  const periodoId =
    periodoElegido && datos.periodos.some((p) => p.id === periodoElegido)
      ? periodoElegido
      : periodoInicial(datos.periodos, conActividades, hoy())

  const props = { calif: listo, verAlumno: setFichaDe }

  return (
    <section>
      {volver}
      <TituloPantalla
        detalle={calif.grupo?.nombre}
        acciones={pestana !== 'configurar' && pestana !== 'boletas' && datos.periodos.length > 0 && (
          <select
            className="border rounded-lg px-3 py-2 bg-white font-medium"
            value={periodoId}
            onChange={(e) => setPeriodo(Number(e.target.value))}
            aria-label="Periodo"
          >
            {datos.periodos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        )}
      >
        Calificaciones
      </TituloPantalla>

      <Pestanas<PestanaCalif> opciones={pestanas} activa={pestana} elegir={(id) => ir({ tipo: 'calif', grupoId, pestana: id })} />

      {alumnos.length === 0 && pestana !== 'configurar' ? (
        <p className="text-slate-500">
          Este grupo no tiene alumnos.{' '}
          <button className="text-blue-600 underline" onClick={() => ir({ tipo: 'alumnos', grupoId })}>
            Agrégalos aquí
          </button>
          .
        </p>
      ) : periodoId == null && pestana !== 'configurar' ? (
        <p className="text-slate-500">Crea al menos un periodo en ⚙️ Configurar.</p>
      ) : (
        <>
          {pestana === 'captura' && <Captura {...props} periodoId={periodoId!} />}
          {pestana === 'promedios' && <Promedios {...props} periodoId={periodoId!} />}
          {pestana === 'participacion' && <Participacion {...props} periodoId={periodoId!} />}
          {pestana === 'alertas' && <Alertas {...props} periodoId={periodoId!} />}
          {pestana === 'boletas' && <Boletas {...props} />}
          {pestana === 'configurar' && <Configurar datos={datos} />}
        </>
      )}

      {fichaDe != null && resultados?.get(fichaDe) && (
        <FichaAlumno
          calif={listo}
          alumnoId={fichaDe}
          periodoId={periodoId}
          cerrar={() => setFichaDe(null)}
          avisar={() =>
            ir({ tipo: 'avisos', grupoId, pestana: 'enviar', alumnoId: fichaDe, volver: { tipo: 'calif', grupoId, pestana } })
          }
          verDiario={() => ir({ tipo: 'diario', grupoId, alumnoId: fichaDe, volver: { tipo: 'calif', grupoId, pestana } })}
          verPortafolio={() => ir({ tipo: 'portafolio', grupoId, alumnoId: fichaDe, volver: { tipo: 'calif', grupoId, pestana } })}
        />
      )}
    </section>
  )
}
