// ─────────────────────────────────────────────────────────────
// Calendario.tsx — Pestaña "Calendario" de la Agenda (etapa 33).
// Aquí capturas los días SIN clase: vacaciones, festivos, Consejo
// Técnico, días sin alumnos y suspensiones. Con un botón precargas el
// calendario oficial de la SEP y luego lo ajustas a tu escuela.
// El resto de la app lo respeta: Hoy, Pasar lista, reportes de
// asistencia, planeaciones y notificaciones.
// Etapa 34: botones para compartirlo con tus compañeros o recibir el
// de tu escuela (usa 📦 Compartir, igual que rúbricas y planeaciones).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Inbox, Pencil, Share2, Trash2 } from 'lucide-react'
import type { Pantalla } from '../../App'
import { hoy, type EventoCalendario, type TipoCalendario } from '../../db'
import { sumarDias } from '../../inicio/resumen'
import {
  NOMBRE_TIPO,
  diaDeSemana,
  diaLibre,
  duracion,
  faltantes,
  rangoTexto,
  resumenCiclo,
  validarEvento,
} from '../../calendario/calculo'
import { borrarEvento, cargarOficial, guardarEvento, useCalendario } from '../../calendario/datos'
import { CALENDARIOS_OFICIALES } from '../../calendario/sep'
import { FONDO, PUNTO } from '../../calendario/colores'
import { Boton, Mensaje, Tarjeta } from '../../ui/controles'
import Modal from '../calificaciones/Modal'

type Borrador = Omit<EventoCalendario, 'id'> & { id?: number }

const TIPOS: TipoCalendario[] = ['vacaciones', 'festivo', 'cte', 'descarga', 'suspension', 'otro', 'ciclo']
const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

