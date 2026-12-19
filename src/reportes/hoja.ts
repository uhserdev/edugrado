// ─────────────────────────────────────────────────────────────
// hoja.ts — Ayudas para DIBUJAR documentos con pdf-lib.
// pdf-lib dibuja con coordenadas en "puntos" (1/72 de pulgada) y el
// punto (0, 0) está ABAJO a la izquierda. Para pensar como en una hoja
// de papel (de arriba hacia abajo), la clase Hoja lleva un "cursor" y
// convierte: y_pdf = alto − y.
// ─────────────────────────────────────────────────────────────
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'

export const CARTA = { w: 612, h: 792 } // 21.6 × 27.9 cm
export const MARGEN = 40

export const C = {
  texto: rgb(0.12, 0.16, 0.23),
  gris: rgb(0.45, 0.5, 0.57),
  linea: rgb(0.8, 0.83, 0.88),
  fondo: rgb(0.95, 0.96, 0.98),
  azul: rgb(0.15, 0.39, 0.92),
  rojo: rgb(0.75, 0.1, 0.1),
  ambar: rgb(0.7, 0.45, 0.02),
  verde: rgb(0.08, 0.5, 0.24),
  fondoRojo: rgb(1, 0.89, 0.89),
  fondoAmbar: rgb(1, 0.95, 0.8),
  fondoVerde: rgb(0.86, 0.98, 0.9),
}

export type Fuentes = { normal: PDFFont; negrita: PDFFont }

// Helvetica viene dentro de todo lector de PDF: no hay que incrustar nada.
export async function fuentesBasicas(doc: PDFDocument): Promise<Fuentes> {
  return {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrita: await doc.embedFont(StandardFonts.HelveticaBold),
  }
}

// Las fuentes estándar solo conocen letras "occidentales" (á, é, ñ, ü, ¿, °…).
// Un emoji u otro signo raro haría fallar al PDF, así que lo quitamos.
export function limpiar(texto: string, f: PDFFont): string {
  const validos = new Set(f.getCharacterSet())
  return [...texto.normalize('NFC')]
    .map((ch) => (validos.has(ch.codePointAt(0)!) ? ch : ch === '−' ? '-' : ''))
    .join('')
    .replace(/\s+/g, ' ')
}

export interface OpcTexto {
  tam?: number
  negrita?: boolean
  color?: RGB
  alinear?: 'izq' | 'centro' | 'der'
  ancho?: number // ancho disponible: si no cabe, se recorta con "…"
}

export class Hoja {
  page: PDFPage
  y = MARGEN // cursor: distancia desde ARRIBA

  doc: PDFDocument
  f: Fuentes
  tam: { w: number; h: number }

  // Al crear una Hoja se agrega una página nueva al documento
  constructor(doc: PDFDocument, f: Fuentes, tam = CARTA) {
    this.doc = doc
    this.f = f
    this.tam = tam
    this.page = doc.addPage([tam.w, tam.h])
  }

  get anchoUtil() {
    return this.tam.w - MARGEN * 2
  }

  nuevaPagina() {
    this.page = this.doc.addPage([this.tam.w, this.tam.h])
    this.y = MARGEN
  }

  // ¿Cabe un bloque de esta altura? Si no, pasa a una hoja nueva.
  asegurar(alto: number) {
    if (this.y + alto > this.tam.h - MARGEN) this.nuevaPagina()
  }

  medir(texto: string, tam = 10, negrita = false) {
    const fuente = negrita ? this.f.negrita : this.f.normal
    return fuente.widthOfTextAtSize(limpiar(texto, fuente), tam)
  }

  // Escribe un texto. "y" es la línea base medida desde arriba.
  texto(t: string, x: number, y: number, o: OpcTexto = {}) {
    const tam = o.tam ?? 10
    const fuente = o.negrita ? this.f.negrita : this.f.normal
    let s = limpiar(t, fuente)
    if (o.ancho != null && fuente.widthOfTextAtSize(s, tam) > o.ancho) {
      while (s.length > 1 && fuente.widthOfTextAtSize(s + '…', tam) > o.ancho) s = s.slice(0, -1)
      s += '…'
    }
    const w = fuente.widthOfTextAtSize(s, tam)
    const caja = o.ancho ?? 0
    const dx = o.alinear === 'centro' ? (caja - w) / 2 : o.alinear === 'der' ? caja - w : 0
    this.page.drawText(s, { x: x + dx, y: this.tam.h - y, size: tam, font: fuente, color: o.color ?? C.texto })
  }

  // Parte un texto largo en renglones que quepan en "ancho"
  partir(t: string, ancho: number, tam = 10): string[] {
    const renglones: string[] = []
    let actual = ''
    for (const palabra of t.split(' ')) {
      const prueba = actual ? `${actual} ${palabra}` : palabra
      if (this.medir(prueba, tam) > ancho && actual) {
        renglones.push(actual)
        actual = palabra
      } else actual = prueba
    }
    if (actual) renglones.push(actual)
    return renglones
  }

