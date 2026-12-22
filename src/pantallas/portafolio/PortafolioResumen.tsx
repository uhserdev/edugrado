// ─────────────────────────────────────────────────────────────
// PortafolioResumen.tsx — Las últimas fotos del portafolio de UN
// alumno, en chiquito (etapa 35). Se ve dentro de su ficha.
// ─────────────────────────────────────────────────────────────
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { idsDelAlumno } from '../../diario/calculo'
import { masNuevaPrimero } from '../../portafolio/calculo'

type Props = { alumnoId: number; abrir: () => void }

export default function PortafolioResumen({ alumnoId, abrir }: Props) {
  const evidencias = useLiveQuery(async () => {
    const ids = idsDelAlumno(alumnoId, await db.alumnos.toArray())
    return (await db.evidencias.where('alumnoId').anyOf(ids).toArray()).sort(masNuevaPrimero)
  }, [alumnoId])
  if (!evidencias) return null

  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <h4 className="flex-1 font-semibold">Portafolio</h4>
        {evidencias.length > 0 && <span className="text-xs text-slate-500">{evidencias.length} evidencias</span>}
        <button className="text-sm text-blue-700" onClick={abrir}>
          {evidencias.length ? 'Ver todo / agregar' : '+ Agregar fotos'}
        </button>
      </div>
      {evidencias.length === 0 ? (
        <p className="text-xs text-slate-500">Sin fotos de sus trabajos todavía.</p>
      ) : (
        <button className="grid w-full grid-cols-5 gap-1.5" onClick={abrir} aria-label="Abrir su portafolio">
          {evidencias.slice(0, 5).map((e) => (
            <img key={e.id} src={e.miniatura} alt={e.titulo} title={e.titulo} className="aspect-square w-full rounded-md object-cover" />
          ))}
        </button>
      )}
    </div>
  )
}
