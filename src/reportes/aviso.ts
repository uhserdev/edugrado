// ─────────────────────────────────────────────────────────────
// aviso.ts — Avisos a padres en PDF, para imprimir y mandar en la
// mochila. Uno por hoja (carta). Abajo lleva un TALÓN para recortar:
// el padre, madre o tutor lo firma y el alumno lo devuelve.
// ─────────────────────────────────────────────────────────────
import { PDFDocument } from 'pdf-lib'
import type { AvisoImpreso } from '../avisos/datos'
import type { Encabezado } from './encabezado'
import { C, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from './hoja'

export async function crearPdfAvisos(avisos: AvisoImpreso[], grupo: string, enc: Encabezado): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(avisos.length === 1 ? avisos[0].asunto : `Avisos ${grupo}`)
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  for (const a of avisos) dibujar(new Hoja(doc, f), a, grupo, enc)
  return aBlobPdf(doc)
}

function fechaHoy() {
  return new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })
}

function dibujar(h: Hoja, a: AvisoImpreso, grupo: string, enc: Encabezado) {
  const W = h.anchoUtil
  const der = MARGEN + W

  // ── 1. Encabezado ──
  h.rect(0, 0, h.tam.w, 6, C.azul)
  h.y = 40
  const escuela = [enc.escuela, enc.cct && `CCT ${enc.cct}`].filter(Boolean).join(' · ')
  if (escuela) h.texto(escuela, MARGEN, h.y, { tam: 10, negrita: true, ancho: W - 150 })
  h.texto(fechaHoy(), der - 150, h.y, { tam: 9, color: C.gris, ancho: 150, alinear: 'der' })
  h.y += 26
  h.texto('AVISO A PADRES DE FAMILIA', MARGEN, h.y, { tam: 15, negrita: true, color: C.azul })

  // ── 2. Para quién ──
  h.y += 10
  const y0 = h.y
  const filas: [string, string][] = [
    ['Para', a.para],
    ['Alumno(a)', a.alumno],
    ['Grupo', grupo],
  ]
  h.rect(MARGEN, y0, W, filas.length * 17 + 6, C.fondo) // primero el fondo gris, luego el texto encima
  filas.forEach(([etq, valor], i) => {
    h.texto(`${etq}:`, MARGEN + 8, y0 + 15 + i * 17, { tam: 9, color: C.gris })
    h.texto(valor || '—', MARGEN + 70, y0 + 15 + i * 17, { tam: 10, ancho: W - 80 })
  })
  h.y = y0 + filas.length * 17 + 6

  // ── 3. Asunto y mensaje ──
  h.y += 26
  h.texto(a.asunto, MARGEN, h.y, { tam: 11, negrita: true, ancho: W })
  h.y += 6
  for (const renglon of a.texto.split('\n')) {
    const partes = renglon.trim() === '' ? [''] : h.partir(renglon, W, 11)
    for (const t of partes) {
      h.asegurar(15)
      h.y += 15
      if (t) h.texto(t, MARGEN, h.y, { tam: 11 })
    }
  }

  // ── 4. Talón para recortar y devolver firmado ──
  const altoTalon = 150
  if (h.y + 30 > h.tam.h - MARGEN - altoTalon) h.nuevaPagina()
  const yCorte = h.tam.h - MARGEN - altoTalon
  h.page.drawLine({
    start: { x: MARGEN - 20, y: h.tam.h - yCorte },
    end: { x: der + 20, y: h.tam.h - yCorte },
    thickness: 0.8,
    color: C.gris,
    dashArray: [5, 4],
  })
  h.texto('recorte aquí y devuelva este talón firmado', MARGEN, yCorte - 4, { tam: 7, color: C.gris, ancho: W, alinear: 'centro' })
  h.y = yCorte + 24
  h.texto('TALÓN DE ENTERADO', MARGEN, h.y, { tam: 10, negrita: true, color: C.azul })
  h.y += 4
  h.parrafo(`Recibí el aviso "${a.asunto}" referente a ${a.alumno}, del grupo ${grupo}.`, { tam: 10 })
  h.y += 50
  const yFirma = h.y
  h.firma(MARGEN, 260, 'Nombre y firma del padre, madre o tutor')
  h.y = yFirma
  h.firma(der - 150, 150, 'Fecha')
}
