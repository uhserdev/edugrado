// ─────────────────────────────────────────────────────────────
// Historial.tsx — Todos los avisos que has mandado a los padres
// de este grupo, del más reciente al más viejo. Sirve como
// "bitácora" para dirección o para una junta: se exporta a Excel.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import type { MedioAviso } from '../../db'
import { fechaBonita } from '../../avisos/calculo'
import { borrarAviso, exportarHistorial } from '../../avisos/datos'
import type { DatosAvisos } from './Avisos'

const MEDIO: Record<MedioAviso, string> = {
  whatsapp: '🟢 WhatsApp',
  correo: '📧 Correo',
  impreso: '🖨️ Impreso',
  copiado: '📋 Copiado',
}

export default function Historial({ av }: { av: DatosAvisos }) {
  const [alumnoId, setAlumnoId] = useState(0) // 0 = todos
  const nombres = new Map(av.infos.map((i) => [i.alumno.id, i.alumno.nombre]))
  const cuantos = new Map<number, number>()
  for (const a of av.historial) cuantos.set(a.alumnoId, (cuantos.get(a.alumnoId) ?? 0) + 1)
  const lista = alumnoId ? av.historial.filter((a) => a.alumnoId === alumnoId) : av.historial

  if (av.historial.length === 0)
    return <p className="text-slate-500">Aún no has mandado avisos a este grupo. Cuando lo hagas, aparecerán aquí.</p>

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <select className="border rounded-lg px-2 py-1 flex-1 min-w-0" value={alumnoId} onChange={(e) => setAlumnoId(Number(e.target.value))}>
          <option value={0}>Todos los alumnos ({av.historial.length})</option>
          {av.infos
            .filter((i) => cuantos.has(i.alumno.id))
            .map((i) => (
              <option key={i.alumno.id} value={i.alumno.id}>
                {i.alumno.nombre} ({cuantos.get(i.alumno.id)})
              </option>
            ))}
        </select>
        <button
          className="text-sm border rounded-lg px-3 py-1 bg-white"
          onClick={() => exportarHistorial(lista, nombres, av.grupo?.nombre ?? 'grupo')}
        >
          📊 Excel
        </button>
      </div>

      <ul className="space-y-2">
        {lista.map((a) => (
          <li key={a.id} className="bg-white rounded-xl shadow p-3">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium">{nombres.get(a.alumnoId) ?? '(alumno borrado)'}</span>
              <span className="text-slate-500">→ {a.para}</span>
              <span className="ml-auto text-xs text-slate-500">
                {fechaBonita(a.fecha)} · {a.hora} · {MEDIO[a.medio]}
              </span>
            </div>
            <details className="mt-1">
              <summary className="cursor-pointer text-sm">{a.asunto}</summary>
              <p className="text-sm whitespace-pre-wrap bg-slate-50 rounded-lg p-2 mt-1">{a.texto}</p>
              <button
                className="text-xs text-red-600 mt-1"
                onClick={() => confirm('¿Quitar este aviso del historial?') && borrarAviso(a.id)}
              >
                Quitar del historial
              </button>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
