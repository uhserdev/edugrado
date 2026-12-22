// Pantalla 3: pasar lista. Cada toque cambia el estado del alumno:
// sin marcar → presente → ausente → tarde → presente …
// Se guarda al instante en el dispositivo (sin internet).
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Asistencia, type Estado } from '../db'
import { BarChart3, CheckCheck, Palmtree, Trash2, Undo2 } from 'lucide-react'
import { quitarLista, restaurarLista } from '../asistencia/datos'
import { fechaCorta } from '../asistencia/calculo'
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
  const [fecha, setFechaReal] = useState(fechaInicial ?? hoy())
  // Etapa 33 (mejora): quitar la lista de un día. "seguro" = segundo toque;
  // "quitada" = lo que se borró, para poder deshacerlo.
  const [seguro, setSeguro] = useState(false)
  const [quitada, setQuitada] = useState<{ fecha: string; marcas: Asistencia[] } | null>(null)
  const setFecha = (f: string) => {
    setFechaReal(f)
    setSeguro(false)
  }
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

  // Etapa 33 (mejora): borra todas las marcas de este grupo en esta fecha
  async function quitar() {
    if (!seguro) return setSeguro(true)
    const marcas = await quitarLista(grupoId, fecha)
    setSeguro(false)
    setQuitada({ fecha, marcas })
  }

  async function deshacer() {
    if (!quitada) return
    await restaurarLista(quitada.marcas)
    setQuitada(null)
  }

  // Botón "Quitar la lista de este día" (dos toques)
  const botonQuitar = (n: number) => (
    <button
      onClick={quitar}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-inset ${
        seguro ? 'bg-red-600 text-white ring-red-600 hover:bg-red-700' : 'bg-white text-red-700 ring-red-200 hover:bg-red-50'
      }`}
    >
      <Trash2 size={15} />
      {seguro ? `¿Seguro? Quitar ${n} ${n === 1 ? 'marca' : 'marcas'}` : 'Quitar la lista de este día'}
    </button>
  )
  const hayLista = (registros?.length ?? 0) > 0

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
          <div className="flex-1 space-y-2">
            <p>
              <b>Este día no hay clases</b> según tu calendario ({libre.nombre}).{' '}
              {hayLista
                ? 'Ya hay una lista guardada este día. Si la pasaste por error, quítala:'
                : 'Si de todos modos diste clase, puedes pasar lista normalmente.'}
            </p>
            {hayLista && botonQuitar(registros!.length)}
          </div>
        </div>
      )}

      {/* Lista quitada: con opción de deshacer */}
      {quitada && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-sm">
          <span className="flex-1">
            Se quitó la lista del {fechaCorta(quitada.fecha)} ({quitada.marcas.length} {quitada.marcas.length === 1 ? 'marca' : 'marcas'}).
          </span>
          <button className="inline-flex items-center gap-1 font-semibold text-blue-700" onClick={deshacer}>
            <Undo2 size={15} /> Deshacer
          </button>
          <button aria-label="Cerrar mensaje" className="px-1 text-lg leading-none text-slate-500" onClick={() => setQuitada(null)}>
            ×
          </button>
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
      {/* También en un día normal: por si pasaste lista en la fecha equivocada */}
      {hayLista && !libre && <div className="mt-6 flex justify-end">{botonQuitar(registros!.length)}</div>}
    </section>
  )
}
