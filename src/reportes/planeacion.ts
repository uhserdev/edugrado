// ─────────────────────────────────────────────────────────────
// planeacion.ts — Dibuja PLANEACIONES de clase en PDF (hoja carta).
// Cada planeación empieza en una hoja nueva; si es larga, sigue en
// la siguiente. Al final: firmas del docente y del director(a).
// ─────────────────────────────────────────────────────────────
import { PDFDocument } from 'pdf-lib'
import type { Planeacion } from '../db'
import { minutos, tituloDe } from '../planeaciones/calculo'
import type { Encabezado } from './encabezado'
import { C, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from './hoja'

export async function crearPdfPlaneaciones(
  planes: Planeacion[],
  grupos: Map<number, string>,
  enc: Encabezado,
): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(planes.length === 1 ? `Planeación ${tituloDe(planes[0])}` : 'Planeaciones')
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  for (const p of planes) dibujar(new Hoja(doc, f), p, grupos, enc)
  Hoja.numerar(doc, f, 'EduGrado · Planeación de clase')
  return aBlobPdf(doc)
}

function fechaLarga(fecha: string) {
  const t = new Date(fecha + 'T12:00').toLocaleDateString('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// Escribe un texto de varios renglones respetando los "Enter" que puso
// el docente (listas de actividades, por ejemplo). Pasa de hoja si no cabe.
function bloque(h: Hoja, texto: string, x: number, ancho: number, tam = 10) {
  for (const renglon of texto.split('\n')) {
    const partes = renglon.trim() === '' ? [''] : h.partir(renglon, ancho, tam)
    for (const t of partes) {
      h.asegurar(tam + 4)
      h.y += tam + 3.5
      if (t) h.texto(t, x, h.y, { tam })
    }
  }
}

// Una sección con título ("PROPÓSITO") y su texto. Si está vacía, no sale.
function seccion(h: Hoja, titulo: string, texto: string) {
  if (!texto.trim()) return
  h.asegurar(40) // que el título no quede solo al final de la hoja
  h.y += 18
  h.texto(titulo.toUpperCase(), MARGEN, h.y, { tam: 9, negrita: true, color: C.azul })
  h.linea(MARGEN, h.y + 3, MARGEN + h.anchoUtil, h.y + 3, C.linea)
  h.y += 2
  bloque(h, texto.trim(), MARGEN, h.anchoUtil)
}

function dibujar(h: Hoja, p: Planeacion, grupos: Map<number, string>, enc: Encabezado) {
  const W = h.anchoUtil
  const der = MARGEN + W

  // ── 1. Encabezado ──
  h.rect(0, 0, h.tam.w, 6, C.azul)
  h.y = 34
  const escuela = [enc.escuela, enc.cct && `CCT ${enc.cct}`].filter(Boolean).join(' · ')
  if (escuela) h.texto(escuela, MARGEN, h.y, { tam: 9, color: C.gris, ancho: W - 130 })
  if (enc.ciclo) h.texto(`Ciclo ${enc.ciclo}`, der - 130, h.y, { tam: 9, color: C.gris, ancho: 130, alinear: 'der' })
  h.y += 22
  h.texto('PLANEACIÓN DE CLASE', MARGEN, h.y, { tam: 15, negrita: true, color: C.azul })
  if (p.impartida)
    h.texto('Impartida', der - 80, h.y, { tam: 9, negrita: true, color: C.verde, ancho: 80, alinear: 'der' })

  // ── 2. Datos generales en un recuadro de 2 columnas ──
  const dur = minutos(p.horaInicio, p.horaFin)
  const horario = p.horaInicio ? `${p.horaInicio}–${p.horaFin ?? ''}${dur ? ` (${dur} min)` : ''}` : ''
  const datos: [string, string][] = [
    ['Docente', enc.docente],
    ['Grupo', p.grupoId != null ? (grupos.get(p.grupoId) ?? '') : ''],
    ['Materia', p.materia],
    ['Fecha', fechaLarga(p.fecha)],
    ['Horario', horario],
    ['Tema', p.tema],
  ]
  h.y += 12
  const alto = 20
  const col = W / 2
  const y0 = h.y
  datos.forEach(([etq, valor], i) => {
    const x = MARGEN + (i % 2) * col
    const y = y0 + Math.floor(i / 2) * alto
    h.texto(`${etq}:`, x + 6, y + 13, { tam: 8, color: C.gris })
    h.texto(valor || '—', x + 52, y + 13, { tam: 10, negrita: etq === 'Tema', ancho: col - 58 })
  })
  const filas = Math.ceil(datos.length / 2)
  h.rect(MARGEN, y0, W, filas * alto, undefined, C.linea)
  for (let i = 1; i < filas; i++) h.linea(MARGEN, y0 + i * alto, der, y0 + i * alto)
  h.linea(MARGEN + col, y0, MARGEN + col, y0 + filas * alto)
  h.y = y0 + filas * alto

  // ── 3. Lo que se va a aprender ──
  seccion(h, 'Aprendizaje esperado / contenido', p.aprendizaje)
  seccion(h, 'Propósito de la clase', p.proposito)

  // ── 4. Secuencia didáctica: inicio, desarrollo y cierre ──
  const momentos: [string, string][] = [
    ['Inicio', p.actInicio],
    ['Desarrollo', p.actDesarrollo],
    ['Cierre', p.actCierre],
  ]
  if (momentos.some(([, t]) => t.trim())) {
    h.asegurar(50)
    h.y += 18
    h.texto('SECUENCIA DIDÁCTICA', MARGEN, h.y, { tam: 9, negrita: true, color: C.azul })
    h.linea(MARGEN, h.y + 3, der, h.y + 3, C.linea)
    for (const [nombre, texto] of momentos) {
      if (!texto.trim()) continue
      h.asegurar(30)
      h.y += 14
      // Etiqueta a la izquierda y el texto a la derecha, con una barrita de color
      const yIni = h.y
      const hojaIni = h.page
      h.texto(nombre, MARGEN, h.y, { tam: 10, negrita: true })
      h.y -= 13.5 // el bloque empieza en el mismo renglón que la etiqueta
      bloque(h, texto.trim(), MARGEN + 80, W - 80)
      if (h.page === hojaIni) h.linea(MARGEN + 72, yIni - 9, MARGEN + 72, h.y + 3, C.azul, 1.5)
    }
  }

  // ── 5. Lo demás ──
  seccion(h, 'Materiales y recursos', p.materiales)
  seccion(h, 'Evaluación', p.evaluacion)
  seccion(h, 'Tarea', p.tarea)
  seccion(h, 'Observaciones (después de la clase)', p.observaciones)

  // ── 6. Firmas ──
  h.asegurar(80)
  h.y += 60
  const ancho = 190
  const x2 = der - ancho
  const yFirma = h.y
  h.firma(MARGEN, ancho, 'Docente', enc.docente || undefined)
  h.y = yFirma
  h.firma(x2, ancho, 'Vo. Bo. Director(a)', enc.director || undefined)
}
