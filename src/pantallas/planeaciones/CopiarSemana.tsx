// ─────────────────────────────────────────────────────────────
// CopiarSemana.tsx — Etapa 26. Copia las planeaciones de la semana
// que estás viendo a otra semana (la siguiente, u otra que elijas).
// Útil cuando repites un tema con otro grupo, o para tener la base
// de la semana que viene y solo ajustar detalles.
// No borra ni cambia nada en la semana de destino: si ahí ya hay una
// planeación para la misma clase, esa NO se copia.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Planeacion } from '../../db'
import { sumarDias } from '../../inicio/resumen'
import { copiarSemana, lunesDe, nombreSemana } from '../../planeaciones/calculo'
import { guardarCopias } from '../../planeaciones/datos'
import Modal from '../calificaciones/Modal'
import { useCalendario } from '../../calendario/datos'
import { diaLibre } from '../../calendario/calculo'

type Props = {
  lunes: string // la semana que estás viendo (de donde se copia)
  origen: Planeacion[] // sus planeaciones (ya filtradas por grupo, si elegiste uno)
  grupo?: string // nombre del grupo del filtro, para avisar que solo se copia ese
  cerrar: () => void
  listo: (lunesDestino: string) => void // al terminar: ir a ver la semana nueva
}

export default function CopiarSemana({ lunes, origen, grupo, cerrar, listo }: Props) {
  const [destino, setDestino] = useState(() => sumarDias(lunes, 7)) // por omisión, la semana siguiente
  const [guardando, setGuardando] = useState(false)
  const lunesDestino = lunesDe(destino)
  const mismaSemana = lunesDestino === lunes

  const clases = useLiveQuery(() => db.clases.toArray())
  const calendario = useCalendario() // etapa 33: no copiar a días sin clase
  const enDestino = useLiveQuery(
    () => db.planeaciones.where('fecha').between(lunesDestino, sumarDias(lunesDestino, 5), true, true).toArray(),
    [lunesDestino],
  )
  const plan =
    clases && enDestino && calendario && !mismaSemana
      ? copiarSemana(origen, lunes, lunesDestino, enDestino, clases, (f) => !!diaLibre(f, calendario))
      : null

  async function copiar() {
    if (!plan || plan.nuevas.length === 0) return
    setGuardando(true)
    try {
      await guardarCopias(plan.nuevas)
      listo(lunesDestino)
    } catch (e) {
      alert('No se pudo copiar: ' + (e as Error).message)
      setGuardando(false)
    }
  }

  const opcion = (lun: string, texto: string) => (
    <button
      className={`rounded-lg border px-3 py-1 text-sm ${lunesDestino === lun ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'}`}
      onClick={() => setDestino(lun)}
    >
      {texto}
    </button>
  )

  return (
    <Modal titulo="📋 Copiar semana" cerrar={cerrar}>
      <div className="space-y-4">
        <p className="text-sm">
          Copiar las <b>{origen.length}</b> planeaciones de <b>{nombreSemana(lunes)}</b>
          {grupo && (
            <>
              {' '}
              (solo de <b>{grupo}</b>)
            </>
          )}{' '}
          a:
        </p>

        <div className="flex flex-wrap gap-2">
          {opcion(sumarDias(lunes, 7), 'La semana siguiente')}
          {opcion(sumarDias(lunes, 14), 'En 2 semanas')}
        </div>
        <label className="block text-sm">
          U otra semana (elige cualquier día de esa semana):
          <input
            type="date"
            className="block border rounded-lg px-2 py-1 mt-1"
            value={destino}
            onChange={(e) => e.target.value && setDestino(e.target.value)}
          />
        </label>

        {mismaSemana ? (
          <p className="text-sm text-amber-700">Esa es la misma semana. Elige otra.</p>
        ) : !plan ? (
          <p className="text-sm text-slate-500">⏳ Revisando…</p>
        ) : (
          <div className="text-sm bg-slate-50 rounded-lg p-3 space-y-1">
            <p>
              Semana de destino: <b>{nombreSemana(lunesDestino)}</b>
            </p>
            <p>✅ Se copiarán <b>{plan.nuevas.length}</b> planeaciones, cada una al mismo día de la semana.</p>
            {plan.yaExisten > 0 && (
              <p className="text-amber-700">
                ⏭️ {plan.yaExisten} no se copian porque esa clase ya tiene planeación en la semana de destino.
              </p>
            )}
            {plan.enDiaLibre > 0 && (
              <p className="text-amber-700">
                ⏭️ {plan.enDiaLibre} no se copian porque caen en un día sin clase de tu calendario escolar.
              </p>
            )}
            <p className="text-xs text-slate-500">
              Las copias empiezan sin “✓ Impartida” y sin observaciones. Después puedes ajustar cada una.
            </p>
          </div>
        )}

        <div className="flex gap-2">
          <button
            className="flex-1 bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
            disabled={!plan || plan.nuevas.length === 0 || guardando}
            onClick={copiar}
          >
            {guardando ? 'Copiando…' : `Copiar ${plan?.nuevas.length ?? ''}`}
          </button>
          <button className="border rounded-lg px-4" onClick={cerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
