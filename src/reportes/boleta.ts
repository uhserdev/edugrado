// ─────────────────────────────────────────────────────────────
// boleta.ts — Crea la BOLETA de calificaciones en PDF (con pdf-lib).
// No calcula nada nuevo: usa los resultados del motor de
// calificaciones (calificaciones/calculo.ts) y la asistencia
// (asistencia/calculo.ts). Aquí solo se "acomoda" en la hoja.
//
// Una boleta por alumno, en una hoja carta. Para todo el grupo se
// genera UN solo PDF con una hoja por alumno (fácil de imprimir).
// ─────────────────────────────────────────────────────────────
import { PDFDocument } from 'pdf-lib'
import type { Alumno, Grupo } from '../db'
import {
  alertasDe,
  enPeriodo,
  estadoDe,
  formatear,
  type DatosGrupo,
  type ResultadoAlumno,
} from '../calificaciones/calculo'
import { contar } from '../asistencia/calculo'
import { textoEstado, textoNecesita } from '../pantallas/calificaciones/colores'
import type { Encabezado } from './encabezado'
import { C, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from './hoja'

export interface OpcionesBoleta {
  grupo: Grupo
  datos: DatosGrupo
  resultados: Map<number, ResultadoAlumno>
  encabezado: Encabezado
  observaciones?: Map<number, string> // texto libre del docente por alumno
  diario?: Map<number, string[]> // etapa 29: anotaciones del diario marcadas 🧾
  conDesglose: boolean // mostrar el % logrado en cada criterio
}

export async function crearBoletas(alumnos: Alumno[], o: OpcionesBoleta): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Boletas ${o.grupo.nombre}`)
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  for (const a of alumnos) {
    const r = o.resultados.get(a.id)
    if (r) dibujarBoleta(new Hoja(doc, f), a, r, o)
  }
  return aBlobPdf(doc)
}

function dibujarBoleta(h: Hoja, alumno: Alumno, r: ResultadoAlumno, o: OpcionesBoleta) {
  const { datos, encabezado: e, grupo } = o
  const { cfg } = datos
  const periodos = [...datos.periodos].sort((a, b) => a.orden - b.orden)
  const criterios = [...datos.criterios].sort((a, b) => a.orden - b.orden)
  const decimales = cfg.redondeo.endsWith('1') ? 1 : 0
  const W = h.anchoUtil
  const der = MARGEN + W

  // ── 1. Encabezado ──
  h.rect(0, 0, h.tam.w, 6, C.azul) // franja azul arriba
  h.y = 52
  h.texto(e.escuela || 'Escuela', MARGEN, h.y, { tam: 14, negrita: true, ancho: W - 150 })
  h.texto(`Ciclo escolar ${e.ciclo}`, der - 150, h.y, { tam: 10, ancho: 150, alinear: 'der' })
  if (e.cct) {
    h.y += 14
    h.texto(`C.C.T. ${e.cct}`, MARGEN, h.y, { tam: 9, color: C.gris })
  }
  h.y += 22
  h.texto('BOLETA DE CALIFICACIONES', MARGEN, h.y, { tam: 12, negrita: true, color: C.azul })
  h.y += 8
  h.linea(MARGEN, h.y, der, h.y, C.azul, 1.2)

  // Datos del alumno en dos columnas
  h.y += 18
  h.texto('Alumno(a):', MARGEN, h.y, { tam: 9, color: C.gris })
  h.texto(alumno.nombre, MARGEN + 58, h.y, { tam: 11, negrita: true, ancho: W / 2 + 40 })
  h.texto('Grupo:', der - 160, h.y, { tam: 9, color: C.gris })
  h.texto(grupo.nombre, der - 125, h.y, { tam: 10, negrita: true, ancho: 125 })
  h.y += 15
  h.texto('Docente:', MARGEN, h.y, { tam: 9, color: C.gris })
  h.texto(e.docente || '—', MARGEN + 58, h.y, { tam: 10, ancho: W / 2 + 40 })
  h.texto('Fecha:', der - 160, h.y, { tam: 9, color: C.gris })
  h.texto(new Date().toLocaleDateString('es-MX', { dateStyle: 'long' }), der - 125, h.y, { tam: 10, ancho: 125 })

  // ── 2. Calificaciones: criterios (filas) × periodos (columnas) ──
  h.y += 22
  h.texto('Calificaciones', MARGEN, h.y, { tam: 11, negrita: true })
  h.y += 6

  const anchoFinal = 60
  const anchoPer = Math.min(80, (W - 170 - anchoFinal) / Math.max(periodos.length, 1))
  const anchoNombre = W - anchoFinal - anchoPer * periodos.length // lo que sobre, para el nombre
  const columnas = [anchoNombre, ...periodos.map(() => anchoPer), anchoFinal]
  const filas: string[][] = [['', ...periodos.map((p) => p.nombre), 'Final']]

  if (o.conDesglose) {
    for (const c of criterios) {
      filas.push([
        `${c.nombre} (${c.peso} %)`,
        ...periodos.map((p) => {
          const pct = r.periodos.get(p.id)?.desglose.find((d) => d.criterio.id === c.id)?.pct
          return pct == null ? '—' : `${Math.round(pct * 100)} %`
        }),
        '',
      ])
    }
  }
  const tieneParticip = datos.participaciones.length > 0
  if (tieneParticip) {
    filas.push(['Participaciones', ...periodos.map((p) => String(r.participaciones.get(p.id) ?? 0)), ''])
  }
  const filaCalif = filas.length
  filas.push([
    'Calificación',
    ...periodos.map((p) => {
      const rp = r.periodos.get(p.id)
      return rp?.valor == null ? '—' : formatear(rp.valor, cfg) + (rp.parcial ? '*' : '')
    }),
    formatear(r.final.valor, cfg) + (r.final.parcial && r.final.valor != null ? '*' : ''),
  ])

  const fondoDe = (v: number | null | undefined) => {
    const est = estadoDe(v ?? null, cfg)
    return est === 'reprobado' ? C.fondoRojo : est === 'riesgo' ? C.fondoAmbar : undefined
  }
  h.tabla(columnas, filas, {
    alto: 20,
    tam: 9,
    estilo: (fi, co) => {
      if (fi !== filaCalif) return undefined // solo pintamos la fila de calificación
      const v = co === columnas.length - 1 ? r.final.valor : r.periodos.get(periodos[co - 1]?.id)?.valor
      return { negrita: true, fondo: co === 0 ? undefined : fondoDe(v) }
    },
  })
  h.y += 12
  const notas: string[] = []
  if (o.conDesglose) notas.push('Los porcentajes indican cuánto logró el alumno en cada criterio.')
  if (filas.some((f) => f.some((c) => c.endsWith('*'))))
    notas.push('* Calificación parcial: aún faltan datos o periodos por evaluar.')
  notas.push(`Calificación mínima aprobatoria: ${cfg.minimo} (escala 0-${cfg.escala}).`)
  for (const n of notas) {
    h.texto(n, MARGEN, h.y, { tam: 7.5, color: C.gris, ancho: W })
    h.y += 10
  }

  // ── 3. Asistencia por periodo ──
  h.y += 12
  h.asegurar(120)
  h.texto('Asistencia', MARGEN, h.y, { tam: 11, negrita: true })
  h.y += 6
  const propias = datos.asistencias.filter((a) => a.alumnoId === alumno.id)
  const conFechas = periodos.filter((p) => p.inicio || p.fin)
  const filasA: string[][] = [['Periodo', 'Clases', 'Asistencias', 'Retardos', 'Faltas', 'Justificadas', '%']]
  const filaDe = (nombre: string, regs: typeof propias) => {
    const c = contar(regs, cfg.retardo)
    return [
      nombre,
      String(c.clases),
      String(c.presentes),
      String(c.retardos),
      String(c.faltas),
      String(c.justificadas),
      c.pct == null ? '—' : `${Math.round(c.pct * 100)} %`,
    ]
  }
  for (const p of conFechas) filasA.push(filaDe(p.nombre, propias.filter((a) => enPeriodo(a.fecha, p))))
  filasA.push(filaDe('Total del curso', propias))
  h.tabla([170, 55, 70, 60, 55, 70, W - 480], filasA, {
    alto: 18,
    estilo: (fi) => (fi === filasA.length - 1 ? { negrita: true } : undefined),
  })

  // ── 4. Observaciones ──
  h.y += 18
  h.asegurar(90)
  h.texto('Observaciones', MARGEN, h.y, { tam: 11, negrita: true })
  h.y += 4
  const est = estadoDe(r.final.valor, cfg)
  const obs: string[] = []
  if (est) obs.push(`Situación ${r.final.parcial ? 'hasta ahora' : 'final'}: ${textoEstado[est]}.`)
  const nec = r.final.necesita
  if (nec?.tipo === 'asegurado') obs.push('Ya tiene asegurada la calificación aprobatoria del curso.')
  if (nec?.tipo === 'necesita') obs.push(`Para aprobar necesita un promedio de ${textoNecesita(nec, decimales)}.`)
  // (si ya no alcanza, lo dice la alerta de abajo)
  for (const a of alertasDe(r, datos.periodos, cfg)) {
    if (a.texto.startsWith('Promedio')) continue // ya lo dice "Situación actual"
    obs.push(`${a.texto}.`)
  }
  const propia = o.observaciones?.get(alumno.id)?.trim()
  if (propia) obs.push(propia)
  for (const t of o.diario?.get(alumno.id) ?? []) obs.push(t) // etapa 29
  if (obs.length === 0) obs.push('Sin observaciones.')
  for (const t of obs) h.parrafo(`• ${t}`, { tam: 9.5 })

  // ── 5. Firmas (al pie de la hoja) ──
  const conDirector = !!e.director.trim()
  h.y = Math.max(h.y + 60, h.tam.h - 110)
  h.asegurar(40)
  const n = conDirector ? 3 : 2
  const hueco = 30
  const anchoFirma = (W - hueco * (n - 1)) / n
  const firmas: [string, string?][] = [['Docente', e.docente], ['Padre, madre o tutor']]
  if (conDirector) firmas.push(['Director(a)', e.director])
  firmas.forEach(([leyenda, nombre], i) => h.firma(MARGEN + i * (anchoFirma + hueco), anchoFirma, leyenda, nombre))
}
