// ─────────────────────────────────────────────────────────────
// RecibirPaquete.tsx — Abrir lo que te compartieron (etapa 25).
//   1. Eliges el archivo .json o pegas el código
//   2. Ves qué trae y marcas lo que quieres
//   3. "Agregar a mi app"
// Nada se guarda hasta el paso 3.
// Etapa 34: también el calendario escolar (sumarlo o reemplazar el tuyo).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, hoy } from '../../db'
import { sumarDias } from '../../inicio/resumen'
import { lunesDe, nombreSemana, tituloDe } from '../../planeaciones/calculo'
import { firmaPlantilla, firmaRubrica, leerEntrada, resumenPaquete, yaTienesEvento, type Paquete } from '../../compartir/paquete'
import { NOMBRE_TIPO, rangoTexto } from '../../calendario/calculo'
import { PUNTO } from '../../calendario/colores'
import { firmasExistentes, importarPaquete } from '../../compartir/datos'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

// Lo que se está revisando: el paquete y qué está marcado (por posición)
interface Revision {
  paquete: Paquete
  descartados: number
  repetidasR: Set<number> // rúbricas que ya tienes iguales
  repetidasT: Set<number>
  selR: Set<number>
  selT: Set<number>
  selP: Set<number>
  repetidosC: Set<number> // etapa 34: días del calendario que ya tienes
  selC: Set<number>
  modoC: 'agregar' | 'reemplazar'
  cuantosTengo: number // cuántas fechas tiene ya tu calendario
}

const indices = (n: number) => [...Array(n).keys()]

