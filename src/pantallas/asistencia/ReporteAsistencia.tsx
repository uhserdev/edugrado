// ─────────────────────────────────────────────────────────────
// ReporteAsistencia.tsx — Reportes de asistencia de un grupo:
// por periodo (mes, trimestre, fechas que elijas o todo el curso),
// % de cada alumno, alertas de faltas y exportar a Excel o PDF.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Asistencia, type Periodo } from '../../db'
import { quitarLista, restaurarLista } from '../../asistencia/datos'
import type { Pantalla } from '../../App'
import {
  fechaCorta,
  rangoMes,
  reporteGrupo,
  umbralesPorDefecto,
  type FilaAlumno,
  type Rango,
  type Umbrales,
} from '../../asistencia/calculo'
import { entregarArchivo } from '../../archivos'
import { leerEncabezado } from '../../reportes/encabezado'
import DetalleAsistencia from './DetalleAsistencia'
import { CalendarX2, ClipboardCheck, Trash2, Undo2 } from 'lucide-react'
import { useCalendario } from '../../calendario/datos'
import { cicloActual, diaLibre, diasSinLista } from '../../calendario/calculo'
import { Regresar } from '../../ui/navegacion'

type Props = { grupoId: number; ir: (p: Pantalla) => void }

// El rango de fechas y su nombre según el modo elegido
function elegirRango(
  modo: Modo,
  mes: string,
  periodo: Periodo | undefined,
  desde: string,
  hasta: string,
): { rango: Rango; titulo: string } {
  if (modo === 'mes') {
    const [a, m] = mes.split('-').map(Number)
    const nombre = new Date(a, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
    return { rango: rangoMes(mes), titulo: nombre[0].toUpperCase() + nombre.slice(1) }
  }
  if (modo === 'periodo' && periodo) return { rango: { desde: periodo.inicio, hasta: periodo.fin }, titulo: periodo.nombre }
  if (modo === 'fechas') return { rango: { desde, hasta }, titulo: `${fechaCorta(desde)} al ${fechaCorta(hasta)}` }
  return { rango: {}, titulo: 'Todo el curso' }
}

// Qué fechas abarca el reporte
type Modo = 'mes' | 'periodo' | 'fechas' | 'todo'

const CLAVE_UMBRALES = 'edugrado.umbralesAsistencia'
function leerUmbrales(): Umbrales {
  try {
    return { ...umbralesPorDefecto, ...JSON.parse(localStorage.getItem(CLAVE_UMBRALES) ?? '{}') }
  } catch {
    return umbralesPorDefecto
  }
}

export default function ReporteAsistencia({ grupoId, ir }: Props) {
  const grupo = useLiveQuery(() => db.grupos.get(grupoId), [grupoId])
  const alumnos = useLiveQuery(() => db.alumnos.where('grupoId').equals(grupoId).sortBy('nombre'), [grupoId])
  const registros = useLiveQuery(() => db.asistencias.where('grupoId').equals(grupoId).toArray(), [grupoId])
  // Si el grupo ya tiene calificaciones, usamos sus periodos y el valor del retardo
  const cfg = useLiveQuery(() => db.configCalif.get(grupoId), [grupoId])
  const periodos = useLiveQuery(
    () => db.periodos.where('grupoId').equals(grupoId).sortBy('orden'),
    [grupoId],
  )

  // Etapa 33: el calendario escolar y los días de la semana en que este grupo tiene clase
  const calendario = useCalendario()
  const diasDelGrupo = useLiveQuery(
    async () => new Set((await db.clases.toArray()).filter((c) => c.grupoId === grupoId).map((c) => c.dia)),
    [grupoId],
  )

  const [modo, setModo] = useState<Modo>('mes')
  const [mes, setMes] = useState(hoy().slice(0, 7)) // "2026-12"
  const [periodoId, setPeriodoId] = useState<number>()
  const [desde, setDesde] = useState(hoy().slice(0, 8) + '01')
  const [hasta, setHasta] = useState(hoy())
  const [umbrales, setUmbrales] = useState(leerUmbrales)
  const [soloAlertas, setSoloAlertas] = useState(false)
  const [orden, setOrden] = useState<'lista' | 'faltas'>('lista')
  const [detalle, setDetalle] = useState<FilaAlumno | null>(null)
  const [ocupado, setOcupado] = useState(false)
  // Etapa 33 (mejora): quitar una lista pasada en día sin clase (dos toques + deshacer)
  const [porQuitar, setPorQuitar] = useState<string | null>(null)
  const [quitada, setQuitada] = useState<{ fecha: string; marcas: Asistencia[] } | null>(null)

  async function quitar(fecha: string) {
    if (porQuitar !== fecha) return setPorQuitar(fecha)
    const marcas = await quitarLista(grupoId, fecha)
    setPorQuitar(null)
    setQuitada({ fecha, marcas })
  }

  const conFechas = (periodos ?? []).filter((p) => p.inicio || p.fin)
  const periodo = conFechas.find((p) => p.id === periodoId) ?? conFechas[0]

  const { rango, titulo } = elegirRango(modo, mes, periodo, desde, hasta)

  const retardo = cfg?.retardo ?? 1
  // El cálculo es rápido (unos cientos de registros), así que lo hacemos
  // directo en cada dibujo; no hace falta useMemo.
  const rep = alumnos && registros ? reporteGrupo(alumnos, registros, rango, retardo, umbrales) : null

  if (!rep || grupo === undefined || !calendario || !diasDelGrupo) return <p className="p-4">⏳ Cargando…</p>

  function cambiarUmbral(campo: keyof Umbrales, valor: number) {
    const nuevos = { ...umbrales, [campo]: Math.max(0, valor || 0) }
    setUmbrales(nuevos)
    localStorage.setItem(CLAVE_UMBRALES, JSON.stringify(nuevos))
  }

  const nombreArchivo = `Asistencia ${grupo?.nombre ?? ''} - ${titulo}`

  async function exportarCsv() {
    const { csvAsistencia } = await import('../../asistencia/exportar')
    await entregarArchivo(csvAsistencia(rep!), `${nombreArchivo}.csv`)
  }

  async function exportarPdf() {
    setOcupado(true)
    try {
      // import() "diferido": pdf-lib se descarga solo cuando se pide un PDF
      const { pdfAsistencia } = await import('../../asistencia/exportar')
      const blob = await pdfAsistencia(rep!, grupo?.nombre ?? '', titulo, leerEncabezado())
      await entregarArchivo(blob, `${nombreArchivo}.pdf`)
    } catch (e) {
      alert('No se pudo crear el PDF: ' + (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  let filas = soloAlertas ? rep.filas.filter((f) => f.alertas.length) : rep.filas
  if (orden === 'faltas')
    filas = [...filas].sort((a, b) => b.conteo.faltas - a.conteo.faltas || (a.conteo.pct ?? 1) - (b.conteo.pct ?? 1))

  // Etapa 33: días de clase (según el calendario y tu horario) en los que no pasaste lista,
  // y listas que pasaste en días marcados sin clase. Solo hasta hoy.
  const fechaHoy = hoy()
  const sinHorario = diasDelGrupo.size === 0 // sin horario, suponemos lunes a viernes
  const ciclo = cicloActual(calendario, fechaHoy)
  const desdeCal = rango.desde ?? ciclo?.inicio ?? rep.fechas[0]
  const hastaCal = rango.hasta && rango.hasta < fechaHoy ? rango.hasta : fechaHoy
  const faltoLista =
    calendario.length > 0 && desdeCal
      ? diasSinLista(desdeCal, hastaCal, calendario, sinHorario ? new Set([1, 2, 3, 4, 5]) : diasDelGrupo, new Set(rep.fechas))
      : []
  const enDiaLibre = rep.fechas
    .map((f) => ({ f, libre: diaLibre(f, calendario) }))
    .filter((x) => x.libre && x.libre.tipo !== 'fuera')

  const faltasTotales = rep.filas.reduce((s, f) => s + f.conteo.faltas, 0)
  const tarjeta = 'bg-white rounded-xl shadow p-3'
  const boton = (activo: boolean) =>
    `px-3 py-1 rounded-lg text-sm ${activo ? 'bg-slate-800 text-white' : 'bg-white border'}`
  const colorPct = (p: number | null) =>
    p == null ? 'text-slate-400' : p * 100 < umbrales.pct - 10 ? 'text-red-700' : p * 100 < umbrales.pct ? 'text-amber-700' : 'text-green-700'

  return (
    <section className="space-y-4">
      <div>
        <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-slate-900">Asistencia</h2>
            <p className="text-slate-500">{grupo?.nombre}</p>
          </div>
          <button
            className="inline-flex items-center gap-1.5 text-sm font-semibold bg-green-700 hover:bg-green-800 text-white rounded-lg px-3.5 py-2"
            onClick={() => ir({ tipo: 'lista', grupoId })}
          >
            <ClipboardCheck size={16} /> Pasar lista
          </button>
        </div>
      </div>

      {/* ── 1. ¿Qué fechas? ── */}
      <div className="bg-white rounded-xl shadow p-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          <button className={boton(modo === 'mes')} onClick={() => setModo('mes')}>
            Mes
          </button>
          {conFechas.length > 0 && (
            <button className={boton(modo === 'periodo')} onClick={() => setModo('periodo')}>
              Periodo
            </button>
          )}
          <button className={boton(modo === 'fechas')} onClick={() => setModo('fechas')}>
            Entre fechas
          </button>
          <button className={boton(modo === 'todo')} onClick={() => setModo('todo')}>
            Todo el curso
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {modo === 'mes' && (
            <input type="month" className="border rounded-lg px-2 py-1" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
          )}
          {modo === 'periodo' && (
            <select
              className="border rounded-lg px-2 py-1 bg-white"
              value={periodo?.id}
              onChange={(e) => setPeriodoId(Number(e.target.value))}
            >
              {conFechas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          )}
          {modo === 'fechas' && (
            <>
              <input type="date" className="border rounded-lg px-2 py-1" value={desde} onChange={(e) => setDesde(e.target.value)} />
              <span>a</span>
              <input type="date" className="border rounded-lg px-2 py-1" value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </>
          )}
          <span className="text-slate-500">{titulo}</span>
          {conFechas.length === 0 && (periodos?.length ?? 0) > 0 && (
            <span className="text-xs text-slate-400">
              (Para ver por trimestre, ponle fechas a los periodos en Calificaciones → ⚙️ Configurar)
            </span>
          )}
        </div>
      </div>

      {/* ── 2. Resumen ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Días con lista</div>
          <div className="text-2xl font-bold">{rep.fechas.length}</div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Asistencia del grupo</div>
          <div className={`text-2xl font-bold ${colorPct(rep.pctGrupo)}`}>
            {rep.pctGrupo == null ? '—' : `${Math.round(rep.pctGrupo * 100)} %`}
          </div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Faltas en total</div>
          <div className="text-2xl font-bold">{faltasTotales}</div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Alumnos con alerta</div>
          <div className={`text-2xl font-bold ${rep.conAlerta ? 'text-red-700' : 'text-green-700'}`}>{rep.conAlerta}</div>
        </div>
      </div>

      {/* ── Etapa 33: el calendario escolar ── */}
      {/* Lista quitada: con opción de deshacer */}
      {quitada && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-sm">
          <span className="flex-1">
            Se quitó la lista del {fechaCorta(quitada.fecha)} ({quitada.marcas.length} {quitada.marcas.length === 1 ? 'marca' : 'marcas'}).
          </span>
          <button
            className="inline-flex items-center gap-1 font-semibold text-blue-700"
            onClick={async () => {
              await restaurarLista(quitada.marcas)
              setQuitada(null)
            }}
          >
            <Undo2 size={15} /> Deshacer
          </button>
          <button aria-label="Cerrar mensaje" className="px-1 text-lg leading-none text-slate-500" onClick={() => setQuitada(null)}>
            ×
          </button>
        </div>
      )}

      {calendario.length === 0 ? (
        <p className="text-xs text-slate-500">
          Consejo: captura tu calendario escolar (Agenda → Calendario) y aquí verás qué días de clase te faltó pasar lista.
        </p>
      ) : (
        (faltoLista.length > 0 || enDiaLibre.length > 0) && (
          <div className="space-y-2 rounded-xl bg-white p-3 text-sm shadow">
            {faltoLista.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-2 font-medium text-amber-800">
                  <CalendarX2 size={17} /> Te faltó pasar lista {faltoLista.length} {faltoLista.length === 1 ? 'día' : 'días'} de clase:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {faltoLista.slice(-12).map((f) => (
                    <button
                      key={f}
                      className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
                      title="Pasar lista de ese día"
                      onClick={() => ir({ tipo: 'lista', grupoId, fecha: f })}
                    >
                      {fechaCorta(f, false)}
                    </button>
                  ))}
                  {faltoLista.length > 12 && <span className="text-xs text-slate-500">y {faltoLista.length - 12} antes</span>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {sinHorario
                    ? 'Contamos de lunes a viernes. Liga este grupo a tus clases del Horario para contar solo sus días.'
                    : 'Según los días en que este grupo tiene clase en tu Horario, sin contar los días sin clase.'}{' '}
                  Toca una fecha para pasar esa lista.
                </p>
              </div>
            )}
            {enDiaLibre.length > 0 && (
              <div className="text-xs text-slate-600">
                <p className="mb-1.5">
                  Ojo: pasaste lista en {enDiaLibre.length === 1 ? 'un día marcado' : `${enDiaLibre.length} días marcados`} sin clase.
                  Esas listas sí cuentan en el reporte. Si fue un error, quítala (o corrige el calendario si ese día sí hubo clase):
                </p>
                <ul className="space-y-1">
                  {enDiaLibre.map((x) => (
                    <li key={x.f} className="flex flex-wrap items-center gap-2">
                      <span className="flex-1">
                        <b>{fechaCorta(x.f, false)}</b> · {x.libre!.nombre}
                      </span>
                      <button
                        onClick={() => quitar(x.f)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ring-1 ring-inset ${
                          porQuitar === x.f ? 'bg-red-600 text-white ring-red-600' : 'bg-white text-red-700 ring-red-200 hover:bg-red-50'
                        }`}
                      >
                        <Trash2 size={13} /> {porQuitar === x.f ? '¿Seguro? Quitar' : 'Quitar esta lista'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      )}

      {rep.fechas.length === 0 ? (
        <p className="text-slate-500">
          No hay listas en estas fechas. Pasa lista o elige otro rango.
        </p>
      ) : (
        <>
          {/* ── 3. Gráfica: % de asistencia de cada día ── */}
          <div className="bg-white rounded-xl shadow p-3">
            <div className="text-sm font-medium mb-2">Asistencia por día</div>
            <div className="flex items-end gap-1 h-28 overflow-x-auto pb-5 relative">
              {rep.dias.map((d) => {
                const p = d.marcados ? d.presentes / d.marcados : 0
                return (
                  <div key={d.fecha} className="flex flex-col items-center min-w-6 h-full justify-end" title={`${fechaCorta(d.fecha)}: ${d.presentes} de ${d.marcados} (${d.faltas} faltas)`}>
                    <div
                      className={`w-4 rounded-t ${p < 0.8 ? 'bg-amber-400' : 'bg-green-500'}`}
                      style={{ height: `${Math.max(p * 100, 3)}%` }}
                    />
                    <span className="text-[10px] text-slate-500 absolute bottom-0">{Number(d.fecha.slice(8))}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* ── 4. Opciones y exportar ── */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={soloAlertas} onChange={(e) => setSoloAlertas(e.target.checked)} />
              Solo con alerta
            </label>
            <select className="border rounded-lg px-2 py-1 bg-white" value={orden} onChange={(e) => setOrden(e.target.value as 'lista' | 'faltas')}>
              <option value="lista">Orden de lista</option>
              <option value="faltas">Más faltas primero</option>
            </select>
            <div className="flex-1" />
            <button className="border rounded-lg px-3 py-1 bg-white" onClick={exportarCsv}>
              ⬇️ Excel (CSV)
            </button>
            <button className="bg-blue-600 text-white rounded-lg px-3 py-1 disabled:opacity-50" onClick={exportarPdf} disabled={ocupado}>
              {ocupado ? '⏳ Creando…' : '📄 PDF (lista)'}
            </button>
          </div>

          {/* ── 5. Tabla de alumnos ── */}
          <div className="bg-white rounded-xl shadow overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="text-left p-2">Alumno</th>
                  <th className="p-2" title="Asistencias">✅</th>
                  <th className="p-2" title="Retardos">⏰</th>
                  <th className="p-2" title="Faltas">❌</th>
                  <th className="p-2" title="Justificadas">🕒</th>
                  <th className="p-2">%</th>
                  <th className="text-left p-2">Alertas</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.alumno.id} className="border-t hover:bg-slate-50 cursor-pointer" onClick={() => setDetalle(f)}>
                    <td className="p-2">
                      {f.alumno.nombre}
                      {f.sinMarcar > 0 && (
                        <span className="text-xs text-slate-400"> · {f.sinMarcar} sin marcar</span>
                      )}
                    </td>
                    <td className="p-2 text-center">{f.conteo.presentes}</td>
                    <td className="p-2 text-center">{f.conteo.retardos}</td>
                    <td className="p-2 text-center font-medium">{f.conteo.faltas}</td>
                    <td className="p-2 text-center">{f.conteo.justificadas}</td>
                    <td className={`p-2 text-center font-bold ${colorPct(f.conteo.pct)}`}>
                      {f.conteo.pct == null ? '—' : Math.round(f.conteo.pct * 100)}
                    </td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        {f.alertas.map((a) => (
                          <span
                            key={a.texto}
                            className={`text-xs rounded-full px-2 py-0.5 ${a.nivel === 'alto' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}
                          >
                            {a.texto}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filas.length === 0 && <p className="p-3 text-slate-500">Nadie tiene alertas. 🎉</p>}
          </div>
        </>
      )}

      {/* ── 6. Cuándo avisar ── */}
      <details className="bg-white rounded-xl shadow p-3 text-sm">
        <summary className="cursor-pointer font-medium">⚙️ ¿Cuándo marcar una alerta?</summary>
        <div className="grid sm:grid-cols-3 gap-2 mt-2">
          <label>
            Al llegar a
            <input type="number" min={0} className="border rounded px-2 py-1 w-16 mx-1" value={umbrales.faltas} onChange={(e) => cambiarUmbral('faltas', Number(e.target.value))} />
            faltas
          </label>
          <label>
            Con
            <input type="number" min={0} className="border rounded px-2 py-1 w-16 mx-1" value={umbrales.racha} onChange={(e) => cambiarUmbral('racha', Number(e.target.value))} />
            faltas seguidas
          </label>
          <label>
            Asistencia menor a
            <input type="number" min={0} max={100} className="border rounded px-2 py-1 w-16 mx-1" value={umbrales.pct} onChange={(e) => cambiarUmbral('pct', Number(e.target.value))} />
            %
          </label>
        </div>
        <p className="text-xs text-slate-500 mt-2">
          0 = no avisar. Las faltas justificadas no cuentan. Un retardo vale {retardo === 1 ? 'como asistencia' : `${retardo} de asistencia`}
          {cfg ? ' (se cambia en Calificaciones → ⚙️ Configurar).' : '.'}
        </p>
      </details>

      {detalle && (
        <DetalleAsistencia
          fila={rep.filas.find((f) => f.alumno.id === detalle.alumno.id) ?? detalle}
          fechas={rep.fechas}
          titulo={titulo}
          cerrar={() => setDetalle(null)}
        />
      )}
    </section>
  )
}
