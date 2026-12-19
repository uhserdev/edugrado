// ─────────────────────────────────────────────────────────────
// calculo.ts — Las MATEMÁTICAS de las rúbricas (sin pantallas).
//
// Una rúbrica es una tabla:
//   · renglones = criterios (qué se evalúa), cada uno con su peso %
//   · columnas  = niveles (Excelente 4, Bueno 3…), cada uno con puntos
//
// Cómo se saca la calificación de un alumno:
//   1. En cada criterio eliges un nivel → logro = puntos ÷ puntos máximos
//      (ej. "Bueno" 3 de 4 → 75 %)
//   2. % de la rúbrica = Σ (peso × logro) ÷ Σ pesos evaluados
//   3. Nota de la actividad = % × lo que vale la actividad (ej. 75 % de 10 = 7.5)
// Esa nota se guarda como una nota normal, así el motor de la
// etapa 15 (promedios, boletas, alertas) la usa sin cambiar nada.
// ─────────────────────────────────────────────────────────────
import type { CriterioRubrica, NivelRubrica, Rubrica } from '../db'

// Un id corto al azar para niveles y criterios (ej. "k3f9x2")
export function nuevoId(): string {
  return Math.random().toString(36).slice(2, 8)
}

export function maxPuntos(r: Pick<Rubrica, 'niveles'>): number {
  return Math.max(0, ...r.niveles.map((n) => n.puntos))
}

export interface ResultadoRubrica {
  pct: number | null // 0 a 1, o null si no se eligió nada
  evaluados: number // criterios con nivel elegido
  total: number // criterios de la rúbrica
  completo: boolean
}

export function calcularRubrica(
  r: Pick<Rubrica, 'niveles' | 'criterios'>,
  elecciones: Record<string, string>,
): ResultadoRubrica {
  const maximo = maxPuntos(r)
  const niveles = new Map(r.niveles.map((n) => [n.id, n]))
  let suma = 0
  let pesos = 0
  let evaluados = 0
  for (const c of r.criterios) {
    const nivel = niveles.get(elecciones[c.id])
    if (!nivel) continue // aún sin elegir (o el nivel se borró)
    evaluados++
    if (c.peso <= 0 || maximo <= 0) continue
    suma += c.peso * (nivel.puntos / maximo)
    pesos += c.peso
  }
  const total = r.criterios.length
  return { pct: pesos > 0 ? suma / pesos : null, evaluados, total, completo: total > 0 && evaluados === total }
}

// Convierte el % en la nota de la actividad, con 2 decimales.
// (El redondeo "oficial" del grupo se aplica después, en los promedios.)
export function notaDesdePct(pct: number, max: number): number {
  return Math.round(pct * max * 100 + 1e-9) / 100
}

export function sumaPesos(r: Pick<Rubrica, 'criterios'>): number {
  return r.criterios.reduce((a, c) => a + (c.peso || 0), 0)
}

// Reparte 100 % igual entre los criterios (el último absorbe lo que sobra)
export function repartirIgual(criterios: CriterioRubrica[]): CriterioRubrica[] {
  if (criterios.length === 0) return criterios
  const base = Math.floor((100 / criterios.length) * 10) / 10
  return criterios.map((c, i) => ({
    ...c,
    peso: i === criterios.length - 1 ? Math.round((100 - base * (criterios.length - 1)) * 10) / 10 : base,
  }))
}

// Revisa la rúbrica antes de guardarla. Devuelve los problemas encontrados.
export function problemasRubrica(r: Pick<Rubrica, 'nombre' | 'niveles' | 'criterios'>): string[] {
  const p: string[] = []
  if (!r.nombre.trim()) p.push('Ponle un nombre a la rúbrica.')
  if (r.niveles.length < 2) p.push('Necesita al menos 2 niveles.')
  if (r.criterios.length < 1) p.push('Necesita al menos 1 criterio.')
  if (maxPuntos(r) <= 0) p.push('Algún nivel debe valer más de 0 puntos.')
  if (r.niveles.some((n) => !n.nombre.trim())) p.push('Todos los niveles necesitan nombre.')
  if (r.criterios.some((c) => !c.nombre.trim())) p.push('Todos los criterios necesitan nombre.')
  if (r.criterios.some((c) => !(c.peso > 0))) p.push('Cada criterio debe pesar más de 0 %.')
  return p
}

// ── Plantillas para empezar rápido ──────────────────────────

const N = (nombre: string, puntos: number): NivelRubrica => ({ id: nuevoId(), nombre, puntos })

function crear(
  nombre: string,
  descripcion: string,
  nombresNiveles: [string, number][],
  criterios: [string, number, string[]][], // [nombre, peso, descripción por nivel]
): Omit<Rubrica, 'id' | 'creada'> {
  const niveles = nombresNiveles.map(([n, p]) => N(n, p))
  return {
    nombre,
    descripcion,
    niveles,
    criterios: criterios.map(([n, peso, textos]) => ({
      id: nuevoId(),
      nombre: n,
      peso,
      descripciones: Object.fromEntries(niveles.map((nv, i) => [nv.id, textos[i] ?? ''])),
    })),
  }
}