export default function RecibirPaquete() {
  const grupos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())
  const [pegado, setPegado] = useState('')
  const [error, setError] = useState('')
  const [rev, setRev] = useState<Revision | null>(null)
  const [lunes, setLunes] = useState(() => lunesDe(hoy()))
  const [grupoId, setGrupoId] = useState<number | undefined>()
  const [listo, setListo] = useState('')

  async function revisar(entrada: string) {
    setError('')
    setListo('')
    const lectura = await leerEntrada(entrada)
    if (!lectura.ok) {
      setError(lectura.error)
      setRev(null)
      return
    }
    const p = lectura.paquete
    const ya = await firmasExistentes()
    const repetidasR = new Set(indices(p.rubricas.length).filter((i) => ya.rubricas.has(firmaRubrica(p.rubricas[i]))))
    const repetidasT = new Set(indices(p.plantillas.length).filter((i) => ya.plantillas.has(firmaPlantilla(p.plantillas[i]))))
    const miCalendario = await db.calendario.toArray()
    const repetidosC = new Set(indices(p.calendario.length).filter((i) => yaTienesEvento(p.calendario[i], miCalendario)))
    setRev({
      paquete: p,
      descartados: lectura.descartados,
      repetidasR,
      repetidasT,
      // Todo marcado, menos lo que ya tienes igualito
      selR: new Set(indices(p.rubricas.length).filter((i) => !repetidasR.has(i))),
      selT: new Set(indices(p.plantillas.length).filter((i) => !repetidasT.has(i))),
      selP: new Set(indices(p.planeaciones.length)),
      repetidosC,
      selC: new Set(indices(p.calendario.length).filter((i) => !repetidosC.has(i))),
      modoC: 'agregar',
      cuantosTengo: miCalendario.length,
    })
  }

  async function abrirArchivo(archivo: File | undefined) {
    if (!archivo) return
    if (archivo.size > 2_000_000) {
      setError('El archivo es demasiado grande para ser un paquete de EduGrado.')
      return
    }
    await revisar(await archivo.text())
  }

  async function agregar() {
    if (!rev) return
    if (
      rev.modoC === 'reemplazar' &&
      rev.selC.size > 0 &&
      rev.cuantosTengo > 0 &&
      !confirm(`Se borrarán las ${rev.cuantosTengo} fechas de tu calendario y quedarán solo las que recibiste. ¿Seguir?`)
    )
      return
    const r = await importarPaquete(rev.paquete, {
      rubricas: [...rev.selR],
      plantillas: [...rev.selT],
      planeaciones: [...rev.selP],
      lunes,
      grupoId,
      calendario: [...rev.selC],
      modoCalendario: rev.modoC,
    })
    setRev(null)
    setPegado('')
    setListo(`✅ Agregado a tu app: ${resumenPaquete({ rubricas: Array(r.rubricas), plantillas: Array(r.plantillas), planeaciones: Array(r.planeaciones), calendario: Array(r.calendario) })}.`)
  }

  const caja = 'bg-white rounded-xl shadow p-4 mb-3'

  // ── Paso 1: abrir ──
  if (!rev) {
    return (
      <div>
        {listo && (
          <p className="bg-green-50 text-green-800 rounded-lg p-3 mb-3" role="status">
            {listo} Las encuentras en 📐 Rúbricas, en Avisos para padres (⭐) y en 🗓️ Agenda (Planeaciones y Calendario).
          </p>
        )}
        <div className={caja}>
          <h3 className="font-semibold mb-2">Opción 1: abrir el archivo</h3>
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Archivo del paquete"
            onChange={(e) => {
              void abrirArchivo(e.target.files?.[0])
              e.target.value = '' // así puedes volver a elegir el mismo archivo
            }}
          />
        </div>
        <div className={caja}>
          <h3 className="font-semibold mb-2">Opción 2: pegar el código</h3>
          <textarea
            className="w-full border rounded-lg p-2 text-xs font-mono h-24"
            placeholder="Pega aquí el mensaje con el código EDUGRADO1.…"
            aria-label="Código pegado"
            value={pegado}
            onChange={(e) => setPegado(e.target.value)}
          />
          <button
            className="bg-blue-600 text-white rounded-lg px-4 py-2 mt-2 disabled:opacity-50"
            disabled={!pegado.trim()}
            onClick={() => revisar(pegado)}
          >
            Revisar
          </button>
        </div>
        {error && (
          <p className="bg-red-50 text-red-700 rounded-lg p-3" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  // ── Paso 2: elegir ──
  const p = rev.paquete
  type Campo = 'selR' | 'selT' | 'selP' | 'selC'
  const alternar = (campo: Campo, i: number) => {
    const s = new Set(rev[campo])
    if (s.has(i)) s.delete(i)
    else s.add(i)
    setRev({ ...rev, [campo]: s })
  }
  const total = rev.selR.size + rev.selT.size + rev.selP.size + rev.selC.size
  const yaLaTienes = <span className="text-xs bg-slate-100 text-slate-600 rounded px-1 ml-1">ya tienes una igual</span>
  const casilla = (campo: Campo, i: number, texto: string, detalle: string, repetida = false) => (
    <label key={i} className="flex items-start gap-2 py-1 cursor-pointer">
      <input type="checkbox" className="mt-1" checked={rev[campo].has(i)} onChange={() => alternar(campo, i)} />
      <span>
        {texto}
        {repetida && yaLaTienes}
        <span className="block text-xs text-slate-500">{detalle}</span>
      </span>
    </label>
  )

  return (
    <div>
      <div className={caja}>
        <p>
          📦 Paquete {p.de ? <>de <b>{p.de}</b></> : 'compartido'}
          {p.creado && <span className="text-slate-500"> · {new Date(p.creado + 'T12:00').toLocaleDateString('es')}</span>}
        </p>
        <p className="text-sm text-slate-500">Trae {resumenPaquete(p)}. Marca lo que quieres agregar.</p>
        {rev.descartados > 0 && (
          <p className="text-sm text-amber-700 mt-1">⚠️ {rev.descartados} elemento(s) venían dañados y no se pueden usar.</p>
        )}
      </div>

      {p.rubricas.length > 0 && (
        <div className={caja}>
          <h3 className="font-semibold">Rúbricas</h3>
          {p.rubricas.map((r, i) =>
            casilla('selR', i, r.nombre, `${r.criterios.length} criterio(s) · ${r.niveles.map((n) => n.nombre).join(' / ')}`, rev.repetidasR.has(i)),
          )}
        </div>
      )}

      {p.plantillas.length > 0 && (
        <div className={caja}>
          <h3 className="font-semibold">Plantillas de avisos</h3>
          {p.plantillas.map((t, i) => casilla('selT', i, t.nombre, t.texto.slice(0, 80), rev.repetidasT.has(i)))}
        </div>
      )}

      {p.planeaciones.length > 0 && (
        <div className={caja}>
          <h3 className="font-semibold">Planeaciones</h3>
          {p.planeaciones.map((x, i) => casilla('selP', i, tituloDe(x), [DIAS[x.dia], x.materia].filter(Boolean).join(' · ')))}
          {rev.selP.size > 0 && (
            <div className="mt-2 pt-2 border-t space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span>Pegarlas en la semana:</span>
                <button className="border rounded-lg px-2" aria-label="Semana anterior" onClick={() => setLunes(sumarDias(lunes, -7))}>
                  ◀
                </button>
                <b>{nombreSemana(lunes)}</b>
                <button className="border rounded-lg px-2" aria-label="Semana siguiente" onClick={() => setLunes(sumarDias(lunes, 7))}>
                  ▶
                </button>
              </div>
              <label className="flex items-center gap-2">
                Para el grupo:
                <select
                  className="border rounded-lg px-2 py-1 bg-white"
                  value={grupoId ?? ''}
                  onChange={(e) => setGrupoId(e.target.value ? Number(e.target.value) : undefined)}
                >
                  <option value="">(sin grupo)</option>
                  {(grupos ?? []).filter(esActivo).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-slate-500">
                Cada una cae en su mismo día de la semana. Si eliges grupo y la materia coincide con tu horario, se
                acomoda sola en esa clase.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Etapa 34: el calendario escolar */}
      {p.calendario.length > 0 && (
        <div className={caja}>
          <h3 className="font-semibold">
            Calendario escolar
            {p.calendario.length > 1 && (
              <button
                className="text-xs text-blue-700 ml-2 font-normal"
                onClick={() =>
                  setRev({ ...rev, selC: rev.selC.size === p.calendario.length ? new Set() : new Set(indices(p.calendario.length)) })
                }
              >
                {rev.selC.size === p.calendario.length ? 'Quitar todas' : 'Marcar todas'}
              </button>
            )}
          </h3>
          <div className="max-h-72 overflow-y-auto">
            {p.calendario.map((e, i) => (
              <label key={i} className="flex items-start gap-2 py-1 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={rev.selC.has(i)} onChange={() => alternar('selC', i)} />
                <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[e.tipo]}`} />
                <span>
                  {e.nombre}
                  {rev.repetidosC.has(i) && yaLaTienes}
                  <span className="block text-xs text-slate-500">
                    {rangoTexto(e.inicio, e.fin, true)} · {NOMBRE_TIPO[e.tipo]}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {rev.cuantosTengo > 0 && (
            <fieldset className="mt-2 pt-2 border-t space-y-1 text-sm">
              <legend className="sr-only">Qué hacer con tu calendario</legend>
              <label className="flex items-start gap-2">
                <input type="radio" className="mt-1" checked={rev.modoC === 'agregar'} onChange={() => setRev({ ...rev, modoC: 'agregar' })} />
                <span>
                  <b>Sumar</b> a mi calendario (solo lo que me falta)
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  className="mt-1"
                  checked={rev.modoC === 'reemplazar'}
                  onChange={() => setRev({ ...rev, modoC: 'reemplazar', selC: new Set(indices(p.calendario.length)) })}
                />
                <span>
                  <b>Reemplazar</b> mi calendario por este
                  <span className="block text-xs text-slate-500">
                    Útil si la escuela cambió una fecha: se borran tus {rev.cuantosTengo} fechas y quedan las que recibiste.
                  </span>
                </span>
              </label>
            </fieldset>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="bg-blue-600 text-white rounded-lg px-4 py-2 disabled:opacity-50" disabled={total === 0} onClick={agregar}>
          📥 Agregar a mi app ({total})
        </button>
        <button className="border rounded-lg px-4 py-2 bg-white" onClick={() => setRev(null)}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
