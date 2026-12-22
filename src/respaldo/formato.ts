// ─────────────────────────────────────────────────────────────
// respaldo/formato.ts — Cómo se ve un archivo de respaldo (etapa 27)
// y cómo revisarlo al abrirlo. Aquí no hay Dexie ni pantallas: son
// funciones "puras" (reciben datos y devuelven datos), fáciles de probar.
//
// El archivo es un .json así:
//   {
//     "app": "EduGrado", "tipo": "respaldo", "version": 1,
//     "esquema": 9,                    ← versión de la base de datos (db.verno)
//     "creado": "2026-12-21T18:30:00.000Z",
//     "tablas": { "grupos": [...], "alumnos": [...], ... },
//     "ajustes": { "edugrado.encabezado": "...", ... }   ← lo de localStorage
//   }
// Los PDF de la agenda (archivos) van dentro como texto base64:
//   "archivo": { "$blob": "JVBERi0xLjcK...", "tipo": "application/pdf" }
// ─────────────────────────────────────────────────────────────

export const VERSION_RESPALDO = 1

export interface Respaldo {
  app: 'EduGrado'
  tipo: 'respaldo'
  version: number
  esquema: number
  creado: string
  tablas: Record<string, Record<string, unknown>[]>
  ajustes: Record<string, string>
}

// Nombres "humanos" de cada tabla, para el resumen en pantalla.
// Una tabla que no esté aquí se respalda igual; solo no sale en el resumen.
export const NOMBRES_TABLAS: Record<string, string> = {
  grupos: 'Grupos',
  alumnos: 'Alumnos',
  asistencias: 'Asistencias',
  clases: 'Clases del horario',
  recordatorios: 'Recordatorios',
  agendas: 'Agendas PDF',
  configCalif: 'Configuración de calificaciones',
  periodos: 'Periodos',
  criterios: 'Criterios',
  actividades: 'Actividades',
  notas: 'Calificaciones capturadas',
  participaciones: 'Participaciones',
  rubricas: 'Rúbricas',
  evalRubricas: 'Evaluaciones con rúbrica',
  planeaciones: 'Planeaciones',
  contactos: 'Contactos de tutores',
  avisos: 'Avisos enviados',
  plantillasAviso: 'Plantillas de avisos',
  diario: 'Anotaciones del diario',
  calendario: 'Días del calendario escolar', // etapa 33
  evidencias: 'Evidencias del portafolio (fotos)', // etapa 35
}

// Tablas que el resumen no muestra (son "por dentro" de otras)
const OCULTAS = new Set(['anotaciones'])

// ¿Qué guardados de localStorage van en el respaldo?
// Sí: los datos de la escuela, observaciones de boletas, lada, umbrales, tu nombre.
// No: la sesión de la nube ni las notificaciones (son de ESTE aparato).
export function esAjusteRespaldable(clave: string): boolean {
  return clave.startsWith('edugrado.') || clave === 'edugrado-autor'
}

// Revisa que lo que abriste sea de verdad un respaldo de EduGrado.
// Recibe "unknown" (lo que sea que traiga el archivo) y, si algo no
// cuadra, lanza un error con un mensaje para el docente.
//   esquemaApp: la versión de base de datos de ESTA app (db.verno)
export function leerRespaldo(x: unknown, esquemaApp: number): Respaldo {
  const o = x as Partial<Respaldo> | null
  if (!o || typeof o !== 'object' || o.app !== 'EduGrado') throw new Error('Este archivo no es un respaldo de EduGrado.')
  if (o.tipo !== 'respaldo')
    throw new Error('Este archivo es un paquete para compartir (📦), no un respaldo. Ábrelo en Rúbricas → 📦 Compartir → Recibir.')
  if (typeof o.version !== 'number' || o.version > VERSION_RESPALDO || typeof o.esquema !== 'number')
    throw new Error('Este respaldo es de una versión más nueva de EduGrado. Actualiza la app y vuelve a intentarlo.')
  if (o.esquema > esquemaApp)
    throw new Error('Este respaldo es de una versión más nueva de EduGrado. Actualiza la app y vuelve a intentarlo.')
  if (!o.tablas || typeof o.tablas !== 'object' || Array.isArray(o.tablas)) throw new Error('El respaldo está dañado (no trae tablas).')

  const tablas: Respaldo['tablas'] = {}
  for (const [nombre, filas] of Object.entries(o.tablas)) {
    if (!Array.isArray(filas)) throw new Error(`El respaldo está dañado (la tabla "${nombre}" no es una lista).`)
    if (filas.some((f) => !f || typeof f !== 'object' || Array.isArray(f)))
      throw new Error(`El respaldo está dañado (hay un registro raro en "${nombre}").`)
    tablas[nombre] = filas as Record<string, unknown>[]
  }
  const ajustes: Record<string, string> = {}
  if (o.ajustes && typeof o.ajustes === 'object')
    for (const [k, v] of Object.entries(o.ajustes)) if (typeof v === 'string' && esAjusteRespaldable(k)) ajustes[k] = v

  return {
    app: 'EduGrado',
    tipo: 'respaldo',
    version: o.version,
    esquema: o.esquema,
    creado: typeof o.creado === 'string' ? o.creado : '',
    tablas,
    ajustes,
  }
}

// Para la pantalla: "Grupos: 4, Alumnos: 120…" (solo tablas con algo)
export function resumenRespaldo(conteos: Record<string, number>): { tabla: string; nombre: string; n: number }[] {
  return Object.entries(conteos)
    .filter(([t, n]) => n > 0 && !OCULTAS.has(t))
    .map(([t, n]) => ({ tabla: t, nombre: NOMBRES_TABLAS[t] ?? t, n }))
}

export function conteosDe(r: Respaldo): Record<string, number> {
  return Object.fromEntries(Object.entries(r.tablas).map(([t, f]) => [t, f.length]))
}

// Limpia un registro antes de guardarlo en el respaldo o de restaurarlo:
// fuera las marcas de la nube y lo que es solo de un aparato
// (_mod, _pend, _tengo, _subido…). Al restaurar, la app pone marcas nuevas.
export function sinMarcas(fila: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(fila)) if (!k.startsWith('_')) r[k] = v
  return r
}

// "EduGrado respaldo 2026-12-21.json"
export const nombreArchivo = (fecha: string) => `EduGrado respaldo ${fecha}.json`

// Hace cuántos días fue el último respaldo (null = nunca)
export function diasDesde(ms: number | null, ahora: number): number | null {
  if (!ms) return null
  return Math.max(0, Math.floor((ahora - ms) / 86_400_000))
}
