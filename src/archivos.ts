// ─────────────────────────────────────────────────────────────
// archivos.ts — Entregar archivos al usuario (PDF, CSV…).
// Antes vivía en pdf/exportar.ts, pero ese archivo carga Fabric.js
// (pesado). Aquí queda solo, así cualquier pantalla puede usarlo
// sin cargar librerías que no necesita.
// ─────────────────────────────────────────────────────────────

// Descarga (o comparte, en teléfonos) un archivo
export async function entregarArchivo(blob: Blob, nombre: string) {
  nombre = nombre.replace(/[\\/:*?"<>|]/g, '-') // Windows no acepta estos signos en nombres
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

// Crea un archivo CSV (lo abre Excel) a partir de filas y columnas
export function crearCsv(filas: (string | number)[][]): Blob {
  // Cada celda entre comillas para que comas y acentos no rompan el archivo
  const celda = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`
  const texto = filas.map((f) => f.map(celda).join(',')).join('\r\n')
  // "\uFEFF" (BOM) le avisa a Excel que el archivo usa acentos UTF-8 (á, ñ…)
  return new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8' })
}
