// ─────────────────────────────────────────────────────────────
// Participacion.tsx — Contador rápido de participaciones.
// Un toque en ＋ suma una participación; − resta (llamada de atención).
// 🎲 elige un alumno al azar, dando prioridad a quien menos ha participado.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { db, hoy } from '../../db'
import type { CalifListo } from '../../calificaciones/datos'

type Props = { calif: CalifListo; periodoId: number; verAlumno: (id: number) => void }

export default function Participacion({ calif, periodoId, verAlumno }: Props) {
  const { datos, alumnos, resultados } = calif
  const grupoId = datos.cfg.grupoId
  const [elegido, setElegido] = useState<number | null>(null)

  const criterio = datos.criterios.find((c) => c.tipo === 'participacion')
  const suma = (id: number) => resultados.get(id)?.participaciones.get(periodoId) ?? 0
  const hoyTexto = hoy()
  const deHoy = new Map<number, number>()
  for (const p of datos.participaciones)
    if (p.periodoId === periodoId && p.fecha === hoyTexto) deHoy.set(p.alumnoId, (deHoy.get(p.alumnoId) ?? 0) + p.valor)

  async function sumar(alumnoId: number, valor: 1 | -1) {
    if (valor === -1) {
      // Quitar: si hoy le sumaste una por error, se borra esa; si no, se anota un −1
      const deHoyPositiva = await db.participaciones
        .where('alumnoId')
        .equals(alumnoId)
        .filter((p) => p.periodoId === periodoId && p.fecha === hoyTexto && p.valor === 1)
        .last()
      if (deHoyPositiva) {
        await db.participaciones.delete(deHoyPositiva.id)
        return
      }
    }
    await db.participaciones.add({ grupoId, periodoId, alumnoId, fecha: hoyTexto, valor })
  }

  // Azar "justo": más probabilidad para quien tiene menos participaciones
  function alAzar() {
    if (alumnos.length === 0) return
    const minimo = Math.min(...alumnos.map((a) => suma(a.id)))
    const pesos = alumnos.map((a) => 1 / (1 + suma(a.id) - minimo))
    let r = Math.random() * pesos.reduce((x, y) => x + y, 0)
    for (let i = 0; i < alumnos.length; i++) {
      r -= pesos[i]
      if (r <= 0) return setElegido(alumnos[i].id)
    }
    setElegido(alumnos.at(-1)!.id)
  }

  const nombreElegido = alumnos.find((a) => a.id === elegido)?.nombre

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl shadow p-3 flex flex-wrap items-center gap-3">
        <button className="bg-purple-600 text-white rounded-lg px-4 py-2 font-medium" onClick={alAzar}>
          🎲 Alumno al azar
        </button>
        {nombreElegido && <span className="text-xl font-semibold text-purple-700">{nombreElegido}</span>}
      </div>

      <p className="text-sm text-slate-600">
        {criterio
          ? `Cuenta para el criterio “${criterio.nombre}” (${criterio.peso} %): ${criterio.meta} participaciones = calificación máxima.`
          : 'Ningún criterio es de tipo participación: el conteo es solo informativo. Puedes agregar uno en ⚙️ Configurar.'}
      </p>

      <ul className="grid sm:grid-cols-2 gap-2">
        {alumnos.map((a) => {
          const total = suma(a.id)
          const hoyN = deHoy.get(a.id) ?? 0
          const pct = criterio && criterio.meta > 0 ? Math.min(Math.max(total / criterio.meta, 0), 1) : null
          return (
            <li
              key={a.id}
              className={`bg-white rounded-xl shadow p-2 flex items-center gap-2 ${elegido === a.id ? 'ring-2 ring-purple-500' : ''}`}
            >
              <button
                className="w-11 h-11 rounded-full border-2 text-xl text-slate-500 shrink-0"
                onClick={() => sumar(a.id, -1)}
                aria-label={`Quitar participación a ${a.nombre}`}
              >
                −
              </button>
              <button className="flex-1 text-left min-w-0" onClick={() => verAlumno(a.id)}>
                <div className="truncate">{a.nombre}</div>
                {pct != null && (
                  <div className="h-1.5 bg-slate-100 rounded mt-1">
                    <div className="h-1.5 bg-purple-500 rounded" style={{ width: `${pct * 100}%` }} />
                  </div>
                )}
              </button>
              <div className="text-center w-12">
                <div className="text-xl font-bold">{total}</div>
                {hoyN !== 0 && <div className="text-xs text-purple-600">hoy {hoyN > 0 ? `+${hoyN}` : hoyN}</div>}
              </div>
              <button
                className="w-11 h-11 rounded-full bg-purple-600 text-white text-xl shrink-0 active:scale-95"
                onClick={() => sumar(a.id, 1)}
                aria-label={`Sumar participación a ${a.nombre}`}
              >
                ＋
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
