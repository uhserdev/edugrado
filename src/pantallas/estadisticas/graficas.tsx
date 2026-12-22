// ─────────────────────────────────────────────────────────────
// graficas.tsx — Gráficas hechas a mano, sin librerías (etapa 36).
// Una librería de gráficas pesa 100–400 KB; estas son unas cuantas
// líneas de SVG y HTML. Reglas que seguimos para que se lean bien:
//   • Un solo color (tinta) para las cantidades. El rojo se reserva
//     para "debajo del mínimo" y siempre va con texto, no solo color.
//   • Barras delgadas que salen de una misma línea base, con la punta
//     redondeada y una separación entre ellas.
//   • Cuadrícula tenue; el número exacto aparece al pasar el dedo o el
//     ratón (title) y en "Ver como tabla" (para lectores de pantalla).
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState, type ReactNode } from 'react'

// El ancho real (en pixeles) de una caja. Así el SVG dibuja con medidas de
// verdad y las letras miden 12 px en el teléfono y en la computadora
// (si no, el SVG se "encoge" o "estira" con todo y letras).
function useAncho() {
  const ref = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(600)
  useEffect(() => {
    const caja = ref.current
    if (!caja) return
    const medir = () => setAncho(Math.max(240, Math.round(caja.clientWidth)))
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(caja)
    return () => obs.disconnect()
  }, [])
  return { ref, ancho }
}

export const TINTA = '#2f4494'
export const ROJO = '#c0392b'
const REJILLA = '#e2e5ea'
const TEXTO_SUAVE = '#64748b'

// Una barra de una gráfica de columnas
export interface Columna {
  etiqueta: string // abajo de la barra
  valor: number | null // null = sin datos (no se dibuja barra)
  texto?: string // lo que se escribe arriba de la barra (opcional)
  detalle: string // el "tooltip": se ve al pasar el ratón o mantener el dedo
  alerta?: boolean // pintar de rojo (ej. debajo del mínimo)
}

// Columnas verticales. "max" = el tope del eje (10, 100, 1 = 100 %…).
// "linea": una raya punteada de referencia (ej. el mínimo aprobatorio).
export function Columnas({
  datos,
  max,
  linea,
  marcas,
  etiqueta,
  alto = 190,
}: {
  datos: Columna[]
  max: number
  linea?: { valor: number; texto: string }
  marcas: { valor: number; texto: string }[] // renglones de la cuadrícula
  etiqueta: string // para lectores de pantalla
  alto?: number
}) {
  const { ref, ancho: W } = useAncho()
  const IZQ = 34 // espacio para los números del eje
  const ABAJO = 24 // espacio para las etiquetas
  const ARRIBA = 18
  const zona = alto - ABAJO - ARRIBA
  const y = (v: number) => ARRIBA + zona - (Math.min(Math.max(v, 0), max) / max) * zona
  const hueco = (W - IZQ) / Math.max(datos.length, 1)
  const ancho = Math.min(hueco * 0.62, 40) // barras delgadas (nunca llenan el hueco)
  const muchas = hueco < 34 // barras muy juntas: etiquetas salteadas y sin números arriba
  const base = ARRIBA + zona

  return (
    <div ref={ref}>
    <svg viewBox={`0 0 ${W} ${alto}`} width={W} height={alto} className="block max-w-full" role="img" aria-label={etiqueta}>
      {marcas.map((m) => (
        <g key={m.valor}>
          <line x1={IZQ} x2={W} y1={y(m.valor)} y2={y(m.valor)} stroke={REJILLA} strokeWidth={1} />
          <text x={IZQ - 6} y={y(m.valor) + 4} fontSize="12" textAnchor="end" fill={TEXTO_SUAVE}>
            {m.texto}
          </text>
        </g>
      ))}
      {datos.map((d, i) => {
        const cx = IZQ + hueco * i + hueco / 2
        const alturaBarra = d.valor == null ? 0 : base - y(d.valor)
        const r = Math.min(4, alturaBarra / 2) // punta redondeada, base recta
        const x0 = cx - ancho / 2
        const top = base - alturaBarra
        const camino =
          alturaBarra > 0
            ? `M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + ancho - r} Q${x0 + ancho},${top} ${x0 + ancho},${top + r} V${base} Z`
            : ''
        return (
          <g key={i}>
            <title>{d.detalle}</title>
            {/* zona sensible más grande que la barra: fácil de tocar */}
            <rect x={cx - hueco / 2} y={ARRIBA} width={hueco} height={zona + ABAJO} fill="transparent" />
            {camino && <path d={camino} fill={d.alerta ? ROJO : TINTA} />}
            {d.texto && !muchas && d.valor != null && (
              <text x={cx} y={top - 5} fontSize="12" textAnchor="middle" fontWeight="600" fill="#1e293b">
                {d.texto}
              </text>
            )}
            {(!muchas || i % Math.ceil(60 / hueco) === 0) && (
              <text x={cx} y={alto - 7} fontSize="12" textAnchor="middle" fill={TEXTO_SUAVE}>
                {d.etiqueta.length > 12 ? d.etiqueta.slice(0, 11) + '…' : d.etiqueta}
              </text>
            )}
          </g>
        )
      })}
      <line x1={IZQ} x2={W} y1={base} y2={base} stroke="#94a3b8" strokeWidth={1} />
      {linea && (
        <g>
          <line x1={IZQ} x2={W} y1={y(linea.valor)} y2={y(linea.valor)} stroke={ROJO} strokeWidth={1.5} strokeDasharray="5 4" />
          {/* borde blanco alrededor de las letras: se leen aunque pasen sobre una barra */}
          <text x={W - 2} y={y(linea.valor) - 5} fontSize="12" textAnchor="end" fill={ROJO} fontWeight="600" stroke="#fff" strokeWidth={4} paintOrder="stroke">
            {linea.texto}
          </text>
        </g>
      )}
    </svg>
    </div>
  )
}