  // Párrafo que avanza el cursor
  parrafo(t: string, o: OpcTexto = {}) {
    const tam = o.tam ?? 10
    for (const r of this.partir(t, o.ancho ?? this.anchoUtil, tam)) {
      this.asegurar(tam + 4)
      this.y += tam + 3
      this.texto(r, MARGEN, this.y, o)
    }
  }

  rect(x: number, y: number, w: number, h: number, relleno?: RGB, borde?: RGB) {
    this.page.drawRectangle({
      x,
      y: this.tam.h - y - h,
      width: w,
      height: h,
      color: relleno,
      borderColor: borde,
      borderWidth: borde ? 0.6 : 0,
    })
  }

  linea(x1: number, y1: number, x2: number, y2: number, color = C.linea, grosor = 0.6) {
    this.page.drawLine({
      start: { x: x1, y: this.tam.h - y1 },
      end: { x: x2, y: this.tam.h - y2 },
      color,
      thickness: grosor,
    })
  }

  // ── Tabla sencilla ──────────────────────────────────────────
  // columnas: ancho de cada una (en puntos). La primera fila es el encabezado.
  // "estilo" permite pintar una celda (color de fondo / texto / negrita).
  tabla(
    columnas: number[],
    filas: string[][],
    o: {
      x?: number
      alto?: number
      tam?: number
      estilo?: (fila: number, col: number) => { fondo?: RGB; color?: RGB; negrita?: boolean } | undefined
      izquierda?: number[] // columnas alineadas a la izquierda (las demás, al centro)
    } = {},
  ) {
    const x0 = o.x ?? MARGEN
    const alto = o.alto ?? 18
    const tam = o.tam ?? 9
    const total = columnas.reduce((a, b) => a + b, 0)
    filas.forEach((fila, i) => {
      // Si la tabla no cabe, sigue en otra hoja repitiendo el encabezado
      if (this.y + alto > this.tam.h - MARGEN) {
        this.nuevaPagina()
        if (i > 0) this.filaTabla(x0, columnas, filas[0], 0, alto, tam, total, o)
      }
      this.filaTabla(x0, columnas, fila, i, alto, tam, total, o)
    })
  }

  private filaTabla(
    x0: number,
    columnas: number[],
    fila: string[],
    i: number,
    alto: number,
    tam: number,
    total: number,
    o: Parameters<Hoja['tabla']>[2] = {},
  ) {
    if (i === 0) this.rect(x0, this.y, total, alto, C.fondo)
    let x = x0
    fila.forEach((celda, j) => {
      const e = o.estilo?.(i, j)
      if (e?.fondo) this.rect(x, this.y, columnas[j], alto, e.fondo)
      const pad = columnas[j] < 24 ? 1 : 4 // columnas angostas: casi sin margen
      this.texto(celda, x + pad, this.y + alto / 2 + tam / 2 - 1.5, {
        tam,
        negrita: i === 0 || e?.negrita,
        color: e?.color,
        ancho: columnas[j] - pad * 2,
        alinear: (o.izquierda ?? [0]).includes(j) ? 'izq' : 'centro',
      })
      x += columnas[j]
    })
    this.rect(x0, this.y, total, alto, undefined, C.linea)
    // líneas verticales entre columnas
    let xv = x0
    for (const w of columnas.slice(0, -1)) {
      xv += w
      this.linea(xv, this.y, xv, this.y + alto)
    }
    this.y += alto
  }

  // Línea para firmar con su leyenda abajo
  firma(x: number, ancho: number, leyenda: string, nombre?: string) {
    this.linea(x, this.y, x + ancho, this.y, C.texto, 0.8)
    if (nombre) this.texto(nombre, x, this.y + 11, { tam: 9, ancho, alinear: 'centro' })
    this.texto(leyenda, x, this.y + (nombre ? 22 : 11), { tam: 8, color: C.gris, ancho, alinear: 'centro' })
  }

  // Pie de página en TODAS las hojas: "Página 1 de 3"
  static numerar(doc: PDFDocument, f: Fuentes, izquierda: string) {
    const paginas = doc.getPages()
    paginas.forEach((p, i) => {
      const { width } = p.getSize()
      const der = `Página ${i + 1} de ${paginas.length}`
      const izq = limpiar(izquierda, f.normal)
      p.drawText(izq, { x: MARGEN, y: 20, size: 7, font: f.normal, color: C.gris })
      p.drawText(der, {
        x: width - MARGEN - f.normal.widthOfTextAtSize(der, 7),
        y: 20,
        size: 7,
        font: f.normal,
        color: C.gris,
      })
    })
  }
}

export async function aBlobPdf(doc: PDFDocument): Promise<Blob> {
  const bytes = await doc.save()
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}
