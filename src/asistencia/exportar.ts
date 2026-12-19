// ─────────────────────────────────────────────────────────────
// asistencia/exportar.ts — Saca el reporte de asistencia de la app:
//  · CSV (Excel): una fila por alumno, una columna por día + totales.
//  · PDF: la clásica "lista de asistencia" en hoja horizontal.
// ─────────────────────────────────────────────────────────────
import { PDFDocument } from 'pdf-lib'
import { crearCsv } from '../archivos'
import { C, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from '../reportes/hoja'
import type { Encabezado } from '../reportes/encabezado'
import { fechaCorta, letraEstado, type ReporteGrupo } from './calculo'

const pct = (p: number | null) => (p == null ? '' : `${Math.round(p * 100)} %`)

export function csvAsistencia(rep: ReporteGrupo): Blob {
  const filas: (string | number)[][] = [
    [
      '#',
      'Alumno',
      ...rep.fechas,
      'Asistencias',
      'Retardos',
      'Faltas',
      'Justificadas',
      'Asistencia %',
      'Faltas seguidas (máx.)',
      'Alertas',
    ],
  ]
  rep.filas.forEach((f, i) => {
    filas.push([
      i + 1,
      f.alumno.nombre,
      ...rep.fechas.map((d) => {
        const e = f.porFecha.get(d)
        return e ? (e === 'presente' ? 'A' : letraEstado[e]) : ''
      }),
      f.conteo.presentes,
      f.conteo.retardos,
      f.conteo.faltas,
      f.conteo.justificadas,
      pct(f.conteo.pct),
      f.racha,
      f.alertas.map((a) => a.texto).join('; '),
    ])
  })
  filas.push([])
  filas.push(['', 'A = asistencia, R = retardo, F = falta, J = justificada'])
  return crearCsv(filas)
}

// Lista de asistencia en PDF (hoja carta horizontal)
export async function pdfAsistencia(
  rep: ReporteGrupo,
  grupo: string,
  titulo: string, // ej. "Diciembre 2026" o "Trimestre 1"
  e: Encabezado,
): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Asistencia ${grupo} ${titulo}`)
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  const HORIZONTAL = { w: 792, h: 612 }

  // Columnas fijas: # · nombre · …días… · A · R · F · J · % · alerta
  const anchoNum = 20
  const anchoNombre = 160
  const totales = ['A', 'R', 'F', 'J', '%']
  const anchoTotal = 26
  const anchoPct = 34 // "100 %" necesita un poco más
  const anchoAlerta = 16
  const util = HORIZONTAL.w - MARGEN * 2
  const libre = util - anchoNum - anchoNombre - 4 * anchoTotal - anchoPct - anchoAlerta
  const anchoDia = 15
  const diasPorHoja = Math.max(1, Math.floor(libre / anchoDia))

  // Si hay más días de los que caben, se reparte en varias hojas
  const bloques: string[][] = []
  for (let i = 0; i < Math.max(rep.fechas.length, 1); i += diasPorHoja)
    bloques.push(rep.fechas.slice(i, i + diasPorHoja))

  for (const dias of bloques) {
    const h = new Hoja(doc, f, HORIZONTAL)
    h.rect(0, 0, HORIZONTAL.w, 5, C.azul)
    h.y = 44
    h.texto(`Lista de asistencia · ${grupo}`, MARGEN, h.y, { tam: 14, negrita: true })
    h.texto(titulo, MARGEN, h.y, { tam: 11, ancho: util, alinear: 'der' })
    h.y += 14
    const sub = [e.escuela, e.ciclo && `Ciclo ${e.ciclo}`, e.docente && `Docente: ${e.docente}`]
      .filter(Boolean)
      .join(' · ')
    h.texto(sub, MARGEN, h.y, { tam: 9, color: C.gris, ancho: util })
    h.y += 12

    // Encabezado: mes arriba, día abajo
    const cols = [anchoNum, anchoNombre, ...dias.map(() => anchoDia), ...totales.map((t) => (t === '%' ? anchoPct : anchoTotal)), anchoAlerta]
    const enc = ['#', 'Alumno', ...dias.map((d) => String(Number(d.slice(8)))), ...totales, '!']
    let x = MARGEN + anchoNum + anchoNombre
    let mesAnterior = ''
    for (const d of dias) {
      const mes = fechaCorta(d, false).split(' ')[1]
      if (mes !== mesAnterior) h.texto(mes, x + 1, h.y + 6, { tam: 6.5, color: C.gris })
      mesAnterior = mes
      x += anchoDia
    }
    h.y += 9

    const filas = [
      enc,
      ...rep.filas.map((fi, i) => [
        String(i + 1),
        fi.alumno.nombre,
        ...dias.map((d) => {
          const est = fi.porFecha.get(d)
          return est ? letraEstado[est] : ''
        }),
        String(fi.conteo.presentes),
        String(fi.conteo.retardos),
        String(fi.conteo.faltas),
        String(fi.conteo.justificadas),
        pct(fi.conteo.pct),
        fi.alertas.length ? '!' : '',
      ]),
    ]
    const primeraDia = 2
    const colPct = primeraDia + dias.length + 4
    h.tabla(cols, filas, {
      alto: 14,
      tam: 7.5,
      izquierda: [1], // el nombre a la izquierda; números y letras al centro
      estilo: (fila, col) => {
        if (fila === 0) return undefined
        const valor = filas[fila][col]
        if (col >= primeraDia && col < primeraDia + dias.length) {
          if (valor === 'F') return { color: C.rojo, negrita: true, fondo: C.fondoRojo }
          if (valor === 'R') return { color: C.ambar, negrita: true }
          if (valor === 'J') return { color: C.azul }
        }
        const fi = rep.filas[fila - 1]
        if (col === colPct || col === cols.length - 1) {
          const alto = fi.alertas.some((a) => a.nivel === 'alto')
          if (fi.alertas.length) return { color: alto ? C.rojo : C.ambar, negrita: true }
        }
        return undefined
      },
    })

    h.y += 14
    h.asegurar(30)
    h.texto(
      '• = asistencia   R = retardo   F = falta   J = falta justificada   (vacío = sin marcar)   ! = alerta de faltas',
      MARGEN,
      h.y,
      { tam: 7.5, color: C.gris },
    )
    h.y += 11
    h.texto(
      `Días con lista: ${rep.fechas.length} · Asistencia promedio del grupo: ${pct(rep.pctGrupo) || '—'} · Alumnos con alerta: ${rep.conAlerta}`,
      MARGEN,
      h.y,
      { tam: 8.5 },
    )

    // Alertas detalladas (solo en la última hoja)
    if (dias === bloques.at(-1)) {
      const conAlerta = rep.filas.filter((fi) => fi.alertas.length)
      if (conAlerta.length) {
        h.y += 18
        h.asegurar(30)
        h.texto('Alumnos con alerta de faltas', MARGEN, h.y, { tam: 10, negrita: true })
        h.y += 4
        for (const fi of conAlerta)
          h.parrafo(`${fi.alumno.nombre}: ${fi.alertas.map((a) => a.texto).join(', ')}`, { tam: 8.5 })
      }
    }
  }

  Hoja.numerar(doc, f, `EduGrado · Asistencia ${grupo} · ${titulo}`)
  return aBlobPdf(doc)
}
