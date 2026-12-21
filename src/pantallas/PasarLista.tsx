// Pantalla 3: pasar lista. Cada toque cambia el estado del alumno:
// sin marcar → presente → ausente → tarde → presente …
// Se guarda al instante en el dispositivo (sin internet).
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Estado } from '../db'
import { BarChart3, CheckCheck, Palmtree } from 'lucide-react'
import { useCalendario } from '../calendario/datos'
import { diaLibre } from '../calendario/calculo'
import { Regresar, TituloPantalla } from '../ui/navegacion'
import type { Pantalla } from '../App'

type Props = { grupoId: number; fecha?: string; ir: (p: Pantalla) => void }

const siguiente: Record<Estado, Estado> = {
  presente: 'ausente',
  ausente: 'tarde',
  tarde: 'justificado',
  justificado: 'presente',
}

const estilo: Record<Estado, string> = {
  presente: 'bg-green-100 border-green-500 text-green-800',
  ausente: 'bg-red-100 border-red-500 text-red-800',
  tarde: 'bg-amber-100 border-amber-500 text-amber-800',
  justificado: 'bg-blue-100 border-blue-500 text-blue-800',
}

export default function PasarLista({ grupoId, fecha: fechaInicial, ir }: Props) {
  const [fecha, setFecha] = useState(fechaInicial ?? hoy())
  const grupo = useLiveQuery(() => db.grupos.get(grupoId), [grupoId])
  const alumnos = useLiveQuery(
    () => db.alumnos.where('grupoId').equals(grupoId).sortBy('nombre'),
    [grupoId],
  )
  // Todas las asistencias de este grupo en la fecha elegida
  const registros = useLiveQuery(
    () => db.asistencias.where({ grupoId, fecha }).toArray(),
    [grupoId, fecha],
  )

  // Etapa 33: ¿la fecha elegida es día sin clase? (vacaciones, festivo…)
  const calendario = useCalendario()
  const libre = calendario ? diaLibre(fecha, calendario) : null

  // Busca el registro de un alumno (si ya se marcó)
  const registroDe = (alumnoId: number) => registros?.find((r) => r.alumnoId === alumnoId)

  async function tocar(alumnoId: number) {
    const r = registroDe(alumnoId)
    if (r) {
      await db.asistencias.update(r.id, { estado: siguiente[r.estado] })
    } else {
      await db.asistencias.add({ alumnoId, grupoId, fecha, estado: 'presente' })
    }
  }

  // "Todos presentes": marca a quien aún no tenga registro
  async function todosPresentes() {
    const faltan = (alumnos ?? []).filter((a) => !registroDe(a.id))
    await db.asistencias.bulkAdd(
      faltan.map((a) => ({ alumnoId: a.id, grupoId, fecha, estado: 'presente' as Estado })),
    )
  }

  const cuenta = (e: Estado) => registros?.filter((r) => r.estado === e).length ?? 0

  return (
    <section>
      <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />
      <TituloPantalla
        detalle={grupo?.nombre}
        acciones={
          // Etapa 16: acceso directo a los reportes
          <button
            className="inline-flex items-center gap-1.5 text-sm font-semibold ring-1 ring-slate-300 rounded-lg px-3 py-2 bg-white hover:bg-slate-50"
            onClick={() => ir({ tipo: 'asistencia', grupoId })}
          >
            <BarChart3 size={16} /> Reporte
          </button>
        }
      >
        Pasar lista
      </TituloPantalla>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          type="date"
          aria-label="Fecha"
          className="border rounded-lg px-3 py-2"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
        <button
          className="ml-auto inline-flex items-center gap-1.5 bg-green-700 hover:bg-green-800 text-white font-semibold rounded-lg px-3.5 py-2 text-sm"
          onClick={todosPresentes}
        >
          <CheckCheck size={17} /> Todos presentes
        </button>
      </div>

      {/* Etapa 33: aviso si es día sin clase (no lo impide: a veces hay clases de recuperación) */}
      {libre && (
        <div role="status" className="mb-3 flex items-start gap-2.5 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <Palmtree size={18} className="mt-0.5 shrink-0" />
          <span>
            <b>Este día no hay clases</b> según tu calendario ({libre.nombre}). Si de todos modos diste clase, puedes pasar lista
            normalmente.
          </span>
        </div>
      )}

      {/* Etapa 32: conteo con puntos de color (antes emojis, y faltaba la "/" antes del total) */}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 mb-3">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-green-600" />{cuenta('presente')} {cuenta('presente') === 1 ? 'presente' : 'presentes'}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />{cuenta('ausente')} {cuenta('ausente') === 1 ? 'falta' : 'faltas'}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />{cuenta('tarde')} {cuenta('tarde') === 1 ? 'retardo' : 'retardos'}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" />{cuenta('justificado')} {cuenta('justificado') === 1 ? 'justificada' : 'justificadas'}</span>
        <span className="ml-auto font-semibold text-slate-800">{registros?.length ?? 0} / {alumnos?.length ?? 0}</span>
      </p>

      {alumnos?.length === 0 && (
        <p className="text-slate-500">Este grupo no tiene alumnos todavía.</p>
      )}

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {alumnos?.map((a) => {
          const r = registroDe(a.id)
          return (
            <li key={a.id}>
              <button
                onClick={() => tocar(a.id)}
                className={`w-full text-left border-2 rounded-xl p-3.5 flex items-center justify-between ${
                  r ? estilo[r.estado] : 'bg-white border-slate-200'
                }`}
              >
                <span>{a.nombre}</span>
                <span className="text-sm font-semibold">{r ? { presente: 'Presente', ausente: 'Falta', tarde: 'Retardo', justificado: 'Justificada' }[r.estado] : <span className="font-normal text-slate-400">Sin marcar</span>}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
