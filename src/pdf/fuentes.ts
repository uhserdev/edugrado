// fuentes.ts — Tipos de letra disponibles en el editor.
// Las "incluidas" vienen dentro de la app (paquetes @fontsource), así
// funcionan sin internet y se ven igual en cualquier dispositivo.
import '@fontsource/roboto/400.css'
import '@fontsource/roboto/700.css'
import '@fontsource/merriweather/400.css'
import '@fontsource/merriweather/700.css'
import '@fontsource/comic-neue/400.css'
import '@fontsource/comic-neue/700.css'
import '@fontsource/patrick-hand/400.css'
import '@fontsource/caveat/400.css'
import '@fontsource/caveat/700.css'

export const FUENTES: { nombre: string; css: string; incluida?: boolean }[] = [
  { nombre: 'Roboto', css: 'Roboto', incluida: true },
  { nombre: 'Merriweather', css: 'Merriweather', incluida: true },
  { nombre: 'Comic Neue (escolar)', css: 'Comic Neue', incluida: true },
  { nombre: 'Patrick Hand (a mano)', css: 'Patrick Hand', incluida: true },
  { nombre: 'Caveat (manuscrita)', css: 'Caveat', incluida: true },
  { nombre: 'Arial', css: 'Arial' },
  { nombre: 'Georgia', css: 'Georgia' },
  { nombre: 'Times New Roman', css: 'Times New Roman' },
  { nombre: 'Courier New', css: 'Courier New' },
  { nombre: 'Verdana', css: 'Verdana' },
]

// El navegador descarga una fuente solo cuando se usa. Antes de dibujar
// en el lienzo, las cargamos todas para que el texto no salga con otra letra.
let promesa: Promise<unknown> | null = null
export function cargarFuentes() {
  promesa ??= Promise.all(
    FUENTES.filter((f) => f.incluida).flatMap((f) => [
      document.fonts.load(`16px "${f.css}"`),
      document.fonts.load(`bold 16px "${f.css}"`),
    ]),
  ).catch(() => {})
  return promesa
}
