// ─────────────────────────────────────────────────────────────
// rubrica.ts — Dibuja una RÚBRICA en PDF (hoja carta horizontal).
//   · Sin alumnos → rúbrica en blanco para imprimir o compartir.
//   · Con alumnos → una hoja por alumno con su nivel marcado en
//     cada criterio, su resultado y el comentario del docente.
// ─────────────────────────────────────────────────────────────
import { PDFDocument } from 'pdf-lib'
import type { Actividad, Alumno, EvalRubrica, Rubrica } from '../db'
import { calcularRubrica, maxPuntos, notaDesdePct } from '../rubricas/calculo'
import { leerEncabezado } from './encabezado'
import { C, CARTA, Hoja, MARGEN, aBlobPdf, fuentesBasicas } from './hoja'

const HORIZONTAL = { w: CARTA.h, h: CARTA.w } // 792 × 612

export interface HojaEvaluada {
  alumno: Alumno
  evaluacion: EvalRubrica
}

export async function crearPdfRubrica(
  r: Rubrica,
  evaluados: HojaEvaluada[],
  contexto?: { actividad: Actividad; grupo: string },
): Promise<Blob> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Rúbrica ${r.nombre}`)
  doc.setCreator('EduGrado')
  const f = await fuentesBasicas(doc)
  if (evaluados.length === 0) dibujar(new Hoja(doc, f, HORIZONTAL), r)
  for (const e of evaluados) dibujar(new Hoja(doc, f, HORIZONTAL), r, e, contexto)
  Hoja.numerar(doc, f, `EduGrado · Rúbrica ${r.nombre}`)
  return aBlobPdf(doc)
}

// Quita ceros sobrantes: 7.50 → "7.5", 8.00 → "8"
const num = (n: number) => String(Math.round(n * 100) / 100)

function dibujar(h: Hoja, r: Rubrica, ev?: HojaEvaluada, ctx?: { actividad: Actividad; grupo: string }) {
  const W = h.anchoUtil
  const der = MARGEN + W
  const enc = leerEncabezado()

  // ── 1. Encabezado ──
  h.rect(0, 0, h.tam.w, 6, C.azul)
  h.y = 34
  if (enc.escuela) h.texto(enc.escuela, MARGEN, h.y, { tam: 9, color: C.gris, ancho: W - 160 })
  if (enc.ciclo) h.texto(`Ciclo ${enc.ciclo}`, der - 160, h.y, { tam: 9, color: C.gris, ancho: 160, alinear: 'der' })
  h.y += 20
  h.texto(`RÚBRICA: ${r.nombre.toUpperCase()}`, MARGEN, h.y, { tam: 14, negrita: true, color: C.azul, ancho: W })
  if (r.descripcion.trim()) {
    h.y += 2
    h.parrafo(r.descripcion, { tam: 9, color: C.gris })
  }

  if (ev && ctx) {
    h.y += 16
    const col = W / 3
    h.texto('Alumno(a):', MARGEN, h.y, { tam: 8, color: C.gris })
    h.texto(ev.alumno.nombre, MARGEN + 48, h.y, { tam: 10, negrita: true, ancho: col + 40 })
    h.texto('Actividad:', MARGEN + col + 100, h.y, { tam: 8, color: C.gris })
    h.texto(ctx.actividad.nombre, MARGEN + col + 142, h.y, { tam: 10, ancho: col - 60 })
    h.texto('Grupo:', der - 120, h.y, { tam: 8, color: C.gris })
    h.texto(ctx.grupo, der - 90, h.y, { tam: 10, ancho: 90 })
  } else {
    // En blanco: renglón para escribir el nombre a mano
    h.y += 22
    h.texto('Nombre:', MARGEN, h.y, { tam: 9, color: C.gris })
    h.linea(MARGEN + 42, h.y + 2, MARGEN + W * 0.6, h.y + 2, C.texto, 0.6)
    h.texto('Fecha:', MARGEN + W * 0.65, h.y, { tam: 9, color: C.gris })
    h.linea(MARGEN + W * 0.65 + 32, h.y + 2, der, h.y + 2, C.texto, 0.6)
  }
  h.y += 12

  // ── 2. La tabla: criterios × niveles ──
  const conLogro = ev != null
  const anchoCrit = 150
  const anchoLogro = conLogro ? 46 : 0
  const anchoNivel = (W - anchoCrit - anchoLogro) / Math.max(r.niveles.length, 1)
  const maximo = maxPuntos(r)
  const elegido = ev?.evaluacion.elecciones ?? {}
  const TAM = 8
  const RENGLON = TAM + 2.5
  const PAD = 5

  const encabezadoTabla = () => {
    const alto = 30
    h.rect(MARGEN, h.y, W, alto, C.fondo, C.linea)
    h.texto('Criterio', MARGEN + PAD, h.y + 18, { tam: 9, negrita: true })
    r.niveles.forEach((n, i) => {
      const x = MARGEN + anchoCrit + i * anchoNivel
      h.linea(x, h.y, x, h.y + alto)
      h.texto(n.nombre, x + 2, h.y + 13, { tam: 9, negrita: true, ancho: anchoNivel - 4, alinear: 'centro' })
      h.texto(`${num(n.puntos)} ${n.puntos === 1 ? 'punto' : 'puntos'}`, x + 2, h.y + 24, {
        tam: 7,
        color: C.gris,
        ancho: anchoNivel - 4,
        alinear: 'centro',
      })
    })
    if (conLogro) {
      const x = der - anchoLogro
      h.linea(x, h.y, x, h.y + alto)
      h.texto('Logro', x, h.y + 18, { tam: 9, negrita: true, ancho: anchoLogro, alinear: 'centro' })
    }
    h.y += alto
  }

  encabezadoTabla()
  for (const c of r.criterios) {
    // Primero medimos: el renglón mide lo que la celda más larga
    const nombre = h.partir(c.nombre, anchoCrit - PAD * 2, 9)
    const celdas = r.niveles.map((n) => h.partir(c.descripciones[n.id] ?? '', anchoNivel - PAD * 2, TAM))
    const lineas = Math.max(nombre.length + 1, ...celdas.map((l) => l.length), 1)
    const alto = lineas * RENGLON + PAD * 2

    if (h.y + alto > h.tam.h - MARGEN - 10) {
      h.nuevaPagina()
      encabezadoTabla()
    }

    nombre.forEach((t, i) => h.texto(t, MARGEN + PAD, h.y + PAD + (i + 1) * RENGLON, { tam: 9, negrita: true }))
    h.texto(`Peso ${num(c.peso)} %`, MARGEN + PAD, h.y + PAD + (nombre.length + 1) * RENGLON, { tam: 7, color: C.gris })

    r.niveles.forEach((n, i) => {
      const x = MARGEN + anchoCrit + i * anchoNivel
      const marcado = elegido[c.id] === n.id
      if (marcado) h.rect(x, h.y, anchoNivel, alto, C.fondoVerde, C.verde)
      h.linea(x, h.y, x, h.y + alto)
      celdas[i].forEach((t, j) =>
        h.texto(t, x + PAD, h.y + PAD + (j + 1) * RENGLON, { tam: TAM, negrita: marcado, color: marcado ? C.verde : C.texto }),
      )
      if (marcado && celdas[i].length === 0)
        h.texto('X', x, h.y + alto / 2 + 4, { tam: 12, negrita: true, color: C.verde, ancho: anchoNivel, alinear: 'centro' })
    })

    if (conLogro) {
      const x = der - anchoLogro
      h.linea(x, h.y, x, h.y + alto)
      const n = r.niveles.find((nv) => nv.id === elegido[c.id])
      h.texto(n ? `${num(n.puntos)}/${num(maximo)}` : '—', x, h.y + alto / 2 + 3, {
        tam: 9,
        negrita: true,
        ancho: anchoLogro,
        alinear: 'centro',
      })
    }
    h.rect(MARGEN, h.y, W, alto, undefined, C.linea)
    h.y += alto
  }

  // ── 3. Resultado y comentario ──
  if (ev && ctx) {
    const res = calcularRubrica(r, ev.evaluacion.elecciones)
    h.asegurar(60)
    h.y += 20
    const texto =
      res.pct == null
        ? 'Sin evaluar'
        : `Logro: ${Math.round(res.pct * 100)} %   ·   Calificación: ${num(notaDesdePct(res.pct, ctx.actividad.max))} de ${num(ctx.actividad.max)}`
    h.texto(texto, MARGEN, h.y, { tam: 12, negrita: true, color: C.azul })
    if (!res.completo)
      h.texto(`(faltan ${res.total - res.evaluados} criterio(s) por evaluar)`, MARGEN + 380, h.y, { tam: 8, color: C.ambar })
    if (ev.evaluacion.comentario) {
      h.y += 20
      h.texto('Comentario del docente:', MARGEN, h.y, { tam: 8, color: C.gris })
      h.y += 2
      h.parrafo(ev.evaluacion.comentario, { tam: 10 })
    }
  } else {
    h.asegurar(40)
    h.y += 24
    h.texto('Calificación: ______________', MARGEN, h.y, { tam: 11, negrita: true })
    h.texto(`(puntos obtenidos ÷ ${num(maximo)} × peso de cada criterio)`, MARGEN + 190, h.y, { tam: 8, color: C.gris })
  }
}
