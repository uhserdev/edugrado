// Pantalla 3: pasar lista. Cada toque cambia el estado del alumno:
// sin marcar → presente → ausente → tarde → presente …
// Se guarda al instante en el dispositivo (sin internet).
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Estado } from '../db'
import type { Pantalla } from '../App'

type Props = { grupoId: number; ir: (p: Pantalla) => void }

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

export default function PasarLista({ grupoId, ir }: Props) {
  const [fecha, setFecha] = useState(hoy())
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
      <button className="text-blue-600 mb-2" onClick={() => ir({ tipo: 'grupos' })}>
        ← Grupos
      </button>
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold flex-1">Lista de {grupo?.nombre}</h2>
        {/* Etapa 16: acceso directo a los reportes */}
        <button
          className="text-sm border rounded-lg px-3 py-1"
          onClick={() => ir({ tipo: 'asistencia', grupoId })}
        >
          📊 Reporte
        </button>
      </div>

      <div className="flex items-center gap-2 my-3">
        <input
          type="date"
          className="border rounded-lg px-2 py-1"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
        <button
          className="ml-auto bg-green-600 text-white rounded-lg px-3 py-1 text-sm"
          onClick={todosPresentes}
        >
          Todos presentes
        </button>
      </div>

      <p className="text-sm text-slate-600 mb-3">
        ✅ {cuenta('presente')} · ❌ {cuenta('ausente')} · ⏰ {cuenta('tarde')} · 🕒 {cuenta('justificado')}
        {alumnos?.length ?? 0}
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
                className={`w-full text-left border-2 rounded-xl p-3 flex justify-between ${
                  r ? estilo[r.estado] : 'bg-white border-slate-200'
                }`}
              >
                <span>{a.nombre}</span>
                <span className="text-sm">{r ? r.estado : 'sin marcar'}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
