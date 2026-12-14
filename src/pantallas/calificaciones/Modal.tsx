// Ventana flotante sencilla (se cierra tocando fuera o con la ✕)
import type { ReactNode } from 'react'

type Props = { titulo: string; cerrar: () => void; children: ReactNode; ancho?: string }

export default function Modal({ titulo, cerrar, children, ancho = 'max-w-md' }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-2 print:static print:bg-white print:p-0"
      onClick={cerrar}
    >
      <div
        className={`bg-white rounded-2xl shadow-xl w-full ${ancho} max-h-[92vh] overflow-y-auto p-4 print:shadow-none print:max-h-none`}
        onClick={(e) => e.stopPropagation()} // tocar dentro NO cierra
        role="dialog"
        aria-label={titulo}
      >
        <div className="flex items-center mb-3">
          <h3 className="font-semibold text-lg flex-1">{titulo}</h3>
          <button className="text-2xl leading-none px-2 print:hidden" onClick={cerrar} aria-label="Cerrar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