const cuatroNiveles: [string, number][] = [
  ['Excelente', 4],
  ['Bueno', 3],
  ['Suficiente', 2],
  ['Insuficiente', 1],
]

// Se generan al pedirlas (así cada copia tiene ids nuevos)
export const plantillasRubrica: { nombre: string; crear: () => Omit<Rubrica, 'id' | 'creada'> }[] = [
  {
    nombre: 'Exposición oral',
    crear: () =>
      crear('Exposición oral', 'Para presentaciones individuales o en equipo.', cuatroNiveles, [
        ['Dominio del tema', 30, [
          'Explica con seguridad y responde preguntas.',
          'Explica bien, duda en algunas preguntas.',
          'Explica lo básico, lee casi todo.',
          'No demuestra conocer el tema.',
        ]],
        ['Organización', 25, [
          'Inicio, desarrollo y cierre claros.',
          'Orden claro con algún salto.',
          'Orden confuso en partes.',
          'Sin orden.',
        ]],
        ['Material de apoyo', 20, [
          'Claro, legible y útil.',
          'Útil con detalles a mejorar.',
          'Poco claro o con errores.',
          'No presenta material.',
        ]],
        ['Expresión oral', 15, [
          'Voz clara, buen ritmo, contacto visual.',
          'Se entiende, algo nervioso.',
          'Difícil de escuchar en partes.',
          'No se entiende.',
        ]],
        ['Tiempo', 10, [
          'Respeta el tiempo.',
          'Se pasa o le falta poco.',
          'Se pasa o le falta bastante.',
          'No respeta el tiempo.',
        ]],
      ]),
  },
  {
    nombre: 'Proyecto',
    crear: () =>
      crear('Proyecto', 'Proyecto de investigación o producto final.', cuatroNiveles, [
        ['Planteamiento', 20, [
          'Problema y objetivo claros y relevantes.',
          'Objetivo claro, problema poco preciso.',
          'Objetivo vago.',
          'No hay planteamiento.',
        ]],
        ['Investigación', 25, [
          'Varias fuentes confiables y citadas.',
          'Fuentes suficientes, pocas citas.',
          'Una sola fuente o poco confiable.',
          'Sin investigación.',
        ]],
        ['Producto final', 30, [
          'Completo, creativo y bien hecho.',
          'Completo y correcto.',
          'Incompleto o con errores.',
          'No lo entrega o no sirve.',
        ]],
        ['Trabajo en equipo', 15, [
          'Todos participan y se organizan.',
          'Casi todos participan.',
          'Pocos hacen el trabajo.',
          'No hay colaboración.',
        ]],
        ['Entrega a tiempo', 10, [
          'Todo a tiempo.',
          'Un avance tarde.',
          'Varios avances tarde.',
          'Entrega final tarde.',
        ]],
      ]),
  },
  {
    nombre: 'Trabajo escrito',
    crear: () =>
      crear('Trabajo escrito', 'Ensayo, reporte o resumen.', cuatroNiveles, [
        ['Contenido', 35, [
          'Ideas completas y bien argumentadas.',
          'Ideas correctas con poca profundidad.',
          'Ideas incompletas.',
          'No responde a lo pedido.',
        ]],
        ['Estructura', 25, [
          'Introducción, desarrollo y conclusión.',
          'Falta claridad en una parte.',
          'Falta una parte.',
          'Sin estructura.',
        ]],
        ['Ortografía y redacción', 25, [
          'Sin errores.',
          'De 1 a 3 errores.',
          'De 4 a 8 errores.',
          'Muchos errores.',
        ]],
        ['Presentación', 15, [
          'Limpio, con portada y fuentes.',
          'Limpio, falta un elemento.',
          'Desordenado.',
          'Muy descuidado.',
        ]],
      ]),
  },
  {
    nombre: 'Lista de cotejo (Sí / No)',
    crear: () =>
      crear('Lista de cotejo', 'Cumple o no cumple con cada punto.', [
        ['Cumple', 1],
        ['No cumple', 0],
      ], [
        ['Trae el material', 25, ['', '']],
        ['Sigue las instrucciones', 25, ['', '']],
        ['Termina en el tiempo', 25, ['', '']],
        ['Trabajo limpio y con nombre', 25, ['', '']],
      ]),
  },
]

export function rubricaVacia(): Omit<Rubrica, 'id' | 'creada'> {
  const niveles = cuatroNiveles.map(([n, p]) => N(n, p))
  return {
    nombre: '',
    descripcion: '',
    niveles,
    criterios: repartirIgual(
      ['Criterio 1', 'Criterio 2', 'Criterio 3'].map((nombre) => ({ id: nuevoId(), nombre, peso: 0, descripciones: {} })),
    ),
  }
}
