// ─────────────────────────────────────────────────────────────
// ui/Marca.tsx — El logo de EduGrado (etapa 31).
// Una libreta de tinta con una palomita de lápiz amarillo.
// Es un SVG: se ve nítido en cualquier tamaño y no pesa nada.
// ─────────────────────────────────────────────────────────────
export function Logo({ tam = 32, claro = false }: { tam?: number; claro?: boolean }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="3" y="2" width="26" height="28" rx="6" fill={claro ? '#ffffff' : '#2f4494'} />
      <path d="M9 2v28" stroke={claro ? '#2f4494' : '#1a274f'} strokeOpacity="0.35" strokeWidth="2" />
      <path d="M12.5 16.5l4 4 8-9" fill="none" stroke="#f2b33d" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Logo + nombre. "claro" = para fondos oscuros (menú, acceso)
export function Marca({ claro = false, tam = 30 }: { claro?: boolean; tam?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Logo tam={tam} claro={claro} />
      <span className={`font-titulo font-bold tracking-tight text-[1.35rem] leading-none ${claro ? 'text-white' : 'text-tinta-oscura'}`}>
        EduGrado
      </span>
    </span>
  )
}
