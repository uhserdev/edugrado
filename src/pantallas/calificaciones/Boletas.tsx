// ─────────────────────────────────────────────────────────────
// Boletas.tsx — Pestaña 🧾 Boletas: datos de la escuela, observaciones
// por alumno y botones para descargar la boleta en PDF de uno, de
// varios o de todo el grupo (un PDF con una hoja por alumno).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db'
import { paraBoleta } from '../../diario/calculo'
import { estadoDe, formatear } from '../../calificaciones/calculo'
import type { CalifListo } from '../../calificaciones/datos'
import { guardarEncabezado, leerEncabezado, type Encabezado } from '../../reportes/encabezado'
import {
  descargarBoletas,
  guardarObservaciones,
  leerObservaciones,
  mapaObservaciones,
} from '../../reportes/generar'
import { claseEstado } from './colores'

type Props = { calif: CalifListo; verAlumno: (id: number) => void }

const campos: { id: keyof Encabezado; texto: string; ejemplo: string }[] = [
  { id: 'escuela', texto: 'Escuela', ejemplo: 'Esc. Prim. Benito Juárez' },
  { id: 'cct', texto: 'C.C.T. (opcional)', ejemplo: '09DPR1234X' },
  { id: 'ciclo', texto: 'Ciclo escolar', ejemplo: '2026-2027' },
  { id: 'docente', texto: 'Docente', ejemplo: 'Mtra. Ana López' },
  { id: 'director', texto: 'Director(a) (opcional)', ejemplo: 'Mtro. Luis Pérez' },
]

export default function Boletas({ calif, verAlumno }: Props) {
  const { alumnos, resultados, datos, grupo } = calif
  const grupoId = grupo?.id ?? 0
  const [enc, setEnc] = useState(leerEncabezado)
  const [obs, setObs] = useState(() => leerObservaciones(grupoId))
  const [elegidos, setElegidos] = useState<Set<number>>(new Set())
  const [conDesglose, setConDesglose] = useState(true)
  const [ocupado, setOcupado] = useState<string | null>(null)
  // Etapa 29: anotaciones del diario que saldrán en cada boleta
  const delDiario = useLiveQuery(async () => paraBoleta(await db.diario.where('grupoId').equals(grupoId).toArray()), [grupoId])

  function cambiar(campo: keyof Encabezado, valor: string) {
    const nuevo = { ...enc, [campo]: valor }
    setEnc(nuevo)
    guardarEncabezado(nuevo) // se guarda al escribir: no hay botón "Guardar"
  }

  function cambiarObs(alumnoId: number, texto: string) {
    const nuevas = { ...obs, [alumnoId]: texto }
    setObs(nuevas)
    guardarObservaciones(grupoId, nuevas)
  }

  function alternar(id: number) {
    const s = new Set(elegidos)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setElegidos(s)
  }

  async function descargar(ids: number[], clave: string) {
    setOcupado(clave)
    try {
      const lista = alumnos.filter((a) => ids.includes(a.id))
      await descargarBoletas(calif, lista, { conDesglose, observaciones: mapaObservaciones(grupoId) })
    } catch (e) {
      alert('No se pudo crear el PDF: ' + (e as Error).message)
    } finally {
      setOcupado(null)
    }
  }

  // Abierto al entrar solo si faltan datos. Se calcula UNA vez (useState con función):
  // si dependiera de "enc", la sección se cerraría sola mientras escribes.
  const [abierto] = useState(() => !enc.escuela.trim() || !enc.docente.trim())

  return (
    <div className="space-y-4">
      <details className="bg-white rounded-xl shadow p-3" open={abierto}>
        <summary className="cursor-pointer font-medium">🏫 Datos de la escuela (salen en todas las boletas)</summary>
        <div className="grid sm:grid-cols-2 gap-2 mt-3">
          {campos.map((c) => (
            <label key={c.id} className="text-sm">
              <span className="text-slate-600">{c.texto}</span>
              <input
                className="w-full border rounded-lg px-2 py-1"
                placeholder={c.ejemplo}
                value={enc[c.id]}
                onChange={(e) => cambiar(c.id, e.target.value)}
              />
            </label>
          ))}
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={conDesglose} onChange={(e) => setConDesglose(e.target.checked)} />
          Mostrar el % logrado en cada criterio
        </label>
        <div className="flex-1" />
        {elegidos.size > 0 && (
          <button
            className="border rounded-lg px-3 py-1 bg-white disabled:opacity-50"
            disabled={!!ocupado}
            onClick={() => descargar([...elegidos], 'elegidos')}
          >
            {ocupado === 'elegidos' ? '⏳ Creando…' : `📄 ${elegidos.size} seleccionada(s)`}
          </button>
        )}
        <button
          className="bg-blue-600 text-white rounded-lg px-3 py-1 disabled:opacity-50"
          disabled={!!ocupado}
          onClick={() => descargar(alumnos.map((a) => a.id), 'todos')}
        >
          {ocupado === 'todos' ? '⏳ Creando…' : '📄 Boletas de todo el grupo'}
        </button>
      </div>

      <ul className="space-y-2">
        {alumnos.map((a) => {
          const r = resultados.get(a.id)
          const v = r?.final.valor ?? null
          return (
            <li key={a.id} className="bg-white rounded-xl shadow p-3 flex flex-wrap items-center gap-2">
              <input
                type="checkbox"
                checked={elegidos.has(a.id)}
                onChange={() => alternar(a.id)}
                aria-label={`Elegir a ${a.nombre}`}
              />
              <button className="flex-1 text-left font-medium min-w-40" onClick={() => verAlumno(a.id)}>
                {a.nombre}
              </button>
              <span className={`rounded-lg px-2 py-0.5 text-sm font-bold ${claseEstado(estadoDe(v, datos.cfg))}`}>
                {formatear(v, datos.cfg)}
              </span>
              <button
                className="border rounded-lg px-3 py-1 text-sm disabled:opacity-50"
                disabled={!!ocupado}
                onClick={() => descargar([a.id], `a${a.id}`)}
              >
                {ocupado === `a${a.id}` ? '⏳' : '📄 Boleta'}
              </button>
              <input
                className="w-full border rounded-lg px-2 py-1 text-sm"
                placeholder="Observación para la boleta (opcional)"
                value={obs[a.id] ?? ''}
                onChange={(e) => cambiarObs(a.id, e.target.value)}
              />
              {(delDiario?.get(a.id)?.length ?? 0) > 0 && (
                <p className="w-full text-xs text-slate-500">
                  📓 También sale de su diario: {delDiario!.get(a.id)!.join(' ')}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-slate-500">
        La boleta también incluye sola: situación (aprobado / en riesgo), cuánto necesita para aprobar,
        las alertas, la asistencia de cada periodo con fechas y las anotaciones del 📓 diario marcadas con 🧾.
      </p>
    </div>
  )
}
