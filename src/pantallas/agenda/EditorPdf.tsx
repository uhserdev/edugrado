// ─────────────────────────────────────────────────────────────
// EditorPdf.tsx — El editor: muestra una página del PDF y encima
// una "hoja transparente" (lienzo de Fabric.js) donde escribes,
// dibujas, pones sellos, imágenes y figuras.
//
//  Capa de abajo:  <canvas> con la página dibujada por pdf.js
//  Capa de arriba: lienzo de Fabric.js con tus anotaciones
//
// Cada cambio se guarda al instante en IndexedDB (sin internet).
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react'
import {
  Canvas, Ellipse, FabricImage, IText, Line, Path, PencilBrush, Point, Rect, Textbox,
  type FabricObject, type TPointerEventInfo,
} from 'fabric'
import { db } from '../../db'
import { abrirPdf, insertarPagina, quitarPagina, type DocPdf } from '../../pdf/pdf'
import { PLANTILLAS, type TipoPlantilla } from '../../pdf/plantillas'
import { entregarArchivo, exportarPdf } from '../../pdf/exportar'
import { FUENTES, cargarFuentes } from '../../pdf/fuentes'
import { crearSello, ELEMENTOS, EMOJIS, SELLOS_TEXTO, type Sello } from './sellos'

type Herramienta =
  | 'mano' | 'seleccionar' | 'lapiz' | 'resaltador' | 'borrador' | 'texto'
  | 'rect' | 'elipse' | 'linea' | 'flecha' | 'sello'

const HERRAMIENTAS: { id: Herramienta; icono: string; nombre: string }[] = [
  { id: 'mano', icono: '✋', nombre: 'Mover hoja' },
  { id: 'seleccionar', icono: '👆', nombre: 'Seleccionar' },
  { id: 'lapiz', icono: '✏️', nombre: 'Lápiz' },
  { id: 'resaltador', icono: '🖍️', nombre: 'Resaltador' },
  { id: 'borrador', icono: '🧽', nombre: 'Borrador' },
  { id: 'texto', icono: '🔤', nombre: 'Texto' },
  { id: 'rect', icono: '▭', nombre: 'Rectángulo' },
  { id: 'elipse', icono: '◯', nombre: 'Círculo' },
  { id: 'linea', icono: '╱', nombre: 'Línea' },
  { id: 'flecha', icono: '➜', nombre: 'Flecha' },
  { id: 'sello', icono: '⭐', nombre: 'Sellos' },
]

const COLORES = ['#0f172a', '#dc2626', '#ea580c', '#facc15', '#16a34a', '#2563eb', '#9333ea', '#db2777', '#ffffff']
const COLORES_RESALTADOR = ['#fde047', '#86efac', '#93c5fd', '#f9a8d4', '#fdba74']

