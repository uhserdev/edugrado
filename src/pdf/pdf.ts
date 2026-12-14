// ─────────────────────────────────────────────────────────────
// pdf.ts — Todo lo que tiene que ver con archivos PDF:
//  • pdf.js (de Mozilla) para LEER y DIBUJAR páginas en pantalla.
//  • pdf-lib para CREAR o MODIFICAR PDFs (plantillas, páginas nuevas).
// ─────────────────────────────────────────────────────────────
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
// "?url" le pide a Vite la dirección del archivo, sin cargarlo aún
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

// pdf.js trabaja en un "worker" (un hilo aparte) para no congelar la app
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const BASE = import.meta.env.BASE_URL // normalmente "/"

// Abre un PDF guardado (Blob) para poder mostrar sus páginas
export async function abrirPdf(archivo: Blob) {
  const datos = new Uint8Array(await archivo.arrayBuffer())
  return pdfjs.getDocument({
    data: datos,
    // Fuentes y decodificadores copiados en public/pdfjs → funcionan sin internet
    standardFontDataUrl: `${BASE}pdfjs/standard_fonts/`,
    wasmUrl: `${BASE}pdfjs/wasm/`,
  }).promise
}

export type DocPdf = Awaited<ReturnType<typeof abrirPdf>>

// ── Plantillas: agendas listas para usar, creadas con pdf-lib ───────────

import type { TipoPlantilla } from './plantillas'

const AZUL = rgb(0.15, 0.39, 0.92)
const GRIS = rgb(0.8, 0.83, 0.88)
const TEXTO = rgb(0.2, 0.25, 0.33)
const CARTA = { w: 612, h: 792 } // tamaño carta en "puntos" (1/72 de pulgada)

type Fuentes = { normal: PDFFont; negrita: PDFFont }

function renglones(p: PDFPage, x: number, y1: number, ancho: number, y0: number, paso = 22) {
  for (let y = y1 - paso; y > y0 + 4; y -= paso) {
    p.drawLine({ start: { x, y }, end: { x: x + ancho, y }, thickness: 0.6, color: GRIS })
  }
}

// Una caja con título de color y renglones dentro
function caja(p: PDFPage, f: Fuentes, titulo: string, x: number, y: number, w: number, h: number) {
  p.drawRectangle({ x, y, width: w, height: h, borderColor: GRIS, borderWidth: 1 })
  p.drawRectangle({ x, y: y + h - 22, width: w, height: 22, color: AZUL })
  p.drawText(titulo, { x: x + 8, y: y + h - 16, size: 12, font: f.negrita, color: rgb(1, 1, 1) })
  renglones(p, x + 6, y + h - 22, w - 12, y)
}

// Dibuja el contenido de una plantilla en una página ya creada
export function dibujarPlantilla(p: PDFPage, f: Fuentes, tipo: TipoPlantilla) {
  const { width: W, height: H } = p.getSize()
  const m = 30 // margen
  if (tipo === 'semanal') {
    p.drawText('Semana del ______ al ______', { x: m, y: H - 45, size: 18, font: f.negrita, color: TEXTO })
    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Notas']
    const cw = (W - 2 * m - 20) / 3
    const ch = (H - 80 - m - 10) / 2
    dias.forEach((d, i) => {
      const col = i % 3
      const fila = Math.floor(i / 3)
      caja(p, f, d, m + col * (cw + 10), H - 70 - (fila + 1) * ch - fila * 10, cw, ch)
    })
  } else if (tipo === 'planeacion') {
    p.drawText('Planeación de clase', { x: m, y: H - 50, size: 20, font: f.negrita, color: AZUL })
    const campos = ['Fecha:', 'Grupo:', 'Materia:', 'Tema:']
    campos.forEach((c, i) => {
      const x = m + (i % 2) * ((W - 2 * m) / 2)
      const y = H - 80 - Math.floor(i / 2) * 24
      p.drawText(c, { x, y, size: 11, font: f.negrita, color: TEXTO })
      p.drawLine({ start: { x: x + 55, y: y - 2 }, end: { x: x + (W - 2 * m) / 2 - 15, y: y - 2 }, thickness: 0.6, color: GRIS })
    })
    const secciones: [string, number][] = [
      ['Aprendizaje esperado / objetivo', 80], ['Inicio', 100], ['Desarrollo', 170],
      ['Cierre', 90], ['Materiales', 60], ['Evaluación', 70],
    ]
    let y = H - 140
    for (const [t, alto] of secciones) {
      caja(p, f, t, m, y - alto, W - 2 * m, alto)
      y -= alto + 8
    }
  } else if (tipo === 'renglones') {
    p.drawLine({ start: { x: 70, y: m }, end: { x: 70, y: H - m }, thickness: 1, color: rgb(0.95, 0.6, 0.6) })
    renglones(p, m, H - 60, W - 2 * m, m, 24)
  } else if (tipo === 'cuadricula') {
    const paso = 18
    for (let x = m; x <= W - m; x += paso)
      p.drawLine({ start: { x, y: m }, end: { x, y: H - m }, thickness: 0.4, color: GRIS })
    for (let y = m; y <= H - m; y += paso)
      p.drawLine({ start: { x: m, y }, end: { x: W - m, y }, thickness: 0.4, color: GRIS })
  }
}

async function fuentes(doc: PDFDocument): Promise<Fuentes> {
  return {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrita: await doc.embedFont(StandardFonts.HelveticaBold),
  }
}

// Crea un PDF nuevo con N páginas de una plantilla
export async function crearPlantilla(tipo: TipoPlantilla, paginas: number): Promise<Blob> {
  const doc = await PDFDocument.create()
  const f = await fuentes(doc)
  const tam: [number, number] = tipo === 'semanal' ? [CARTA.h, CARTA.w] : [CARTA.w, CARTA.h] // semanal: horizontal
  for (let i = 0; i < paginas; i++) dibujarPlantilla(doc.addPage(tam), f, tipo)
  return aBlob(await doc.save())
}

// Inserta una página nueva DESPUÉS de "despuesDe" (empieza en 1),
// del mismo tamaño que esa página. Devuelve el PDF modificado.
export async function insertarPagina(archivo: Blob, despuesDe: number, tipo: TipoPlantilla): Promise<Blob> {
  const doc = await PDFDocument.load(await archivo.arrayBuffer())
  const ref = doc.getPage(despuesDe - 1)
  const { width, height } = ref.getCropBox()
  const giro = ref.getRotation().angle % 180 !== 0 // página girada: intercambiamos lados
  const p = doc.insertPage(despuesDe, giro ? [height, width] : [width, height])
  dibujarPlantilla(p, await fuentes(doc), tipo)
  return aBlob(await doc.save())
}

// Borra una página del PDF (empieza en 1)
export async function quitarPagina(archivo: Blob, pagina: number): Promise<Blob> {
  const doc = await PDFDocument.load(await archivo.arrayBuffer())
  doc.removePage(pagina - 1)
  return aBlob(await doc.save())
}

export async function contarPaginas(archivo: Blob): Promise<number> {
  const doc = await PDFDocument.load(await archivo.arrayBuffer(), { ignoreEncryption: true })
  return doc.getPageCount()
}

// Convierte los bytes que devuelve pdf-lib en un archivo (Blob)
export function aBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}