// Barras horizontales (HTML): una por renglón, con su nombre y valor escritos
export interface Fila {
  etiqueta: string
  pct: number | null // 0 a 1
  texto: string // "72 %"
  alerta?: boolean
  detalle?: string
}

export function BarrasH({ filas }: { filas: Fila[] }) {
  return (
    <ul className="space-y-2.5">
      {filas.map((f) => (
        <li key={f.etiqueta} title={f.detalle}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span className="truncate">{f.etiqueta}</span>
            <span className={`shrink-0 font-semibold ${f.alerta ? 'text-red-700' : 'text-slate-700'}`}>{f.texto}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            {f.pct != null && f.pct > 0 && (
              <div className="h-2.5 rounded-full" style={{ width: `${Math.min(1, f.pct) * 100}%`, background: f.alerta ? ROJO : TINTA }} />
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

// Barra partida en pedazos (ej. entregaron / no entregaron / sin capturar)
export interface Pedazo {
  nombre: string
  valor: number
  color: string
}

export function BarraPartida({ etiqueta, pedazos, derecha }: { etiqueta: string; pedazos: Pedazo[]; derecha: ReactNode }) {
  const total = pedazos.reduce((a, p) => a + p.valor, 0)
  const detalle = `${etiqueta}: ${pedazos.map((p) => `${p.nombre} ${p.valor}`).join(', ')}`
  return (
    <li title={detalle}>
      <div className="mb-1 flex justify-between gap-2 text-sm">
        <span className="truncate">{etiqueta}</span>
        <span className="shrink-0 font-semibold text-slate-700">{derecha}</span>
      </div>
      {/* gap-[2px]: la separación blanca entre pedazos (en vez de un borde) */}
      <div className="flex h-2.5 gap-[2px]" aria-hidden>
        {total > 0 &&
          pedazos
            .filter((p) => p.valor > 0)
            .map((p) => <div key={p.nombre} className="h-2.5 rounded-full" style={{ flexGrow: p.valor, background: p.color }} />)}
      </div>
    </li>
  )
}

// Leyenda: puntito de color + nombre (el color nunca va solo)
export function Leyenda({ items }: { items: { nombre: string; color: string; linea?: boolean }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((i) => (
        <span key={i.nombre} className="inline-flex items-center gap-1.5">
          {i.linea ? (
            <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
          )}
          {i.nombre}
        </span>
      ))}
    </div>
  )
}

// "Ver como tabla": los mismos datos en una tabla (accesible y exacta)
export function ComoTabla({ columnas, filas }: { columnas: string[]; filas: (string | number)[][] }) {
  return (
    <details className="mt-3 text-sm print:hidden">
      <summary className="cursor-pointer font-semibold text-blue-700">Ver como tabla</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b text-left text-xs text-slate-500">
              {columnas.map((c) => (
                <th key={c} className="py-1 pr-3 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i} className="border-b border-slate-100">
                {f.map((c, j) => (
                  <td key={j} className="py-1 pr-3">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

// Un "número grande" con su explicación abajo
export function Dato({ titulo, valor, nota, tono }: { titulo: string; valor: string; nota?: string; tono?: 'alerta' }) {
  return (
    <div className="rounded-xl bg-white p-3 shadow">
      <div className="text-xs text-slate-500">{titulo}</div>
      <div className={`text-2xl font-bold ${tono === 'alerta' ? 'text-red-700' : 'text-slate-900'}`}>{valor}</div>
      {nota && <div className="text-xs text-slate-500">{nota}</div>}
    </div>
  )
}
