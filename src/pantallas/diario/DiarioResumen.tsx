// ─────────────────────────────────────────────────────────────
// DiarioResumen.tsx — Lo más reciente del diario de UN alumno, en
// chiquito (etapa 29). Se ve dentro de su ficha de calificaciones.
// ─────────────────────────────────────────────────────────────
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { TIPOS, contarTipos, idsDelAlumno, masNuevaPrimero } from '../../diario/calculo'

type Props = { alumnoId: number; abrir: () => void }

const corta = (f: string) => new Date(f + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })

export default function DiarioResumen({ alumnoId, abrir }: Props) {
  const entradas = useLiveQuery(async () => {
    const ids = idsDelAlumno(alumnoId, await db.alumnos.toArray())
    return (await db.diario.where('alumnoId').anyOf(ids).toArray()).sort(masNuevaPrimero)
  }, [alumnoId])
  if (!entradas) return null
  const c = contarTipos(entradas)

  return (
    <div className="border rounded-xl p-3 space-y-2">
      <div className="flex items-center gap-2">
        <h4 className="font-medium flex-1">📓 Diario</h4>
        {entradas.length > 0 && (
          <span className="text-xs text-slate-500">
            {TIPOS.logro.icono} {c.logro} · {TIPOS.conducta.icono} {c.conducta} · {TIPOS.nota.icono} {c.nota}
          </span>
        )}
        <button className="text-sm text-teal-700" onClick={abrir}>
          {entradas.length ? 'Ver todo / anotar' : '+ Anotar'}
        </button>
      </div>
      {entradas.length === 0 ? (
        <p className="text-xs text-slate-500">Sin anotaciones todavía.</p>
      ) : (
        <ul className="text-sm space-y-1">
          {entradas.slice(0, 3).map((e) => (
            <li key={e.id} className="flex gap-2">
              <span className="text-xs text-slate-500 w-14 shrink-0">{corta(e.fecha)}</span>
              <span>
                {TIPOS[e.tipo].icono} {e.texto}
                {e.enBoleta === 1 && <span title="Sale en la boleta"> 🧾</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
