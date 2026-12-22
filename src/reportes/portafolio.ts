// ─────────────────────────────────────────────────────────────
// portafolio.ts — El portafolio de UN alumno en PDF (etapa 35).
// Portada con sus datos y después 2 evidencias por hoja (carta), cada
// una con su foto, título, fecha y tu comentario. Ideal para la junta
// con padres o para entregar al final del ciclo.
// ─────────────────────────────────────────────────────────────
import { PDFDocument, type PDFImage } from 'pdf-lib'
import type { Evidencia } from '../db'
import type { Encabezado } from './encabezado'
import { C, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from './hoja'

export interface DatosPortafolio {
  alumno: string
  grupo: string
  evidencias: Evidencia[] // en el orden en que van a salir
  // La foto completa (o null si no está: entonces se usa la miniatura)
  foto: (e: Evidencia) => Promise<Blob | null>
}

const fechaLarga = (f: string) =>
  new Date(f + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })

export async function crearPdfPortafolio(d: DatosPortafolio, enc: Encabezado): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Portafolio de ${d.alumno}`)
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  const h = new Hoja(doc, f)
  const W = h.anchoUtil

  // ── Encabezado ──
  h.rect(0, 0, h.tam.w, 6, C.azul)
  h.y = 40
  const escuela = [enc.escuela, enc.cct && `CCT ${enc.cct}`].filter(Boolean).join(' · ')
  if (escuela) h.texto(escuela, MARGEN, h.y, { tam: 10, negrita: true, ancho: W })
  h.y += 28
  h.texto('PORTAFOLIO DE EVIDENCIAS', MARGEN, h.y, { tam: 15, negrita: true, color: C.azul })
  h.y += 10
  const filas: [string, string][] = [
    ['Alumno(a)', d.alumno],
    ['Grupo', d.grupo],
    ['Ciclo', enc.ciclo],
    ['Docente', enc.docente],
  ]
  const y0 = h.y
  h.rect(MARGEN, y0, W, filas.length * 17 + 6, C.fondo)
  filas.forEach(([etq, valor], i) => {
    h.texto(`${etq}:`, MARGEN + 8, y0 + 15 + i * 17, { tam: 9, color: C.gris })
    h.texto(valor || '—', MARGEN + 70, y0 + 15 + i * 17, { tam: 10, ancho: W - 80 })
  })
  h.y = y0 + filas.length * 17 + 6 + 14
  const n = d.evidencias.length
  h.texto(`${n} ${n === 1 ? 'evidencia' : 'evidencias'}`, MARGEN, h.y, { tam: 9, color: C.gris })
  h.y += 14

  // ── Las evidencias: cada una en un "bloque" de media hoja ──
  const ALTO_BLOQUE = 330
  const ALTO_FOTO = 250
  for (const e of d.evidencias) {
    h.asegurar(ALTO_BLOQUE)
    const img = await incrustar(doc, e, d.foto)
    // La foto "cabe" en la caja sin deformarse (como object-fit: contain)
    const escala = Math.min(W / img.width, ALTO_FOTO / img.height)
    const w = img.width * escala
    const alto = img.height * escala
    h.rect(MARGEN, h.y, W, ALTO_FOTO, C.fondo)
    h.page.drawImage(img, { x: MARGEN + (W - w) / 2, y: h.tam.h - h.y - (ALTO_FOTO + alto) / 2, width: w, height: alto })
    h.y += ALTO_FOTO + 16
    h.texto(`${e.destacada ? '* ' : ''}${e.titulo || 'Evidencia'}`, MARGEN, h.y, { tam: 11, negrita: true, ancho: W - 130 })
    h.texto(fechaLarga(e.fecha), MARGEN + W - 130, h.y, { tam: 9, color: C.gris, ancho: 130, alinear: 'der' })
    if (e.comentario.trim()) {
      // Máximo 3 renglones de comentario para que quepan 2 por hoja
      const renglones = h.partir(e.comentario.replace(/\s+/g, ' '), W, 9).slice(0, 3)
      for (const r of renglones) {
        h.y += 12
        h.texto(r, MARGEN, h.y, { tam: 9 })
      }
    }
    h.y += 24
  }

  Hoja.numerar(doc, f, `Portafolio de ${d.alumno} · ${d.grupo}`)
  return aBlobPdf(doc)
}

// La foto completa si la hay; si no, la miniatura (se ve más borrosa, pero se ve)
async function incrustar(doc: PDFDocument, e: Evidencia, foto: DatosPortafolio['foto']): Promise<PDFImage> {
  const blob = await foto(e)
  if (blob) {
    try {
      return await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()))
    } catch {
      /* si la foto viniera dañada, usamos la miniatura */
    }
  }
  return doc.embedJpg(e.miniatura) // pdf-lib acepta el texto "data:image/jpeg;base64,…"
}
