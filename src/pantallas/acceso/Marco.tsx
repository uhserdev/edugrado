// ─────────────────────────────────────────────────────────────
// Marco.tsx — El "marco" de las pantallas de acceso (etapa 31).
// En computadora: a la izquierda la portada de tinta con cuadrícula
// de cuaderno; a la derecha el formulario. En teléfono: la portada
// es una franja arriba y el formulario ocupa el resto.
// ─────────────────────────────────────────────────────────────
import type { ReactNode } from 'react'
import { Marca } from '../../ui/Marca'

export default function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-papel md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="cuadricula relative flex flex-col justify-between overflow-hidden bg-tinta-oscura px-6 pb-7 pt-[max(1.5rem,env(safe-area-inset-top))] text-white md:min-h-dvh md:px-12 md:py-12">
        {/* el margen rojo de las hojas de cuaderno */}
        <span className="absolute inset-y-0 left-4 w-px bg-red-400/40 md:left-8" aria-hidden="true" />
        <Marca claro />
        <div className="mt-8 hidden max-w-md md:block">
          <p className="font-titulo text-[2.6rem] font-semibold leading-[1.08] tracking-tight">
            Lista, calificaciones y agenda en un solo cuaderno.
          </p>
          <p className="mt-5 text-lg leading-relaxed text-blue-100">
            Funciona sin internet. Con tu cuenta, lo ves igual en el teléfono, la tablet y la computadora.
          </p>
        </div>
        <p className="mt-6 hidden text-sm text-blue-200 md:block">Hecho para docentes de primaria y secundaria.</p>
      </aside>
      <main className="flex justify-center px-5 py-8 md:items-center md:px-10">
        <div className="w-full max-w-[25rem]">{children}</div>
      </main>
    </div>
  )
}