// Las fechas que se ven en la cuadrícula de un mes "2026-12":
// empieza en el lunes de la primera semana y llena semanas completas.
function cuadricula(mes: string): string[] {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`
  const inicio = sumarDias(`${mes}-01`, -((diaDeSemana(`${mes}-01`) + 6) % 7)) // el lunes de esa semana
  const fin = sumarDias(ultimo, (7 - diaDeSemana(ultimo)) % 7) // el domingo de la última semana
  const fechas: string[] = []
  for (let f = inicio; f <= fin; f = sumarDias(f, 1)) fechas.push(f)
  return fechas
}

function cambiarMes(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const nombreMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  const t = new Date(a, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
  return t[0].toUpperCase() + t.slice(1)
}

export default function Calendario({ ir }: { ir: (p: Pantalla) => void }) {
  const eventos = useCalendario()
  const fechaHoy = hoy()
  const [mes, setMes] = useState(fechaHoy.slice(0, 7))
  const [editando, setEditando] = useState<Borrador | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [verPasados, setVerPasados] = useState(false)

  if (!eventos) return <p className="p-4">Cargando…</p>

  // Etapa 34: ir a 📦 Compartir y regresar aquí al terminar
  const aqui: Pantalla = { tipo: 'agenda', pestana: 'calendario' }
  const compartir = () => ir({ tipo: 'compartir', volver: aqui, inicial: 'calendario' })
  const recibir = () => ir({ tipo: 'compartir', volver: aqui, inicial: 'recibir' })

  const oficial = CALENDARIOS_OFICIALES[0]
  const porCargar = faltantes(oficial.eventos, eventos).length
  const resumen = resumenCiclo(eventos, fechaHoy)
  const libres = eventos.filter((e) => e.tipo !== 'ciclo')
  const ciclos = eventos.filter((e) => e.tipo === 'ciclo')
  const proximos = libres.filter((e) => e.fin >= fechaHoy)
  const pasados = libres.filter((e) => e.fin < fechaHoy).reverse()

  async function precargar() {
    const n = await cargarOficial(oficial)
    setAviso(n ? `Listo: agregamos ${n} fechas del calendario ${oficial.nombre}.` : 'Ya tenías todas esas fechas.')
  }

  // Tocar un día de la cuadrícula: si ya es día sin clase, editarlo; si no, crear uno
  function tocarDia(fecha: string) {
    const libre = diaLibre(fecha, eventos!)
    if (libre?.evento) setEditando({ ...libre.evento })
    else setEditando({ tipo: 'festivo', nombre: '', inicio: fecha, fin: fecha })
  }

  // Un renglón de la lista de eventos
  const fila = (e: EventoCalendario) => (
    <li key={e.id} className="flex items-center gap-3 py-2">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[e.tipo]}`} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{e.nombre}</div>
        <div className="text-xs text-slate-500">
          {rangoTexto(e.inicio, e.fin, true)} · {NOMBRE_TIPO[e.tipo]}
          {e.tipo !== 'ciclo' && duracion(e) > 1 && ` · ${duracion(e)} días`}
          {e.inicio <= fechaHoy && e.fin >= fechaHoy && <b className="text-tinta"> · ahora</b>}
        </div>
      </div>
      <button aria-label={`Editar ${e.nombre}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setEditando({ ...e })}>
        <Pencil size={16} />
      </button>
    </li>
  )

  return (
    <div className="space-y-4">
      {aviso && (
        <Mensaje tono="ok">
          <span className="flex gap-2">
            <span className="flex-1">{aviso}</span>
            <button aria-label="Cerrar mensaje" onClick={() => setAviso(null)}>×</button>
          </span>
        </Mensaje>
      )}

      {/* ── Sin nada todavía: ofrecer el calendario oficial ── */}
      {eventos.length === 0 ? (
        <Tarjeta titulo="Tu calendario escolar" icono={<CalendarPlus size={20} />}>
          <p className="mb-3 text-slate-600">
            Marca los días en que no hay clases (vacaciones, festivos, Consejo Técnico…). Así el panel Hoy, Pasar lista,
            los reportes, las planeaciones y las notificaciones sabrán cuándo descansas.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton onClick={precargar}>
              <Download size={17} /> Cargar calendario {oficial.nombre}
            </Boton>
            <Boton variante="secundario" onClick={() => setEditando({ tipo: 'festivo', nombre: '', inicio: fechaHoy, fin: fechaHoy })}>
              Capturar a mano
            </Boton>
            <Boton variante="tenue" onClick={recibir}>
              <Inbox size={17} /> Recibir el de mi escuela
            </Boton>
          </div>
          <p className="mt-2 text-xs text-slate-500">Fuente: {oficial.fuente}. Después puedes cambiar o agregar días de tu escuela o tu estado.</p>
        </Tarjeta>
      ) : (
        <>
          {/* ── Resumen del ciclo ── */}
          {resumen ? (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-white p-3 shadow">
                <div className="text-xs text-slate-500">Días de clase</div>
                <div className="text-2xl font-bold">{resumen.total}</div>
              </div>
              <div className="rounded-xl bg-white p-3 shadow">
                <div className="text-xs text-slate-500">Llevas</div>
                <div className="text-2xl font-bold text-tinta">{resumen.dados}</div>
              </div>
              <div className="rounded-xl bg-white p-3 shadow">
                <div className="text-xs text-slate-500">Faltan</div>
                <div className="text-2xl font-bold">{resumen.restantes}</div>
              </div>
              <p className="col-span-3 text-xs text-slate-500">
                {resumen.ciclo.nombre}: {rangoTexto(resumen.ciclo.inicio, resumen.ciclo.fin, true)} (lunes a viernes, sin contar los días sin clase).
              </p>
            </div>
          ) : (
            <Mensaje>
              Agrega el <b>inicio y fin de clases</b> (tipo “Ciclo escolar”) para contar los días de clase del ciclo.
            </Mensaje>
          )}

          {/* ── Cuadrícula del mes ── */}
          <section className="rounded-xl bg-white p-3 shadow md:p-4">
            <div className="mb-3 flex items-center gap-2">
              <button aria-label="Mes anterior" className="rounded-lg p-1.5 ring-1 ring-slate-300 hover:bg-slate-50" onClick={() => setMes(cambiarMes(mes, -1))}>
                <ChevronLeft size={18} />
              </button>
              <h3 className="min-w-40 text-center font-titulo text-lg font-semibold">{nombreMes(mes)}</h3>
              <button aria-label="Mes siguiente" className="rounded-lg p-1.5 ring-1 ring-slate-300 hover:bg-slate-50" onClick={() => setMes(cambiarMes(mes, 1))}>
                <ChevronRight size={18} />
              </button>
              {mes !== fechaHoy.slice(0, 7) && (
                <button className="text-sm font-semibold text-blue-700" onClick={() => setMes(fechaHoy.slice(0, 7))}>
                  Hoy
                </button>
              )}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-sm">
              {DIAS_CORTOS.map((d, i) => (
                <div key={i} className="pb-1 text-xs font-semibold text-slate-500">
                  {d}
                </div>
              ))}
              {cuadricula(mes).map((f) => {
                const libre = diaLibre(f, eventos)
                const otroMes = f.slice(0, 7) !== mes
                const finDeSemana = diaDeSemana(f) === 0 || diaDeSemana(f) === 6
                return (
                  <button
                    key={f}
                    onClick={() => tocarDia(f)}
                    title={libre ? libre.nombre : 'Día de clase'}
                    aria-label={`${Number(f.slice(8))}${libre ? `: ${libre.nombre}` : ''}`}
                    className={`relative aspect-square rounded-lg text-sm sm:aspect-auto sm:h-12 ${
                      libre ? FONDO[libre.tipo] : finDeSemana ? 'text-slate-400' : 'hover:bg-slate-50'
                    } ${otroMes ? 'opacity-35' : ''} ${f === fechaHoy ? 'ring-2 ring-tinta font-bold' : ''}`}
                  >
                    {Number(f.slice(8))}
                  </button>
                )
              })}
            </div>
            {/* Leyenda */}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              {(['vacaciones', 'festivo', 'cte', 'descarga', 'suspension', 'otro'] as const).map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${PUNTO[t]}`} /> {NOMBRE_TIPO[t]}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Toca un día para marcarlo sin clase (o para cambiarlo).</p>
          </section>

          {/* ── Lista ── */}
          <Tarjeta titulo="Días sin clase">
            <div className="mb-2 flex flex-wrap gap-2">
              <Boton variante="secundario" onClick={() => setEditando({ tipo: 'festivo', nombre: '', inicio: fechaHoy, fin: fechaHoy })}>
                <CalendarPlus size={17} /> Agregar
              </Boton>
              <Boton variante="secundario" onClick={compartir}>
                <Share2 size={17} /> Compartir con compañeros
              </Boton>
              <Boton variante="tenue" onClick={recibir}>
                <Inbox size={17} /> Recibir
              </Boton>
              {porCargar > 0 && (
                <Boton variante="tenue" onClick={precargar}>
                  <Download size={17} /> Cargar {oficial.nombre} ({porCargar} fechas)
                </Boton>
              )}
            </div>
            {proximos.length === 0 ? (
              <p className="text-sm text-slate-500">No hay días sin clase por venir.</p>
            ) : (
              <ul className="divide-y divide-slate-100">{proximos.map(fila)}</ul>
            )}
            {pasados.length > 0 && (
              <div className="mt-2">
                <button className="text-sm font-semibold text-blue-700" onClick={() => setVerPasados(!verPasados)}>
                  {verPasados ? 'Ocultar' : 'Ver'} los que ya pasaron ({pasados.length})
                </button>
                {verPasados && <ul className="divide-y divide-slate-100 opacity-70">{pasados.map(fila)}</ul>}
              </div>
            )}
            {ciclos.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3">
                <p className="mb-1 text-xs font-semibold uppercase text-slate-600">Ciclo escolar</p>
                <ul className="divide-y divide-slate-100">{ciclos.map(fila)}</ul>
              </div>
            )}
          </Tarjeta>
        </>
      )}

      {editando && <EditorEvento inicial={editando} cerrar={() => setEditando(null)} />}
    </div>
  )
}

