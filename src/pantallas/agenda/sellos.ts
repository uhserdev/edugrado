// sellos.ts — Sellos, stickers y elementos útiles para docentes.
// Cada uno se convierte en un objeto de Fabric.js al tocar la página.
import { FabricText, Group, Point, Rect, Shadow, Textbox, type FabricObject } from 'fabric'

export type Sello =
  | { tipo: 'emoji'; valor: string }
  | { tipo: 'texto'; valor: string; color: string }
  | { tipo: 'nota'; valor: string; color: string }
  | { tipo: 'lista'; valor: string }

export const EMOJIS = [
  '✅', '✔️', '❌', '⭐', '🌟', '💯', '👍', '👏', '🏆', '🥇', '🎉', '😊',
  '📌', '📝', '📚', '✏️', '📅', '⏰', '🔔', '⚠️', '❗', '❓', '❤️', '🍎',
  '🎂', '🧪', '🔢', '🌎', '🎨', '🎵', '⚽', '💡',
].map((valor): Sello => ({ tipo: 'emoji', valor }))

export const SELLOS_TEXTO: Sello[] = [
  { tipo: 'texto', valor: 'REVISADO', color: '#16a34a' },
  { tipo: 'texto', valor: 'EXCELENTE', color: '#16a34a' },
  { tipo: 'texto', valor: 'ENTREGADO', color: '#2563eb' },
  { tipo: 'texto', valor: 'PENDIENTE', color: '#d97706' },
  { tipo: 'texto', valor: 'EXAMEN', color: '#dc2626' },
  { tipo: 'texto', valor: 'TAREA', color: '#9333ea' },
  { tipo: 'texto', valor: 'URGENTE', color: '#dc2626' },
  { tipo: 'texto', valor: 'JUNTA', color: '#0891b2' },
  { tipo: 'texto', valor: 'SUSPENSIÓN', color: '#64748b' },
  { tipo: 'texto', valor: 'FESTIVO', color: '#db2777' },
]

export const ELEMENTOS: (Sello & { etiqueta: string })[] = [
  { tipo: 'nota', valor: 'Nota…', color: '#fef08a', etiqueta: '🟨 Nota amarilla' },
  { tipo: 'nota', valor: 'Nota…', color: '#fbcfe8', etiqueta: '🩷 Nota rosa' },
  { tipo: 'nota', valor: 'Nota…', color: '#bbf7d0', etiqueta: '🟩 Nota verde' },
  { tipo: 'nota', valor: 'Nota…', color: '#bfdbfe', etiqueta: '🟦 Nota azul' },
  { tipo: 'lista', valor: '☐ \n☐ \n☐ ', etiqueta: '☑️ Lista de pendientes' },
]

// Crea el objeto centrado en el punto "p" (coordenadas de la página)
export function crearSello(s: Sello, p: Point): FabricObject {
  let obj: FabricObject
  if (s.tipo === 'emoji') {
    obj = new FabricText(s.valor, { fontSize: 40 })
  } else if (s.tipo === 'texto') {
    // Sello tipo "tinta": texto en negritas dentro de un marco redondeado
    const t = new FabricText(s.valor, {
      fontSize: 22, fontWeight: 'bold', fontFamily: 'Roboto', fill: s.color, charSpacing: 80,
      originX: 'center', originY: 'center', left: 0, top: 0,
    })
    const r = new Rect({
      width: t.width + 26, height: t.height + 12, rx: 8, ry: 8,
      stroke: s.color, strokeWidth: 3, fill: 'transparent',
      originX: 'center', originY: 'center', left: 0, top: 0,
    })
    obj = new Group([r, t], { angle: -8, opacity: 0.9 })
  } else {
    // Nota adhesiva o lista: son cuadros de texto editables
    obj = new Textbox(s.valor, {
      width: 170, fontSize: s.tipo === 'nota' ? 18 : 20,
      fontFamily: 'Patrick Hand', fill: '#1e293b',
      backgroundColor: s.tipo === 'nota' ? s.color : '',
      shadow: s.tipo === 'nota' ? new Shadow({ color: 'rgba(0,0,0,0.18)', blur: 8, offsetX: 2, offsetY: 3 }) : undefined,
      lineHeight: 1.3,
    })
  }
  obj.setPositionByOrigin(p, 'center', 'center')
  return obj
}
