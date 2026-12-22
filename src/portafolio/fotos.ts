// ─────────────────────────────────────────────────────────────
// portafolio/fotos.ts — Preparar una foto antes de guardarla (etapa 35).
//
// Una foto del teléfono pesa 3 a 6 MB y mide unos 4000 × 3000 pixeles.
// Para un trabajo escolar sobra: la "achicamos" a máximo 1600 pixeles
// por lado (se lee perfecto, incluso letra de cuaderno) y la guardamos
// como JPEG. Queda en unos 200–400 KB: caben miles en el teléfono y
// suben rápido a la nube.
//
// También hacemos una MINIATURA de 320 pixeles (unos 15 KB) escrita
// como texto. Esa viaja con el registro y sirve para la galería.
//
// Todo pasa dentro del navegador, con un <canvas>: la foto original
// nunca sale del aparato.
// ─────────────────────────────────────────────────────────────

export const LADO_FOTO = 1600
export const LADO_MINIATURA = 320

export interface FotoLista {
  foto: Blob // JPEG de hasta 1600 px
  miniatura: string // "data:image/jpeg;base64,…"
  ancho: number
  alto: number
}

// Medidas nuevas para que el lado más largo sea "lado" (nunca agrandamos)
export function medidas(ancho: number, alto: number, lado: number): { ancho: number; alto: number } {
  const escala = Math.min(1, lado / Math.max(ancho, alto))
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)) }
}

// Abre la imagen. createImageBitmap ya la "endereza" (las fotos del
// teléfono guardan aparte si se tomaron de lado: EXIF).
async function abrir(archivo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  } catch {
    // Navegadores viejos: con una etiqueta <img> de toda la vida
    const url = URL.createObjectURL(archivo)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function dibujar(img: ImageBitmap | HTMLImageElement, ancho: number, alto: number): HTMLCanvasElement {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const ctx = lienzo.getContext('2d')!
  ctx.fillStyle = '#fff' // un PNG transparente quedaría negro en JPEG
  ctx.fillRect(0, 0, ancho, alto)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, ancho, alto)
  return lienzo
}

export async function prepararFoto(archivo: Blob): Promise<FotoLista> {
  if (!archivo.type.startsWith('image/')) throw new Error('Ese archivo no es una imagen.')
  const img = await abrir(archivo)
  const original = { ancho: img.width, alto: img.height }
  const grande = medidas(original.ancho, original.alto, LADO_FOTO)
  const chica = medidas(original.ancho, original.alto, LADO_MINIATURA)

  const foto = await new Promise<Blob>((ok, mal) =>
    dibujar(img, grande.ancho, grande.alto).toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo procesar la foto.'))), 'image/jpeg', 0.82),
  )
  const miniatura = dibujar(img, chica.ancho, chica.alto).toDataURL('image/jpeg', 0.7)
  if ('close' in img) img.close() // libera memoria (importante si eliges 30 fotos)
  return { foto, miniatura, ...grande }
}

// "312 KB", "1.4 MB"
export function tamanoTexto(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`
}