// ── Ventana para crear o cambiar un evento ──────────────────
function EditorEvento({ inicial, cerrar }: { inicial: Borrador; cerrar: () => void }) {
  const [e, setE] = useState<Borrador>(inicial)
  const [error, setError] = useState<string | null>(null)
  const [seguro, setSeguro] = useState(false) // segundo toque para borrar

  const cambiar = (c: Partial<Borrador>) => setE((x) => ({ ...x, ...c }))

  async function guardar() {
    const err = validarEvento(e)
    if (err) return setError(err)
    await guardarEvento(e)
    cerrar()
  }

  async function borrar() {
    if (!seguro) return setSeguro(true)
    await borrarEvento(e.id!)
    cerrar()
  }

  return (
    <Modal titulo={e.id ? 'Cambiar día sin clase' : 'Nuevo día sin clase'} cerrar={cerrar}>
      <div className="space-y-3">
        <label className="block text-sm font-semibold text-slate-700">
          Tipo
          <select
            className="mt-1 block w-full rounded-lg border bg-white px-3 py-2.5 font-normal"
            value={e.tipo}
            onChange={(ev) => {
              const tipo = ev.target.value as TipoCalendario
              // Si no has escrito nombre, te sugerimos uno
              cambiar({ tipo, nombre: e.nombre || (tipo === 'cte' ? 'Consejo Técnico Escolar' : tipo === 'ciclo' ? 'Ciclo escolar' : '') })
            }}
          >
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {t === 'ciclo' ? 'Ciclo escolar (inicio y fin de clases)' : NOMBRE_TIPO[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Nombre
          <input
            className="mt-1 block w-full rounded-lg border px-3 py-2.5 font-normal"
            value={e.nombre}
            placeholder={e.tipo === 'vacaciones' ? 'Vacaciones de invierno' : e.tipo === 'otro' ? 'Fiesta de la escuela' : 'Día de…'}
            onChange={(ev) => cambiar({ nombre: ev.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold text-slate-700">
            {e.tipo === 'ciclo' ? 'Primer día de clases' : 'Desde'}
            <input
              type="date"
              className="mt-1 block w-full rounded-lg border px-2 py-2 font-normal"
              value={e.inicio}
              // si el final quedaba antes, lo movemos junto con el inicio
              onChange={(ev) => ev.target.value && cambiar({ inicio: ev.target.value, fin: e.fin < ev.target.value ? ev.target.value : e.fin })}
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            {e.tipo === 'ciclo' ? 'Último día de clases' : 'Hasta (incluido)'}
            <input
              type="date"
              className="mt-1 block w-full rounded-lg border px-2 py-2 font-normal"
              value={e.fin}
              onChange={(ev) => ev.target.value && cambiar({ fin: ev.target.value })}
            />
          </label>
        </div>
        {e.tipo !== 'ciclo' && duracion(e) > 1 && e.fin >= e.inicio && <p className="text-xs text-slate-500">{duracion(e)} días seguidos.</p>}
        {error && <Mensaje tono="error">{error}</Mensaje>}
        <div className="flex flex-wrap gap-2">
          <Boton className="flex-1" onClick={guardar}>
            Guardar
          </Boton>
          {e.id != null && (
            <Boton variante="peligro" onClick={borrar}>
              <Trash2 size={16} /> {seguro ? '¿Seguro?' : 'Borrar'}
            </Boton>
          )}
          <Boton variante="secundario" onClick={cerrar}>
            Cancelar
          </Boton>
        </div>
      </div>
    </Modal>
  )
}
