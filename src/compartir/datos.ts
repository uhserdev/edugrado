// ─────────────────────────────────────────────────────────────
// compartir/datos.ts — Guardar en TU app lo que recibiste (etapa 25)
// y entregar el archivo cuando compartes.
// Lo que se agrega aquí también se sube a tu cuenta solo: las tres
// tablas ya están en TABLAS_SINC (nube/registro.ts).
// ─────────────────────────────────────────────────────────────
import { db, hoy, type Planeacion, type PlantillaAviso } from '../db'
import { entregarArchivo } from '../archivos'
import { sumarDias } from '../inicio/resumen'
import { planeacionVacia } from '../planeaciones/calculo'
import { firmaPlantilla, firmaRubrica, nombreLibre, resumenPaquete, type Paquete } from './paquete'

// Descarga (o comparte, en el teléfono) el paquete como archivo .json
export async function entregarPaquete(p: Paquete) {
  const blob = new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' })
  await entregarArchivo(blob, `EduGrado ${resumenPaquete(p)}.json`)
}

// Firmas de lo que YA tienes, para marcar "ya la tienes" al recibir
export async function firmasExistentes() {
  const [rubricas, plantillas] = await Promise.all([db.rubricas.toArray(), db.plantillasAviso.toArray()])
  return {
    rubricas: new Set(rubricas.map(firmaRubrica)),
    plantillas: new Set(plantillas.map(firmaPlantilla)),
  }
}

export interface OpcionesImportar {
  rubricas: number[] // posiciones elegidas dentro del paquete
  plantillas: number[]
  planeaciones: number[]
  lunes: string // semana donde se pegan las planeaciones
  grupoId?: number // grupo para las planeaciones (opcional)
}

// Agrega lo elegido. Todo en UNA transacción: o entra todo, o nada.
export async function importarPaquete(p: Paquete, o: OpcionesImportar) {
  const creada = hoy()
  let r = 0
  let t = 0
  let pl = 0
  await db.transaction('rw', db.rubricas, db.plantillasAviso, db.planeaciones, async () => {
    const usadosR = new Set((await db.rubricas.toArray()).map((x) => x.nombre.trim().toLowerCase()))
    for (const i of o.rubricas) {
      const rub = p.rubricas[i]
      if (!rub) continue
      const nombre = nombreLibre(rub.nombre, usadosR, p.de)
      usadosR.add(nombre.toLowerCase())
      await db.rubricas.add({ ...structuredClone(rub), nombre, creada })
      r++
    }

    const usadosT = new Set((await db.plantillasAviso.toArray()).map((x) => x.nombre.trim().toLowerCase()))
    for (const i of o.plantillas) {
      const pla = p.plantillas[i]
      if (!pla) continue
      const nombre = nombreLibre(pla.nombre, usadosT, p.de)
      usadosT.add(nombre.toLowerCase())
      await db.plantillasAviso.add({ ...pla, nombre } as PlantillaAviso)
      t++
    }

    for (const i of o.planeaciones) {
      const plan = p.planeaciones[i]
      if (!plan) continue
      const { dia, ...contenido } = plan
      // Se pegan como planeaciones normales. Si eliges grupo y la materia
      // coincide con tu horario, se acomodan solas en su clase (etapa 22).
      const nueva = planeacionVacia({ ...contenido, fecha: sumarDias(o.lunes, dia), grupoId: o.grupoId })
      await db.planeaciones.add(nueva as Planeacion)
      pl++
    }
  })
  return { rubricas: r, plantillas: t, planeaciones: pl }
}
