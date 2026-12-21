// ─────────────────────────────────────────────────────────────
// ui/navegacion.tsx — Piezas para moverse dentro de una pantalla
// (etapa 32): el enlace "← Grupos", el título de la pantalla y
// las pestañas. Antes cada pantalla dibujaba las suyas.
// ─────────────────────────────────────────────────────────────
import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'

// "← Grupos" / "← Volver"
export function Regresar({ texto = 'Volver', onClick }: { texto?: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="-ml-1 mb-2 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 print:hidden"
    >
      <ArrowLeft size={16} /> {texto}
    </button>
  )
}

// Título grande de la pantalla, con un renglón chico abajo (ej. el grupo)
// y botones a la derecha
export function TituloPantalla({ children, detalle, acciones }: { children: ReactNode; detalle?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-bold text-slate-900">{children}</h2>
        {detalle && <p className="text-slate-500">{detalle}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2 print:hidden">{acciones}</div>}
    </div>
  )
}

// Pestañas con ícono. La activa lleva la raya amarilla de lápiz abajo.
export function Pestanas<T extends string>({
  opciones,
  activa,
  elegir,
}: {
  opciones: { id: T; texto: string; icono?: ReactNode }[]
  activa: T
  elegir: (id: T) => void
}) {
  return (
    <nav className="-mx-4 mb-5 overflow-x-auto border-b border-slate-200 px-4 md:mx-0 md:px-0 print:hidden" aria-label="Pestañas">
      <div className="flex gap-1">
        {opciones.map((p) => {
          const si = p.id === activa
          return (
            <button
              key={p.id}
              onClick={() => elegir(p.id)}
              aria-current={si ? 'page' : undefined}
              className={`relative flex items-center gap-1.5 whitespace-nowrap px-3 pb-2.5 pt-2 text-sm font-semibold transition-colors ${
                si ? 'text-tinta' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {p.icono}
              {p.texto}
              {si && <span className="absolute inset-x-2 -bottom-px h-[3px] rounded-t-full bg-lapiz" />}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
