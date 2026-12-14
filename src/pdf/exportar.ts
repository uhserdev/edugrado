// ─────────────────────────────────────────────────────────────
// exportar.ts — Crea un PDF NUEVO con tus anotaciones encima.
// Idea: el PDF original queda intacto (texto nítido) y cada página
// anotada recibe una "calcomanía" transparente con lo que dibujaste.
// ─────────────────────────────────────────────────────────────
import { PDFDocument, degrees } from 'pdf-lib'
import { StaticCanvas } from 'fabric'
import { db } from '../db'
import { cargarFuentes } from './fuentes'
import { aBlob } from './pdf'

const NITIDEZ = 3 // la calcomanía se hace al triple de resolución

export async function exportarPdf(agendaId: number): Promise<Blob> {
  const agenda = await db.agendas.get(agendaId)
  if (!agenda) throw new Error('No existe la agenda')
  const doc = await PDFDocument.load(await agenda.archivo.arrayBuffer(), { ignoreEncryption: true })
  const anotaciones = await db.anotaciones.where('agendaId').equals(agendaId).toArray()
  await cargarFuentes()

  for (const a of anotaciones) {
    if (a.pagina > doc.getPageCount()) continue
    const datos = JSON.parse(a.json)
    if (!datos.objects?.length) continue // página sin anotaciones
    const page = doc.getPage(a.pagina - 1)
    const caja = page.getCropBox() // zona visible de la página
    const giro = ((page.getRotation().angle % 360) + 360) % 360
    // Tamaño "como se ve" (si la página está girada, ancho y alto se cambian)
    const [w, h] = giro % 180 ? [caja.height, caja.width] : [caja.width, caja.height]

    // Lienzo invisible del mismo tamaño que la página
    const el = document.createElement('canvas')
    const lienzo = new StaticCanvas(el, { width: w, height: h, enableRetinaScaling: false })
    await lienzo.loadFromJSON(datos)
    lienzo.backgroundColor = '' // fondo transparente
    lienzo.renderAll()
    const png = await doc.embedPng(lienzo.toDataURL({ format: 'png', multiplier: NITIDEZ }))
    await lienzo.dispose()

    // Pegamos la imagen sobre la página, compensando el giro
    const { x, y } = caja
    const pos: Record<number, [number, number]> = {
      0: [x, y],
      90: [x + caja.width, y],
      180: [x + caja.width, y + caja.height],
      270: [x, y + caja.height],
    }
    const [px, py] = pos[giro] ?? [x, y]
    page.drawImage(png, { x: px, y: py, width: w, height: h, rotate: degrees(giro) })
  }
  return aBlob(await doc.save())
}

// Descarga (o comparte, en teléfonos) un archivo
export async function entregarArchivo(blob: Blob, nombre: string) {
  const archivo = new File([blob], nombre, { type: blob.type })
  // En teléfono/tablet, "Compartir" permite guardarlo, mandarlo por WhatsApp, etc.
  if (navigator.canShare?.({ files: [archivo] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [archivo], title: nombre })
      return
    } catch {
      /* si cancela, intentamos descargar */
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
