// ─────────────────────────────────────────────────────────────
// ciclo/calculo.ts — Cuentas del cierre de ciclo escolar (etapa 28).
// Funciones puras: no leen ni guardan nada.
// ─────────────────────────────────────────────────────────────

// El ciclo escolar de una fecha. En México el ciclo empieza a fines de
// agosto y termina en julio:
//   "2027-07-10" → "2026-2027"   "2026-09-01" → "2026-2027"
export function cicloEscolar(fecha: string): string {
  const [a, m] = fecha.split('-').map(Number)
  return m >= 8 ? `${a}-${a + 1}` : `${a - 1}-${a}`
}

// "2026-2027" → "2027-2028". Si no tiene esa forma, la deja igual.
export function siguienteCiclo(ciclo: string): string {
  const m = /^(\d{4})\s*-\s*(\d{4})$/.exec(ciclo.trim())
  return m ? `${Number(m[1]) + 1}-${Number(m[2]) + 1}` : ciclo
}

// Hasta qué grado llega la escuela: primaria 6, secundaria 3.
// 0 = sin límite (bachillerato por semestres, talleres…).
export type Nivel = 'primaria' | 'secundaria' | 'otro'
export const ULTIMO_GRADO: Record<Nivel, number> = { primaria: 6, secundaria: 3, otro: 0 }

// Busca el grado en el nombre del grupo: "3° B", "3B", "3ro A", "1er grado"…
// (el primer número de 1 o 2 cifras, con o sin "°", "º", "ro", "er"…)
const GRADO = /(^|[^\d])(\d{1,2})(\s*(?:°|º|ro|do|er|to|vo|mo|no|o)\b|°|º)?/i

export function gradoDe(nombre: string): number | null {
  const m = GRADO.exec(nombre)
  return m ? Number(m[2]) : null
}

// El nombre del grupo en el siguiente ciclo:
//   "3° B" → "4° B"   "1er grado A" → "2° grado A"   "5A" → "6A"
// egresa = ya estaba en el último grado (ej. 6° de primaria)
// Sin número en el nombre ("Taller de lectura") lo deja igual.
export function siguienteGrado(nombre: string, nivel: Nivel): { nombre: string; egresa: boolean } {
  const m = GRADO.exec(nombre)
  if (!m) return { nombre, egresa: false }
  const grado = Number(m[2])
  const ultimo = ULTIMO_GRADO[nivel]
  const egresa = ultimo > 0 && grado >= ultimo
  // Si traía terminación ("ro", "er"…) ponemos "°", que sirve para todos los números
  const sufijo = m[3] ? (/[°º]/.test(m[3]) ? m[3] : m[3].replace(/\S+/, '°')) : ''
  const inicio = m.index + m[1].length
  const nuevo = nombre.slice(0, inicio) + String(grado + 1) + sufijo + nombre.slice(inicio + m[2].length + (m[3]?.length ?? 0))
  return { nombre: nuevo, egresa }
}

// Adivina el nivel por los grupos que tienes: si alguno es 4°, 5° o 6°,
// es primaria; si no, secundaria. (Tú lo puedes cambiar en pantalla.)
export function adivinarNivel(nombres: string[]): Nivel {
  const grados = nombres.map(gradoDe).filter((g): g is number => g != null)
  if (grados.length === 0) return 'otro'
  return grados.some((g) => g > 3) ? 'primaria' : 'secundaria'
}

// Lo que el docente decide para cada grupo en la pantalla de cierre
export interface DecisionGrupo {
  grupoId: number
  cerrar: boolean // false = este grupo sigue igual (no se toca)
  pasa: boolean // true = sus alumnos pasan a un grupo nuevo contigo
  destino: string // nombre del grupo nuevo ("4° B")
  quedan: number[] // alumnos que NO pasan (baja, cambio de escuela, repiten…)
}

// Revisa las decisiones antes de cerrar. Devuelve los problemas (vacío = todo bien).
//   existentes: nombres de los grupos que seguirán activos
export function revisarDecisiones(decisiones: DecisionGrupo[], existentes: string[]): string[] {
  const problemas: string[] = []
  const normal = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
  const usados = new Set(existentes.map(normal))
  const cerrados = decisiones.filter((d) => d.cerrar)
  if (cerrados.length === 0) problemas.push('Elige al menos un grupo para cerrar.')
  for (const d of cerrados) {
    if (!d.pasa) continue
    const n = normal(d.destino)
    if (!n) problemas.push('Escribe el nombre del grupo nuevo en cada grupo que pasa de grado.')
    else if (usados.has(n)) problemas.push(`Ya existe (o se repite) un grupo llamado "${d.destino.trim()}".`)
    usados.add(n)
  }
  return [...new Set(problemas)]
}