// "#2563eb" + 0.3 → "rgba(37,99,235,0.3)"
function conAlfa(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// Dibuja una flecha como un solo trazo: línea + punta
function crearFlecha(a: Point, b: Point, color: string, grosor: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const L = 10 + grosor * 3
  const p1 = { x: b.x + L * Math.cos(ang + 2.6), y: b.y + L * Math.sin(ang + 2.6) }
  const p2 = { x: b.x + L * Math.cos(ang - 2.6), y: b.y + L * Math.sin(ang - 2.6) }
  return new Path(
    `M ${a.x} ${a.y} L ${b.x} ${b.y} M ${p1.x} ${p1.y} L ${b.x} ${b.y} L ${p2.x} ${p2.y}`,
    { stroke: color, strokeWidth: grosor, fill: '', strokeLineCap: 'round', strokeLineJoin: 'round' },
  )
}

// Reduce fotos grandes para no llenar la memoria del dispositivo
function leerImagen(archivo: File, max = 1400): Promise<string> {
  return new Promise((ok, mal) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      ok(archivo.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = mal
    img.src = URL.createObjectURL(archivo)
  })
}

const esTexto = (o: FabricObject): o is IText => o instanceof IText // Textbox también es IText

type Props = { agendaId: number; salir: () => void }

export default function EditorPdf({ agendaId, salir }: Props) {
  // ── Estado visible (lo que cambia la pantalla) ──
  const agenda = useRef<{ nombre: string; archivo: Blob } | null>(null)
  const [nombre, setNombre] = useState('')
  const [numPaginas, setNumPaginas] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [docVersion, setDocVersion] = useState(0) // sube cuando cambia el PDF
  const [tam, setTam] = useState({ w: 612, h: 792 }) // tamaño de la página en puntos
  const [anchoVista, setAnchoVista] = useState(800)
  const [zoom, setZoom] = useState(1)
  const [herramienta, setHerramienta] = useState<Herramienta>('lapiz')
  const [color, setColor] = useState('#2563eb')
  const [colorResaltador, setColorResaltador] = useState('#fde047')
  const [grosor, setGrosor] = useState(3)
  const [relleno, setRelleno] = useState(false)
  const [fuente, setFuente] = useState('Patrick Hand')
  const [tamano, setTamano] = useState(20)
  const [sello, setSello] = useState<Sello>(EMOJIS[0])
  const [panel, setPanel] = useState<'sellos' | 'paginas' | null>(null)
  const [seleccion, setSeleccion] = useState<FabricObject[]>([])
  const [, refrescar] = useState(0) // fuerza redibujar la barra
  const [historial, setHistorial] = useState({ deshacer: false, rehacer: false })
  const [ocupado, setOcupado] = useState('')

  // ── Referencias (valores que NO redibujan la pantalla) ──
  const hostRef = useRef<HTMLDivElement>(null) // aquí vive el lienzo de Fabric
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null) // aquí se dibuja el PDF
  const vistaRef = useRef<HTMLDivElement>(null) // zona con scroll
  const imagenRef = useRef<HTMLInputElement>(null)
  const lienzoRef = useRef<Canvas | null>(null)
  const docRef = useRef<DocPdf | null>(null)
  const paginaRef = useRef(1)
  const cargando = useRef(false)
  const pila = useRef<string[]>([]) // historial para deshacer
  const rehacerPila = useRef<string[]>([])

  const escala = (Math.min(anchoVista - 24, 1000) / tam.w) * zoom

  // Las funciones que reaccionan a Fabric leen SIEMPRE las opciones actuales
  const op = useRef({ herramienta, color, colorResaltador, grosor, relleno, fuente, tamano, sello })
  useEffect(() => {
    op.current = { herramienta, color, colorResaltador, grosor, relleno, fuente, tamano, sello }
  })

  // ── Guardar e historial ─────────────────────────────────────
  const foto = () => JSON.stringify(lienzoRef.current!.toJSON())

  function registrarCambio() {
    if (cargando.current || !lienzoRef.current) return
    const json = foto()
    pila.current.push(json)
    if (pila.current.length > 60) pila.current.shift() // máximo 60 pasos
    rehacerPila.current = []
    setHistorial({ deshacer: true, rehacer: false })
    db.anotaciones.put({ agendaId, pagina: paginaRef.current, json })
  }

  async function restaurar(json: string) {
    const c = lienzoRef.current!
    cargando.current = true
    await c.loadFromJSON(json)
    aplicarHerramienta()
    c.requestRenderAll()
    cargando.current = false
    setHistorial({ deshacer: pila.current.length > 1, rehacer: rehacerPila.current.length > 0 })
    db.anotaciones.put({ agendaId, pagina: paginaRef.current, json })
  }

  function deshacer() {
    if (pila.current.length < 2) return
    rehacerPila.current.push(pila.current.pop()!)
    restaurar(pila.current.at(-1)!)
  }

  function rehacer() {
    const json = rehacerPila.current.pop()
    if (!json) return
    pila.current.push(json)
    restaurar(json)
  }

  // ── Herramientas: prepara el lienzo según la herramienta elegida ──
  function aplicarHerramienta() {
    const c = lienzoRef.current
    if (!c) return
    const { herramienta: h, color, colorResaltador, grosor } = op.current
    c.isDrawingMode = h === 'lapiz' || h === 'resaltador'
    if (c.isDrawingMode) {
      const pincel = new PencilBrush(c)
      pincel.color = h === 'resaltador' ? conAlfa(colorResaltador, 0.4) : color
      pincel.width = h === 'resaltador' ? grosor * 5 + 6 : grosor
      c.freeDrawingBrush = pincel
    }
    const seleccionar = h === 'seleccionar'
    c.selection = seleccionar
    if (!seleccionar) c.discardActiveObject()
    c.forEachObject((o) => {
      // con "Texto" se pueden tocar los textos existentes para editarlos
      o.selectable = seleccionar || (h === 'texto' && esTexto(o))
      o.hoverCursor = h === 'borrador' ? 'not-allowed' : seleccionar ? 'move' : null
    })
    c.defaultCursor = h === 'texto' ? 'text' : h === 'seleccionar' ? 'default' : 'crosshair'
    // "Mover hoja": el lienzo deja pasar los dedos para hacer scroll
    c.wrapperEl.style.pointerEvents = h === 'mano' ? 'none' : 'auto'
    c.requestRenderAll()
  }

  // ── 1) Crear el lienzo de Fabric (una sola vez) ─────────────
  useEffect(() => {
    const el = document.createElement('canvas')
    hostRef.current!.appendChild(el)
    const c = new Canvas(el, { preserveObjectStacking: true, targetFindTolerance: 8 })
    lienzoRef.current = c
    let forma: FabricObject | null = null
    let inicio: Point | null = null
    let borrando = false
    let borro = false

    const borrar = (o?: FabricObject) => {
      if (o) {
        c.remove(o)
        borro = true
      }
    }

    // ¿Estaba escribiendo en un texto justo antes de este toque?
    let estabaEscribiendo = false
    c.on('mouse:down:before', () => {
      const a = c.getActiveObject()
      estabaEscribiendo = !!a && esTexto(a) && a.isEditing
    })

    c.on('mouse:down', (e: TPointerEventInfo) => {
      const { herramienta: h, color, grosor, relleno, fuente, tamano, sello } = op.current
      const p = e.scenePoint
      if (estabaEscribiendo && !e.target) {
        // tocar fuera de un texto solo termina de escribir
        c.discardActiveObject()
        c.requestRenderAll()
        return
      }
      if (h === 'borrador') {
        borrando = true
        borrar(e.target)
      } else if (h === 'texto' && !e.target) {
        const t = new Textbox('', {
          left: p.x, top: p.y - tamano / 2, originX: 'left', originY: 'top',
          width: 220, fontSize: tamano, fontFamily: fuente, fill: color,
        })
        c.add(t)
        c.setActiveObject(t)
        t.enterEditing()
      } else if (h === 'rect' || h === 'elipse' || h === 'linea' || h === 'flecha') {
        inicio = p
        const base = { stroke: color, strokeWidth: grosor, strokeUniform: true, selectable: false, originX: 'left' as const, originY: 'top' as const }
        const fill = relleno ? conAlfa(color, 0.25) : 'transparent'
        if (h === 'rect') forma = new Rect({ ...base, left: p.x, top: p.y, width: 1, height: 1, fill, rx: 4, ry: 4 })
        else if (h === 'elipse') forma = new Ellipse({ ...base, left: p.x, top: p.y, rx: 1, ry: 1, fill })
        else forma = new Line([p.x, p.y, p.x, p.y], { ...base, strokeLineCap: 'round' })
        c.add(forma)
      } else if (h === 'sello') {
        const o = crearSello(sello, p)
        c.add(o)
        if (o instanceof Textbox) {
          // notas y listas: pasamos a "Seleccionar" para escribir dentro
          setHerramienta('seleccionar')
          setTimeout(() => {
            c.setActiveObject(o)
            o.enterEditing()
            o.selectAll()
          })
        }
        registrarCambio()
      }
    })

    c.on('mouse:move', (e: TPointerEventInfo) => {
      if (borrando) borrar(e.target)
      if (!forma || !inicio) return
      const p = e.scenePoint
      const x = Math.min(p.x, inicio.x)
      const y = Math.min(p.y, inicio.y)
      const w = Math.abs(p.x - inicio.x)
      const hh = Math.abs(p.y - inicio.y)
      if (forma instanceof Rect) forma.set({ left: x, top: y, width: w, height: hh })
      else if (forma instanceof Ellipse) forma.set({ left: x, top: y, rx: w / 2, ry: hh / 2 })
      else if (forma instanceof Line) forma.set({ x2: p.x, y2: p.y })
      forma.setCoords()
      c.requestRenderAll()
    })

    c.on('mouse:up', (e: TPointerEventInfo) => {
      if (borrando) {
        borrando = false
        if (borro) registrarCambio()
        borro = false
      }
      if (!forma || !inicio) return
      const p = e.scenePoint
      const { herramienta: h, color, grosor } = op.current
      const toque = Math.hypot(p.x - inicio.x, p.y - inicio.y) < 6
      if (toque) {
        // un simple toque: figura de tamaño estándar
        c.remove(forma)
        const fin = new Point(inicio.x + 120, inicio.y + (h === 'rect' || h === 'elipse' ? 70 : 0))
        if (h === 'flecha') forma = crearFlecha(inicio, fin, color, grosor)
        else if (h === 'linea') forma = new Line([inicio.x, inicio.y, fin.x, fin.y], { stroke: color, strokeWidth: grosor, strokeLineCap: 'round' })
        else {
          forma.set(h === 'rect' ? { width: 120, height: 70 } : { rx: 60, ry: 35 })
        }
        c.add(forma)
      } else if (h === 'flecha') {
        c.remove(forma)
        forma = crearFlecha(inicio, p, color, grosor)
        c.add(forma)
      }
      forma.set({ selectable: false })
      forma.setCoords()
      forma = null
      inicio = null
      registrarCambio()
    })

    c.on('path:created', () => registrarCambio()) // terminó un trazo de lápiz
    c.on('object:modified', () => registrarCambio()) // movió, giró o cambió tamaño
    c.on('text:editing:exited', (e) => {
      const t = e.target as IText
      if (!t.text.trim()) c.remove(t) // cuadro vacío: se elimina
      registrarCambio()
    })
    const alSeleccionar = () => setSeleccion(c.getActiveObjects())
    c.on('selection:created', alSeleccionar)
    c.on('selection:updated', alSeleccionar)
    c.on('selection:cleared', alSeleccionar)

    return () => {
      lienzoRef.current = null
      c.dispose().then(() => el.remove())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── 2) Abrir el PDF guardado ────────────────────────────────
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const a = await db.agendas.get(agendaId)
      if (!a || !vivo) return
      const archivo = a.archivo
      if (!archivo) {
        // Etapa 20: en un aparato nuevo el PDF puede seguir descargándose
        alert('Este PDF todavía se está descargando de la nube. Conéctate a internet y vuelve a intentarlo en un momento.')
        salir()
        return
      }
      agenda.current = { nombre: a.nombre, archivo }
      setNombre(a.nombre)
      await cargarFuentes()
      const doc = await abrirPdf(archivo)
      if (!vivo) return doc.loadingTask.destroy()
      docRef.current?.loadingTask.destroy()
      docRef.current = doc
      setNumPaginas(doc.numPages)
      setDocVersion((v) => v + 1)
    })()
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "salir" no cambia
  }, [agendaId])

  // ── 3) Al cambiar de página: tamaño + cargar anotaciones ────
  useEffect(() => {
    const doc = docRef.current
    const c = lienzoRef.current
    if (!doc || !c || pagina > doc.numPages) return
    let vivo = true
    paginaRef.current = pagina
    ;(async () => {
      const pag = await doc.getPage(pagina)
      const vp = pag.getViewport({ scale: 1 })
      if (!vivo) return
      setTam({ w: vp.width, h: vp.height })
      cargando.current = true
      const guardada = await db.anotaciones.get([agendaId, pagina])
      c.clear()
      if (guardada) await c.loadFromJSON(guardada.json)
      if (!vivo) return
      aplicarHerramienta()
      cargando.current = false
      pila.current = [foto()]
      rehacerPila.current = []
      setHistorial({ deshacer: false, rehacer: false })
    })()
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagina, docVersion])

  // ── 4) Dibujar el PDF y ajustar el lienzo al zoom ───────────
  useEffect(() => {
    const doc = docRef.current
    const c = lienzoRef.current
    const lienzoPdf = pdfCanvasRef.current
    if (!doc || !c || !lienzoPdf || pagina > doc.numPages) return
    c.setDimensions({ width: tam.w * escala, height: tam.h * escala })
    c.setZoom(escala)
    let tarea: { cancel: () => void } | null = null
    ;(async () => {
      const pag = await doc.getPage(pagina)
      // Resolución: pantalla × densidad de píxeles, con un límite (iPad/iPhone)
      let s = escala * (window.devicePixelRatio || 1)
      const max = 12_000_000
      if (tam.w * tam.h * s * s > max) s = Math.sqrt(max / (tam.w * tam.h))
      const vp = pag.getViewport({ scale: s })
      lienzoPdf.width = Math.floor(vp.width)
      lienzoPdf.height = Math.floor(vp.height)
      const t = pag.render({ canvas: lienzoPdf, viewport: vp })
      tarea = t
      await t.promise.catch(() => {}) // si se cancela, no pasa nada
    })()
    return () => tarea?.cancel()
  }, [pagina, docVersion, tam, escala])

  // ── 5) Medir el ancho disponible (girar tablet, cambiar ventana) ──
  useEffect(() => {
    const v = vistaRef.current!
    const obs = new ResizeObserver(() => setAnchoVista(v.clientWidth))
    obs.observe(v)
    // Ctrl + rueda del ratón = zoom
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      setZoom((z) => Math.min(4, Math.max(0.4, z * (e.deltaY < 0 ? 1.1 : 0.9))))
    }
    v.addEventListener('wheel', rueda, { passive: false })
    return () => {
      obs.disconnect()
      v.removeEventListener('wheel', rueda)
    }
  }, [])

  // Al cambiar herramienta o color/grosor, preparamos el lienzo
  useEffect(aplicarHerramienta, [herramienta, color, colorResaltador, grosor])

  // ── 6) Atajos de teclado (PC) ───────────────────────────────
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const c = lienzoRef.current
      const activo = c?.getActiveObject()
      if (activo && esTexto(activo) && activo.isEditing) return // escribiendo
      if ((e.target as HTMLElement).closest('input, select, textarea')) return
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) rehacer(); else deshacer() }
      else if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); rehacer() }
      else if (e.key === 'Delete' || e.key === 'Backspace') borrarSeleccion()
      else if (e.key === 'Escape') { c?.discardActiveObject(); c?.requestRenderAll() }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  // ── Acciones sobre lo seleccionado ──────────────────────────
  function sobreSeleccion(fn: (o: FabricObject) => void) {
    const c = lienzoRef.current!
    const objs = c.getActiveObjects()
    if (!objs.length) return false
    objs.forEach(fn)
    c.getActiveObject()?.setCoords()
    c.requestRenderAll()
    registrarCambio()
    refrescar((n) => n + 1)
    return true
  }

  function cambiarColor(nuevo: string) {
    if (herramienta === 'resaltador') return setColorResaltador(nuevo)
    setColor(nuevo)
    sobreSeleccion((o) => {
      if (esTexto(o)) o.set('fill', nuevo)
      else if (o.type === 'group') return // los sellos conservan su color
      else {
        const trazo = String(o.stroke ?? '')
        o.set('stroke', trazo.startsWith('rgba') ? conAlfa(nuevo, 0.4) : nuevo)
        if (o.fill && o.fill !== 'transparent' && !(o instanceof Path)) o.set('fill', conAlfa(nuevo, 0.25))
      }
    })
  }

  function cambiarGrosor(g: number) {
    setGrosor(g)
    sobreSeleccion((o) => {
      if (!esTexto(o) && o.type !== 'group' && o.type !== 'image') o.set('strokeWidth', o.stroke?.toString().startsWith('rgba') ? g * 5 + 6 : g)
    })
  }

  function cambiarTexto(props: Partial<IText>) {
    if (props.fontFamily) setFuente(props.fontFamily)
    if (props.fontSize) setTamano(props.fontSize)
    sobreSeleccion((o) => {
      if (esTexto(o)) o.set(props)
    })
  }

  function borrarSeleccion() {
    const c = lienzoRef.current!
    const objs = c.getActiveObjects()
    if (!objs.length) return
    c.discardActiveObject()
    objs.forEach((o) => c.remove(o))
    registrarCambio()
  }

  async function duplicar() {
    const c = lienzoRef.current!
    const objs = c.getActiveObjects()
    c.discardActiveObject()
    for (const o of objs) {
      const copia = await o.clone()
      copia.set({ left: copia.left + 20, top: copia.top + 20 })
      c.add(copia)
      c.setActiveObject(copia)
    }
    registrarCambio()
  }

  function ordenar(alFrente: boolean) {
    const c = lienzoRef.current!
    sobreSeleccion((o) => (alFrente ? c.bringObjectToFront(o) : c.sendObjectToBack(o)))
  }

  // Centro de la zona que estás viendo (para colocar imágenes)
  function centroVisible() {
    const v = vistaRef.current!
    const x = (v.scrollLeft + v.clientWidth / 2) / escala
    const y = (v.scrollTop + v.clientHeight / 2) / escala
    return new Point(Math.min(x, tam.w / 2), Math.min(y, tam.h - 50))
  }

  async function insertarImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const c = lienzoRef.current!
    const img = await FabricImage.fromURL(await leerImagen(archivo))
    img.scaleToWidth(Math.min(img.width, tam.w * 0.4))
    img.setPositionByOrigin(centroVisible(), 'center', 'center')
    c.add(img)
    setHerramienta('seleccionar')
    setTimeout(() => {
      c.setActiveObject(img)
      c.requestRenderAll()
    })
    registrarCambio()
  }

  function limpiarPagina() {
    const c = lienzoRef.current!
    if (!c.getObjects().length || !confirm('¿Borrar TODO lo que escribiste en esta página?')) return
    c.remove(...c.getObjects())
    registrarCambio()
  }

  // ── Páginas: agregar / quitar ───────────────────────────────
  async function cambiarPdf(nuevo: Blob, mover: (p: number) => number | null, irA: number) {
    const doc = await abrirPdf(nuevo)
    // Reacomoda los números de página de las anotaciones.
    // Ojo: dentro de una transacción de Dexie solo puede haber operaciones
    // de la base de datos (por eso abrimos el PDF antes, afuera).
    await db.transaction('rw', db.agendas, db.anotaciones, async () => {
      const todas = await db.anotaciones.where('agendaId').equals(agendaId).toArray()
      await db.anotaciones.where('agendaId').equals(agendaId).delete()
      const nuevas = todas.flatMap((a) => {
        const p = mover(a.pagina)
        return p ? [{ ...a, pagina: p }] : []
      })
      await db.anotaciones.bulkPut(nuevas)
      await db.agendas.update(agendaId, { archivo: nuevo, paginas: doc.numPages })
    })
    agenda.current = { nombre, archivo: nuevo }
    docRef.current?.loadingTask.destroy()
    docRef.current = doc
    setNumPaginas(doc.numPages)
    setPagina(Math.min(irA, doc.numPages))
    setDocVersion((v) => v + 1)
  }

  async function agregarPagina(tipo: TipoPlantilla) {
    setPanel(null)
    setOcupado('Agregando página…')
    try {
      const nuevo = await insertarPagina(agenda.current!.archivo, pagina, tipo)
      await cambiarPdf(nuevo, (p) => (p > pagina ? p + 1 : p), pagina + 1)
    } catch (err) {
      alert('No se pudo agregar la página: ' + (err as Error).message)
    } finally {
      setOcupado('')
    }
  }

  async function eliminarPagina() {
    if (numPaginas < 2 || !confirm(`¿Eliminar la página ${pagina} y lo que escribiste en ella?`)) return
    setPanel(null)
    setOcupado('Eliminando página…')
    try {
      const nuevo = await quitarPagina(agenda.current!.archivo, pagina)
      await cambiarPdf(nuevo, (p) => (p === pagina ? null : p > pagina ? p - 1 : p), pagina)
    } catch (err) {
      alert('No se pudo eliminar la página: ' + (err as Error).message)
    } finally {
      setOcupado('')
    }
  }

  async function exportar() {
    setOcupado('Preparando tu PDF…')
    try {
      await entregarArchivo(await exportarPdf(agendaId), `${nombre} (anotada).pdf`)
    } catch (err) {
      alert('No se pudo exportar: ' + (err as Error).message)
    } finally {
      setOcupado('')
    }
  }

  // ── Interfaz ────────────────────────────────────────────────
  const unTexto = seleccion.length === 1 && esTexto(seleccion[0]) ? (seleccion[0] as IText) : null
  const verTexto = herramienta === 'texto' || !!unTexto
  const textoActual = {
    fontFamily: unTexto?.fontFamily ?? fuente,
    fontSize: unTexto?.fontSize ?? tamano,
    fontWeight: unTexto?.fontWeight ?? 'normal',
    fontStyle: unTexto?.fontStyle ?? 'normal',
    underline: unTexto?.underline ?? false,
    textAlign: unTexto?.textAlign ?? 'left',
  }
  const paleta = herramienta === 'resaltador' ? COLORES_RESALTADOR : COLORES
  const colorActivo = herramienta === 'resaltador' ? colorResaltador : color
  const boton = 'min-w-10 h-10 px-2 rounded-lg grid place-items-center text-lg disabled:opacity-30'

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-300 text-slate-800 select-none">
      {ocupado && (
        <div className="fixed inset-0 bg-black/30 z-50 grid place-items-center">
          <div className="bg-white rounded-xl p-6 shadow-lg">⏳ {ocupado}</div>
        </div>
      )}

      {/* Barra superior: volver, páginas, zoom, deshacer, exportar */}
      <header className="bg-blue-600 text-white flex items-center gap-1 px-2 py-1 overflow-x-auto">
        <button className={boton} onClick={salir} title="Volver">←</button>
        <span className="font-semibold truncate max-w-40 md:max-w-xs mr-auto">{nombre}</span>
        <button className={boton} title="Deshacer (Ctrl+Z)" disabled={!historial.deshacer} onClick={deshacer}>↶</button>
        <button className={boton} title="Rehacer (Ctrl+Y)" disabled={!historial.rehacer} onClick={rehacer}>↷</button>
        <span className="w-px h-6 bg-white/40 mx-1" />
        <button className={boton} title="Página anterior" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>◀</button>
        <select
          className="bg-blue-700 rounded px-1 py-1 text-sm"
          value={pagina}
          onChange={(e) => setPagina(Number(e.target.value))}
        >
          {Array.from({ length: numPaginas }, (_, i) => (
            <option key={i} value={i + 1}>{i + 1} / {numPaginas}</option>
          ))}
        </select>
        <button className={boton} title="Página siguiente" disabled={pagina >= numPaginas} onClick={() => setPagina(pagina + 1)}>▶</button>
        <button className={boton} title="Páginas" onClick={() => setPanel(panel === 'paginas' ? null : 'paginas')}>📑</button>
        <span className="w-px h-6 bg-white/40 mx-1" />
        <button className={boton} title="Alejar" onClick={() => setZoom((z) => Math.max(0.4, z / 1.25))}>−</button>
        <button className="text-xs w-12" title="Ajustar al ancho" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <button className={boton} title="Acercar" onClick={() => setZoom((z) => Math.min(4, z * 1.25))}>＋</button>
        <button className="ml-1 bg-white text-blue-700 rounded-lg px-3 h-9 text-sm font-semibold whitespace-nowrap" onClick={exportar}>
          ⬇️ PDF
        </button>
      </header>

      {/* Herramientas */}
      <div className="bg-white border-b flex items-center gap-1 px-2 py-1 overflow-x-auto">
        {HERRAMIENTAS.map((h) => (
          <button
            key={h.id}
            title={h.nombre}
            onClick={() => {
              setHerramienta(h.id)
              setPanel(h.id === 'sello' ? 'sellos' : null)
            }}
            className={`${boton} flex-col leading-none ${herramienta === h.id ? 'bg-blue-100 ring-2 ring-blue-500' : 'hover:bg-slate-100'}`}
          >
            <span>{h.icono}</span>
            <span className="text-[10px] mt-0.5 hidden sm:block">{h.nombre}</span>
          </button>
        ))}
        <button className={`${boton} flex-col leading-none hover:bg-slate-100`} title="Imagen" onClick={() => imagenRef.current?.click()}>
          <span>🖼️</span>
          <span className="text-[10px] mt-0.5 hidden sm:block">Imagen</span>
        </button>
        <input ref={imagenRef} type="file" accept="image/*" className="hidden" onChange={insertarImagen} />
        <button className={`${boton} flex-col leading-none hover:bg-slate-100`} title="Limpiar página" onClick={limpiarPagina}>
          <span>🗑️</span>
          <span className="text-[10px] mt-0.5 hidden sm:block">Limpiar</span>
        </button>
      </div>

      {/* Propiedades: color, grosor, letra… (cambian según la herramienta) */}
      <div className="bg-slate-50 border-b flex items-center gap-2 px-2 py-1 overflow-x-auto text-sm min-h-12">
        {herramienta !== 'mano' && herramienta !== 'borrador' && (
          <div className="flex items-center gap-1">
            {paleta.map((c) => (
              <button
                key={c}
                onClick={() => cambiarColor(c)}
                className={`w-7 h-7 shrink-0 rounded-full border border-slate-300 ${colorActivo === c ? 'ring-2 ring-offset-1 ring-blue-500' : ''}`}
                style={{ background: c }}
                aria-label={`Color ${c}`}
              />
            ))}
            <label className="w-7 h-7 shrink-0 rounded-full border border-slate-300 overflow-hidden relative cursor-pointer" title="Otro color"
              style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
              <input type="color" className="opacity-0 absolute inset-0" value={colorActivo} onChange={(e) => cambiarColor(e.target.value)} />
            </label>
          </div>
        )}

        {['lapiz', 'resaltador', 'rect', 'elipse', 'linea', 'flecha', 'seleccionar'].includes(herramienta) && !unTexto && (
          <label className="flex items-center gap-1 shrink-0">
            Grosor
            <input type="range" min={1} max={20} value={grosor} onChange={(e) => cambiarGrosor(Number(e.target.value))} className="w-24" />
          </label>
        )}

        {(herramienta === 'rect' || herramienta === 'elipse') && (
          <label className="flex items-center gap-1 shrink-0">
            <input type="checkbox" checked={relleno} onChange={(e) => setRelleno(e.target.checked)} /> Relleno
          </label>
        )}

        {verTexto && (
          <div className="flex items-center gap-1 shrink-0">
            <select className="border rounded px-1 py-1" value={textoActual.fontFamily}
              style={{ fontFamily: textoActual.fontFamily }}
              onChange={(e) => cambiarTexto({ fontFamily: e.target.value })}>
              {FUENTES.map((f) => (
                <option key={f.css} value={f.css} style={{ fontFamily: f.css }}>{f.nombre}</option>
              ))}
            </select>
            <select className="border rounded px-1 py-1" value={textoActual.fontSize}
              onChange={(e) => cambiarTexto({ fontSize: Number(e.target.value) })}>
              {[10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80].map((n) => <option key={n}>{n}</option>)}
            </select>
            <button className={`${boton} font-bold ${textoActual.fontWeight === 'bold' ? 'bg-blue-100' : ''}`} disabled={!unTexto}
              onClick={() => cambiarTexto({ fontWeight: textoActual.fontWeight === 'bold' ? 'normal' : 'bold' })}>B</button>
            <button className={`${boton} italic ${textoActual.fontStyle === 'italic' ? 'bg-blue-100' : ''}`} disabled={!unTexto}
              onClick={() => cambiarTexto({ fontStyle: textoActual.fontStyle === 'italic' ? 'normal' : 'italic' })}>I</button>
            <button className={`${boton} underline ${textoActual.underline ? 'bg-blue-100' : ''}`} disabled={!unTexto}
              onClick={() => cambiarTexto({ underline: !textoActual.underline })}>U</button>
            {(['left', 'center', 'right'] as const).map((a) => (
              <button key={a} className={`${boton} text-sm ${textoActual.textAlign === a ? 'bg-blue-100' : ''}`} disabled={!unTexto}
                onClick={() => cambiarTexto({ textAlign: a })}>
                {a === 'left' ? '⇤' : a === 'center' ? '↔' : '⇥'}
              </button>
            ))}
            <label className="flex items-center gap-1 ml-1" title="Fondo del texto">
              Fondo
              <input type="color" disabled={!unTexto} className="w-7 h-7"
                value={(unTexto?.backgroundColor as string) || '#ffffff'}
                onChange={(e) => cambiarTexto({ backgroundColor: e.target.value })} />
            </label>
            {unTexto?.backgroundColor && (
              <button className="text-xs underline" onClick={() => cambiarTexto({ backgroundColor: '' })}>sin fondo</button>
            )}
          </div>
        )}

        {seleccion.length > 0 && (
          <div className="flex items-center gap-1 shrink-0 ml-auto">
            <label className="flex items-center gap-1" title="Transparencia">
              👁
              <input type="range" min={10} max={100} className="w-20"
                value={Math.round((seleccion[0].opacity ?? 1) * 100)}
                onChange={(e) => sobreSeleccion((o) => o.set('opacity', Number(e.target.value) / 100))} />
            </label>
            <button className={`${boton} hover:bg-slate-200`} title="Duplicar" onClick={duplicar}>⧉</button>
            <button className={`${boton} hover:bg-slate-200`} title="Traer al frente" onClick={() => ordenar(true)}>⬆</button>
            <button className={`${boton} hover:bg-slate-200`} title="Enviar atrás" onClick={() => ordenar(false)}>⬇</button>
            <button className={`${boton} text-red-600 hover:bg-red-50`} title="Eliminar (Supr)" onClick={borrarSeleccion}>🗑️</button>
          </div>
        )}

        {herramienta === 'mano' && <span className="text-slate-500">Desliza para moverte por la hoja. Elige otra herramienta para escribir.</span>}
        {herramienta === 'borrador' && <span className="text-slate-500">Toca o arrastra sobre lo que quieras borrar.</span>}
        {herramienta === 'sello' && panel !== 'sellos' && (
          <button className="border rounded-lg px-2 py-1 bg-white" onClick={() => setPanel('sellos')}>
            Sello: {sello.tipo === 'emoji' ? sello.valor : sello.tipo === 'texto' ? sello.valor : 'elemento'} ▾
          </button>
        )}
      </div>

      {/* Panel de sellos y stickers */}
      {panel === 'sellos' && (
        <div className="bg-white border-b shadow-lg p-3 max-h-64 overflow-y-auto z-10">
          <div className="flex justify-between items-center mb-2">
            <b>Toca uno y luego toca la página (puedes poner varios)</b>
            <button className="px-2" onClick={() => setPanel(null)}>✕</button>
          </div>
          <div className="flex flex-wrap gap-1 mb-3">
            {EMOJIS.map((s) => (
              <button key={s.valor} className={`w-11 h-11 text-2xl rounded-lg ${sello === s ? 'bg-blue-100 ring-2 ring-blue-500' : 'hover:bg-slate-100'}`}
                onClick={() => { setSello(s); setPanel(null) }}>
                {s.valor}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {SELLOS_TEXTO.map((s) => s.tipo === 'texto' && (
              <button key={s.valor} onClick={() => { setSello(s); setPanel(null) }}
                className={`px-2 py-1 border-2 rounded-md font-bold text-xs -rotate-3 ${sello === s ? 'ring-2 ring-blue-500' : ''}`}
                style={{ color: s.color, borderColor: s.color }}>
                {s.valor}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {ELEMENTOS.map((s) => (
              <button key={s.etiqueta} onClick={() => { setSello(s); setPanel(null) }}
                className={`px-3 py-1 border rounded-lg ${sello === s ? 'ring-2 ring-blue-500' : ''}`}>
                {s.etiqueta}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Panel de páginas */}
      {panel === 'paginas' && (
        <div className="bg-white border-b shadow-lg p-3 z-10">
          <div className="flex justify-between items-center mb-2">
            <b>Agregar página después de la {pagina}</b>
            <button className="px-2" onClick={() => setPanel(null)}>✕</button>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {PLANTILLAS.map((p) => (
              <button key={p.id} className="border rounded-lg px-3 py-2 hover:bg-blue-50" onClick={() => agregarPagina(p.id)}>
                {p.nombre}
              </button>
            ))}
          </div>
          <button className="text-red-600 border border-red-200 rounded-lg px-3 py-2" disabled={numPaginas < 2} onClick={eliminarPagina}>
            🗑️ Eliminar página {pagina}
          </button>
        </div>
      )}

      {/* La hoja: PDF abajo + lienzo de anotaciones arriba */}
      <div ref={vistaRef} className="flex-1 overflow-auto" style={{ touchAction: 'pan-x pan-y' }}>
        <div className="relative mx-auto my-3 bg-white shadow-xl" style={{ width: tam.w * escala, height: tam.h * escala }}>
          <canvas ref={pdfCanvasRef} className="absolute inset-0 w-full h-full" />
          <div ref={hostRef} className="absolute inset-0" />
        </div>
      </div>
    </div>
  )
}
