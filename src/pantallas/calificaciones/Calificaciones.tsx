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

type Props = { grupoId: number; pestana: PestanaCalif; ir: (p: Pantalla) => void }

const pestanas: { id: PestanaCalif; texto: string }[] = [
  { id: 'captura', texto: '✏️ Capturar' },
  { id: 'promedios', texto: '📊 Promedios' },
  { id: 'participacion', texto: '🙋 Participación' },
  { id: 'alertas', texto: '🚨 Alertas' },
  { id: 'boletas', texto: '🧾 Boletas' },
  { id: 'configurar', texto: '⚙️ Configurar' },
]

export default function Calificaciones({ grupoId, pestana, ir }: Props) {
  const calif = useCalif(grupoId)
  const [periodoElegido, setPeriodo] = useState<number | undefined>()
  const [fichaDe, setFichaDe] = useState<number | null>(null)

  if (calif.cargando) return <p className="p-4">⏳ Cargando…</p>

  const volver = (
    <button className="text-blue-600 mb-2 print:hidden" onClick={() => ir({ tipo: 'grupos' })}>
      ← Grupos
    </button>
  )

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
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="text-lg font-semibold flex-1">Calificaciones · {calif.grupo?.nombre}</h2>
        {pestana !== 'configurar' && pestana !== 'boletas' && datos.periodos.length > 0 && (
          <select
            className="border rounded-lg px-2 py-1 bg-white print:hidden"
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
      </div>

      <nav className="flex gap-2 mb-4 overflow-x-auto print:hidden">
        {pestanas.map((p) => (
          <button
            key={p.id}
            onClick={() => ir({ tipo: 'calif', grupoId, pestana: p.id })}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium border ${
              pestana === p.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </nav>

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
        />
      )}
    </section>
  )
}
