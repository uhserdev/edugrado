// Ventana con la asistencia de UN alumno: cada día con su color.
// Útil para enseñarla a los padres en una junta.
import type { Estado } from '../../db'
import { fechaCorta, type FilaAlumno } from '../../asistencia/calculo'
import Modal from '../calificaciones/Modal'

const estilo: Record<Estado, string> = {
  presente: 'bg-green-100 text-green-800',
  ausente: 'bg-red-100 text-red-800 font-semibold',
  tarde: 'bg-amber-100 text-amber-800',
  justificado: 'bg-blue-100 text-blue-800',
}
const nombre: Record<Estado, string> = {
  presente: 'Asistió',
  ausente: 'Falta',
  tarde: 'Retardo',
  justificado: 'Justificada',
}

type Props = { fila: FilaAlumno; fechas: string[]; titulo: string; cerrar: () => void }

export default function DetalleAsistencia({ fila, fechas, titulo, cerrar }: Props) {
  const c = fila.conteo
  return (
    <Modal titulo={fila.alumno.nombre} cerrar={cerrar}>
      <p className="text-sm text-slate-600 mb-3">
        {titulo}: {c.pct == null ? 'sin datos' : `${Math.round(c.pct * 100)} % de asistencia`} · {c.faltas} falta(s) ·{' '}
        {c.retardos} retardo(s) · {c.justificadas} justificada(s)
        {fila.racha > 1 && ` · máximo ${fila.racha} faltas seguidas`}
      </p>
      {fila.alertas.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {fila.alertas.map((a) => (
            <span key={a.texto} className={`text-xs rounded-full px-2 py-0.5 ${a.nivel === 'alto' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
              🚨 {a.texto}
            </span>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-1 text-xs">
        {fechas.map((f) => {
          const e = fila.porFecha.get(f)
          return (
            <li key={f} className={`rounded-lg p-1.5 text-center ${e ? estilo[e] : 'bg-slate-50 text-slate-400'}`}>
              <div>{fechaCorta(f, false)}</div>
              <div>{e ? nombre[e] : 'Sin marcar'}</div>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
