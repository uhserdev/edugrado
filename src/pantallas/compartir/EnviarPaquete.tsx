// ─────────────────────────────────────────────────────────────
// EnviarPaquete.tsx — Elige qué compartir y cómo (etapa 25).
// Etapa 34: también el calendario escolar (todo junto, con una casilla).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy } from '../../db'
import { sumarDias } from '../../inicio/resumen'
import { lunesDe, nombreSemana, tituloDe } from '../../planeaciones/calculo'
import { NOMBRE_TIPO } from '../../calendario/calculo'
import {
  aCodigo,
  crearPaquete,
  eventoACompartir,
  planACompartir,
  plantillaACompartir,
  resumenPaquete,
  rubricaACompartir,
  totalDe,
} from '../../compartir/paquete'
import { entregarPaquete } from '../../compartir/datos'

const LLAVE_AUTOR = 'edugrado-autor' // tu nombre se recuerda en este aparato

// Agrega o quita un id de un conjunto (para las casillas)
function alternar(s: Set<number>, id: number): Set<number> {
  const n = new Set(s)
  if (n.has(id)) n.delete(id)
  else n.add(id)
  return n
}

// "inicial": si llegas desde Agenda → Calendario, la casilla del calendario ya viene marcada
export default function EnviarPaquete({ inicial }: { inicial?: 'calendario' }) {
  const [lunes, setLunes] = useState(() => lunesDe(hoy()))
  const rubricas = useLiveQuery(() => db.rubricas.orderBy('nombre').toArray())
  const plantillas = useLiveQuery(() => db.plantillasAviso.toArray())
  const planes = useLiveQuery(
    async () =>
      (await db.planeaciones.where('fecha').between(lunes, sumarDias(lunes, 5), true, true).toArray()).sort(
        (a, b) => a.fecha.localeCompare(b.fecha) || (a.horaInicio ?? '99').localeCompare(b.horaInicio ?? '99'),
      ),
    [lunes],
  )
  const grupos = useLiveQuery(() => db.grupos.toArray())
  const calendario = useLiveQuery(() => db.calendario.orderBy('inicio').toArray())
  const [conCalendario, setConCalendario] = useState(inicial === 'calendario')

  const [selR, setSelR] = useState(new Set<number>())
  const [selT, setSelT] = useState(new Set<number>())
  const [selP, setSelP] = useState(new Set<number>())
  const [autor, setAutor] = useState(() => localStorage.getItem(LLAVE_AUTOR) ?? '')
  const [codigo, setCodigo] = useState({ texto: '', de: '' }) // "de": para qué paquete era
  const [aviso, setAviso] = useState('')

  if (!rubricas || !plantillas || !planes || !grupos || !calendario) return <p>⏳ Cargando…</p>

  // Arma el paquete con lo que está marcado
  function paquete() {
    return crearPaquete(
      {
        rubricas: rubricas!.filter((r) => selR.has(r.id)).map(rubricaACompartir),
        plantillas: plantillas!.filter((p) => selT.has(p.id)).map(plantillaACompartir),
        planeaciones: planes!.filter((p) => selP.has(p.id)).map((p) => planACompartir(p, lunes)),
        calendario: conCalendario ? calendario!.map(eventoACompartir) : [],
      },
      autor,
      hoy(),
    )
  }

  const p = paquete()
  const total = totalDe(p)
  // Si cambias lo marcado, el código viejo ya no sirve: lo escondemos
  const codigoVigente = codigo.de === JSON.stringify(p) ? codigo.texto : ''

  async function archivo() {
    localStorage.setItem(LLAVE_AUTOR, autor.trim())
    await entregarPaquete(p)
    setAviso('Listo. Manda ese archivo por WhatsApp, correo o USB. Quien lo reciba lo abre en 📦 Compartir → 📥 Recibir.')
  }

  async function copiarCodigo() {
    localStorage.setItem(LLAVE_AUTOR, autor.trim())
    const c = await aCodigo(p)
    setCodigo({ texto: c, de: JSON.stringify(p) })
    const mensaje = `Te comparto ${resumenPaquete(p)} de EduGrado. Ábrelo en 📦 Compartir → 📥 Recibir y pega este código:\n\n${c}`
    try {
      await navigator.clipboard.writeText(mensaje)
      setAviso('📋 Código copiado. Pégalo en un chat o correo.')
    } catch {
      setAviso('No pude copiar solo. Selecciona el código de abajo y cópialo a mano.')
    }
  }

  // Cambiar de semana borra lo elegido de la semana anterior
  function moverSemana(dias: number) {
    setLunes(sumarDias(lunes, dias))
    setSelP(new Set())
  }

  const casilla = (llave: string, marcada: boolean, cambiar: () => void, texto: string, detalle?: string) => (
    <label key={llave} className="flex items-start gap-2 py-1 cursor-pointer">
      <input type="checkbox" className="mt-1" checked={marcada} onChange={cambiar} />
      <span>
        {texto}
        {detalle && <span className="block text-xs text-slate-500">{detalle}</span>}
      </span>
    </label>
  )
  const todosBtn = (ids: number[], sel: Set<number>, set: (s: Set<number>) => void) =>
    ids.length > 1 && (
      <button className="text-xs text-blue-700 ml-2" onClick={() => set(sel.size === ids.length ? new Set() : new Set(ids))}>
        {sel.size === ids.length ? 'Quitar todas' : 'Marcar todas'}
      </button>
    )
  const caja = 'bg-white rounded-xl shadow p-4 mb-3'
  const nombreGrupo = (id?: number) => grupos.find((g) => g.id === id)?.nombre

  return (
    <div>
      <div className={caja}>
        <h3 className="font-semibold">
          📐 Rúbricas {todosBtn(rubricas.map((r) => r.id), selR, setSelR)}
        </h3>
        {rubricas.length === 0 && <p className="text-sm text-slate-500">Aún no tienes rúbricas.</p>}
        {rubricas.map((r) =>
          casilla(`r${r.id}`, selR.has(r.id), () => setSelR(alternar(selR, r.id)), r.nombre, `${r.criterios.length} criterio(s)`),
        )}
      </div>

      <div className={caja}>
        <h3 className="font-semibold">
          ⭐ Mis plantillas de avisos {todosBtn(plantillas.map((t) => t.id), selT, setSelT)}
        </h3>
        {plantillas.length === 0 && (
          <p className="text-sm text-slate-500">
            Aún no tienes plantillas propias. Se crean en Avisos para padres → “💾 Guardar como mi plantilla”.
          </p>
        )}
        {plantillas.map((t) => casilla(`t${t.id}`, selT.has(t.id), () => setSelT(alternar(selT, t.id)), t.nombre, t.texto.slice(0, 80)))}
      </div>

      <div className={caja}>
        <h3 className="font-semibold mb-1">
          📝 Planeaciones {todosBtn(planes.map((x) => x.id), selP, setSelP)}
        </h3>
        <div className="flex items-center gap-2 mb-1">
          <button className="border rounded-lg px-2" aria-label="Semana anterior" onClick={() => moverSemana(-7)}>
            ◀
          </button>
          <span className="text-sm font-medium">{nombreSemana(lunes)}</span>
          <button className="border rounded-lg px-2" aria-label="Semana siguiente" onClick={() => moverSemana(7)}>
            ▶
          </button>
        </div>
        {planes.length === 0 && <p className="text-sm text-slate-500">No hay planeaciones en esta semana.</p>}
        {planes.map((x) =>
          casilla(
            `p${x.id}`,
            selP.has(x.id),
            () => setSelP(alternar(selP, x.id)),
            tituloDe(x),
            [new Date(x.fecha + 'T12:00').toLocaleDateString('es', { weekday: 'long' }), x.materia, nombreGrupo(x.grupoId)]
              .filter(Boolean)
              .join(' · '),
          ),
        )}
        <p className="text-xs text-slate-500 mt-1">
          No se comparten la fecha exacta, el grupo ni tus observaciones; sí el día de la semana.
        </p>
      </div>

      {/* Etapa 34: el calendario escolar completo (vacaciones, festivos, CTE…) */}
      <div className={caja}>
        <h3 className="font-semibold">🗓️ Calendario escolar</h3>
        {calendario.length === 0 ? (
          <p className="text-sm text-slate-500">Aún no capturas tu calendario. Se hace en Agenda → Calendario.</p>
        ) : (
          <>
            {casilla(
              'cal',
              conCalendario,
              () => setConCalendario(!conCalendario),
              `Mi calendario (${calendario.length} ${calendario.length === 1 ? 'fecha' : 'fechas'})`,
              [...new Set(calendario.map((e) => NOMBRE_TIPO[e.tipo]))].join(', '),
            )}
            <p className="text-xs text-slate-500 mt-1">
              Ideal para que una sola persona capture los días de la escuela (CTE, festivos locales, suspensiones) y
              los demás lo reciban. Tus compañeros eligen si lo suman al suyo o lo reemplazan.
            </p>
          </>
        )}
      </div>

      <div className={caja}>
        <label className="block text-sm mb-3">
          Tu nombre (opcional, para que sepan de quién viene)
          <input
            className="block w-full border rounded-lg px-2 py-1 mt-1"
            value={autor}
            maxLength={60}
            placeholder="Mtra. Ana López"
            onChange={(e) => setAutor(e.target.value)}
          />
        </label>
        <p className="text-sm mb-2">
          Vas a compartir: <b>{resumenPaquete(p)}</b>
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="bg-blue-600 text-white rounded-lg px-4 py-2 disabled:opacity-50" disabled={total === 0} onClick={archivo}>
            📤 Archivo
          </button>
          <button className="border rounded-lg px-4 py-2 bg-white disabled:opacity-50" disabled={total === 0} onClick={copiarCodigo}>
            📋 Copiar código
          </button>
        </div>
        {aviso && (
          <p className="bg-green-50 text-green-800 rounded-lg p-2 mt-3 text-sm" role="status">
            {aviso}
          </p>
        )}
        {codigoVigente && (
          <textarea
            readOnly
            aria-label="Código para compartir"
            className="w-full border rounded-lg p-2 mt-2 text-xs font-mono h-24"
            value={codigoVigente}
            onFocus={(e) => e.target.select()}
          />
        )}
        {codigoVigente.length > 20_000 && (
          <p className="text-xs text-amber-700 mt-1">El código es muy largo; para tanto contenido es mejor el archivo.</p>
        )}
      </div>
    </div>
  )
}
