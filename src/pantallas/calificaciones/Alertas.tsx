// ─────────────────────────────────────────────────────────────
// Alertas.tsx — Panel de alumnos que necesitan atención.
// Junta calificaciones + asistencia + trabajos sin entregar + tendencia,
// para detectar a tiempo a quien va en riesgo de reprobar.
// ─────────────────────────────────────────────────────────────
import { alertasDe, formatear } from '../../calificaciones/calculo'
import type { CalifListo } from '../../calificaciones/datos'

type Props = { calif: CalifListo; periodoId: number; verAlumno: (id: number) => void }

export default function Alertas({ calif, verAlumno }: Props) {
  const { datos, alumnos, resultados } = calif
  const { cfg } = datos

  const lista = alumnos
    .map((a) => {
      const r = resultados.get(a.id)!
      const alertas = alertasDe(r, datos.periodos, cfg)
      const altas = alertas.filter((x) => x.nivel === 'alto').length
      return { a, r, alertas, puntos: altas * 10 + alertas.length }
    })
    .filter((x) => x.alertas.length > 0)
    .sort((x, y) => y.puntos - x.puntos || (x.r.final.valor ?? 0) - (y.r.final.valor ?? 0))

  if (lista.length === 0)
    return (
      <div className="bg-green-50 text-green-800 rounded-xl p-6 text-center">
        <div className="text-4xl mb-2">🎉</div>
        Ningún alumno tiene alertas por ahora.
        <p className="text-sm mt-2 text-green-700">
          Aquí aparecerán quienes tengan promedio bajo, asistencia menor a 80 %, 3 o más trabajos sin entregar, o
          bajen de calificación.
        </p>
      </div>
    )

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-600">
        {lista.length} alumno(s) necesitan atención. Los más urgentes van primero. Toca uno para ver su ficha.
      </p>
      {lista.map(({ a, r, alertas }) => {
        const alto = alertas.some((x) => x.nivel === 'alto')
        return (
          <button
            key={a.id}
            onClick={() => verAlumno(a.id)}
            className={`w-full text-left bg-white rounded-xl shadow p-3 border-l-4 ${alto ? 'border-red-500' : 'border-amber-400'}`}
          >
            <div className="flex items-center gap-2">
              <span className="font-medium flex-1">{a.nombre}</span>
              <span className="text-sm text-slate-500">
                Prom. {formatear(r.final.valor, cfg)}
                {r.asistencia.pct != null && ` · Asist. ${Math.round(r.asistencia.pct * 100)} %`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {alertas.map((x) => (
                <span
                  key={x.texto}
                  className={`text-xs rounded-full px-2 py-0.5 ${x.nivel === 'alto' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}
                >
                  {x.texto}
                </span>
              ))}
            </div>
          </button>
        )
      })}
    </div>
  )
}
