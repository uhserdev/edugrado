// ─────────────────────────────────────────────────────────────
// encabezado.ts — Datos que aparecen arriba de las boletas y reportes:
// escuela, ciclo escolar, docente, director(a).
// Son pocos datos y no dependen de un grupo, así que los guardamos en
// "localStorage" (una libreta pequeña del navegador) en vez de crear
// otra tabla en Dexie.
// ─────────────────────────────────────────────────────────────
export interface Encabezado {
  escuela: string
  cct: string // Clave del Centro de Trabajo (opcional)
  ciclo: string // "2026-2027"
  docente: string
  director: string
}

const CLAVE = 'edugrado.encabezado'

function cicloActual(): string {
  const d = new Date()
  // En México el ciclo empieza en agosto/septiembre
  const inicio = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1
  return `${inicio}-${inicio + 1}`
}

export function leerEncabezado(): Encabezado {
  const vacio: Encabezado = { escuela: '', cct: '', ciclo: cicloActual(), docente: '', director: '' }
  try {
    return { ...vacio, ...JSON.parse(localStorage.getItem(CLAVE) ?? '{}') }
  } catch {
    return vacio // si el texto guardado está dañado, empezamos de cero
  }
}

export function guardarEncabezado(e: Encabezado) {
  localStorage.setItem(CLAVE, JSON.stringify(e))
}
