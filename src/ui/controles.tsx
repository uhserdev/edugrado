// ─────────────────────────────────────────────────────────────
// ui/controles.tsx — Piezas reutilizables con el estilo nuevo
// (etapa 31): botones, campos y mensajes. Las pantallas nuevas
// (acceso, seguridad) las usan; las viejas pueden ir adoptándolas.
// ─────────────────────────────────────────────────────────────
import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type Variante = 'principal' | 'secundario' | 'tenue' | 'peligro'

const estilos: Record<Variante, string> = {
  principal: 'bg-tinta text-white hover:bg-blue-700 disabled:bg-blue-300',
  secundario: 'bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50',
  tenue: 'text-blue-700 hover:bg-blue-50',
  peligro: 'bg-white text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-50',
}

export function Boton({
  variante = 'principal',
  ancho = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; ancho?: boolean }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[0.95rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${estilos[variante]} ${ancho ? 'w-full' : ''} ${className}`}
    />
  )
}

// Campo con su etiqueta arriba (siempre visible, no solo el "placeholder")
export function Campo({
  etiqueta,
  ayuda,
  derecha,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ayuda?: ReactNode; derecha?: ReactNode }) {
  const id = useId()
  const [ver, setVer] = useState(false)
  const esClave = props.type === 'password'
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-slate-700">
          {etiqueta}
        </label>
        {derecha}
      </div>
      <div className="relative">
        <input
          id={id}
          {...props}
          type={esClave && ver ? 'text' : props.type}
          className={`w-full rounded-lg border px-3 py-2.5 text-base ${esClave ? 'pr-11' : ''} ${props.className ?? ''}`}
        />
        {esClave && (
          <button
            type="button"
            onClick={() => setVer(!ver)}
            aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500 hover:text-slate-800"
          >
            {ver ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {ayuda && <div className="text-xs text-slate-500">{ayuda}</div>}
    </div>
  )
}

// Campo para códigos de 6 dígitos: grande, espaciado y con teclado numérico
export function CampoCodigo({
  valor,
  cambiar,
  etiqueta = 'Código',
  largo = 10,
  autoFocus = true,
}: {
  valor: string
  cambiar: (v: string) => void
  etiqueta?: string
  largo?: number
  autoFocus?: boolean
}) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {etiqueta}
      </label>
      <input
        id={id}
        value={valor}
        onChange={(e) => cambiar(e.target.value.replace(/\D/g, '').slice(0, largo))}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus={autoFocus}
        placeholder="000000"
        className="w-full rounded-lg border px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] placeholder:text-slate-300"
      />
    </div>
  )
}

type Tono = 'info' | 'error' | 'ok'
const tonos: Record<Tono, string> = {
  info: 'bg-blue-50 text-blue-900 ring-blue-200',
  error: 'bg-red-50 text-red-800 ring-red-200',
  ok: 'bg-green-50 text-green-900 ring-green-200',
}
export function Mensaje({ tono = 'info', children }: { tono?: Tono; children: ReactNode }) {
  return (
    <div role={tono === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2.5 text-sm ring-1 ring-inset ${tonos[tono]}`}>
      {children}
    </div>
  )
}

// Tarjeta blanca con título (para pantallas nuevas)
export function Tarjeta({ titulo, icono, children, className = '' }: { titulo?: string; icono?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl bg-white p-5 shadow ${className}`}>
      {titulo && (
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
          {icono && <span className="text-blue-600">{icono}</span>}
          {titulo}
        </h2>
      )}
      {children}
    </section>
  )
}
