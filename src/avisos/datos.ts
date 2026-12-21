// ─────────────────────────────────────────────────────────────
// avisos/datos.ts — Lee y guarda todo lo de los avisos (etapa 23):
// contactos de tutores, historial y plantillas propias.
// Las tres tablas están en TABLAS_SINC (nube/registro.ts), así que
// se sincronizan solas con tu cuenta, igual que lo demás.
// ─────────────────────────────────────────────────────────────
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, horaActual, type Aviso, type Asistencia, type Contacto, type PlantillaAviso, type Tutor } from '../db'
import { useCalif } from '../calificaciones/datos'
import { entregarArchivo, crearCsv } from '../archivos'
import { leerEncabezado } from '../reportes/encabezado'
import { infoAlumno, nombreTutor, type FilaImportada, type InfoAlumno } from './calculo'
import { PLANTILLAS, type Plantilla } from './plantillas'

// Todo lo que necesitan las pantallas de avisos de un grupo
export function useAvisos(grupoId: number) {
  const calif = useCalif(grupoId) // reusamos el motor de calificaciones
  const asistencias = useLiveQuery(() => db.asistencias.where('grupoId').equals(grupoId).toArray(), [grupoId])
  const contactos = useLiveQuery(() => db.contactos.where('grupoId').equals(grupoId).toArray(), [grupoId])
  const historial = useLiveQuery(
    async () => (await db.avisos.where('grupoId').equals(grupoId).toArray()).sort(masNuevoPrimero),
    [grupoId],
  )
  const propias = useLiveQuery(() => db.plantillasAviso.toArray())
  const diario = useLiveQuery(() => db.diario.where('grupoId').equals(grupoId).toArray(), [grupoId]) // etapa 29

  const infos = useMemo((): InfoAlumno[] => {
    if (!asistencias || !contactos || !diario) return []
    const porAlumno = new Map<number, Asistencia[]>()
    for (const a of asistencias) porAlumno.set(a.alumnoId, [...(porAlumno.get(a.alumnoId) ?? []), a])
    const contacto = new Map(contactos.map((c) => [c.alumnoId, c]))
    const fecha = hoy()
    return calif.alumnos.map((al) =>
      infoAlumno(
        al,
        contacto.get(al.id),
        porAlumno.get(al.id) ?? [],
        calif.datos ?? null,
        calif.resultados?.get(al.id),
        diario.filter((e) => e.alumnoId === al.id),
        fecha,
      ),
    )
  }, [calif.alumnos, calif.datos, calif.resultados, asistencias, contactos, diario])

  // Las de fábrica primero, luego las tuyas
  const plantillas: Plantilla[] = [
    ...PLANTILLAS,
    ...(propias ?? []).map((p) => ({
      id: `propia-${p.id}`,
      nombre: p.nombre,
      icono: '⭐',
      asunto: p.asunto,
      texto: p.texto,
      sugerir: 'todos' as const,
      propia: p.id,
    })),
  ]

  const cargando = calif.cargando || !asistencias || !contactos || !historial || !diario
  return {
    cargando,
    grupo: calif.grupo,
    conCalif: !!calif.datos, // ¿el grupo tiene calificaciones configuradas?
    infos,
    contactos: new Map((contactos ?? []).map((c) => [c.alumnoId, c])),
    historial: historial ?? [],
    plantillas,
  }
}

const masNuevoPrimero = (a: Aviso, b: Aviso) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora) || b.id - a.id

// ── Contactos ────────────────────────────────────────────────

export const tutorVacio = (): Tutor => ({ nombre: '', parentesco: '', telefono: '', correo: '' })

export async function guardarContacto(alumnoId: number, grupoId: number, tutores: Tutor[]) {
  const limpios = tutores
    .map((t) => ({ nombre: t.nombre.trim(), parentesco: t.parentesco.trim(), telefono: t.telefono.trim(), correo: t.correo.trim() }))
    .filter((t) => t.nombre || t.telefono || t.correo)
  if (limpios.length === 0) await db.contactos.delete(alumnoId)
  else await db.contactos.put({ alumnoId, grupoId, tutores: limpios })
}

// Lo que pegaste de Excel: el tutor importado reemplaza al 1º si tenía
// el mismo nombre (o si no había ninguno); si no, se agrega como 2º.
export async function importarContactos(filas: FilaImportada[], grupoId: number) {
  await db.transaction('rw', db.contactos, async () => {
    for (const { alumno, tutor } of filas) {
      const actual: Contacto | undefined = await db.contactos.get(alumno.id)
      const tutores = [...(actual?.tutores ?? [])]
      const i = tutores.findIndex((t) => t.nombre.toLowerCase() === tutor.nombre.toLowerCase())
      if (i >= 0) tutores[i] = { ...tutores[i], ...sinVacios(tutor) }
      else if (tutores.length < 2) tutores.push(tutor)
      else tutores[0] = tutor
      await db.contactos.put({ alumnoId: alumno.id, grupoId, tutores })
    }
  })
}

const sinVacios = (t: Tutor) => Object.fromEntries(Object.entries(t).filter(([, v]) => v)) as Partial<Tutor>

// ── Historial ────────────────────────────────────────────────

export type AvisoNuevo = Omit<Aviso, 'id' | 'fecha' | 'hora'>

export async function registrarAvisos(avisos: AvisoNuevo[]) {
  const fecha = hoy()
  const hora = horaActual()
  await db.avisos.bulkAdd(avisos.map((a) => ({ ...a, fecha, hora })) as Aviso[])
}

export const paraTexto = (t: Tutor | undefined) => nombreTutor(t) || 'Padre, madre o tutor'

export async function borrarAviso(id: number) {
  await db.avisos.delete(id)
}

// La bitácora de avisos en Excel (útil para dirección o para un expediente)
export async function exportarHistorial(avisos: Aviso[], nombres: Map<number, string>, grupo: string) {
  const medio = { whatsapp: 'WhatsApp', correo: 'Correo', impreso: 'Impreso', copiado: 'Copiado' }
  const filas: (string | number)[][] = [['Fecha', 'Hora', 'Alumno', 'Para', 'Medio', 'Asunto', 'Mensaje']]
  for (const a of avisos)
    filas.push([a.fecha, a.hora, nombres.get(a.alumnoId) ?? '(alumno borrado)', a.para, medio[a.medio], a.asunto, a.texto])
  await entregarArchivo(crearCsv(filas), `Avisos ${grupo} ${hoy()}.csv`)
}

// ── Plantillas propias ───────────────────────────────────────

export async function guardarPlantilla(nombre: string, asunto: string, texto: string): Promise<number> {
  return db.plantillasAviso.add({ nombre, asunto, texto } as PlantillaAviso)
}

export async function borrarPlantilla(id: number) {
  await db.plantillasAviso.delete(id)
}

// ── PDF para imprimir (con talón de "enterado") ──────────────

export interface AvisoImpreso {
  alumno: string
  para: string
  asunto: string
  texto: string
}

export async function descargarAvisosPdf(avisos: AvisoImpreso[], grupo: string) {
  if (avisos.length === 0) return
  const { crearPdfAvisos } = await import('../reportes/aviso') // pdf-lib se carga solo aquí
  const blob = await crearPdfAvisos(avisos, grupo, leerEncabezado())
  const nombre = avisos.length === 1 ? `Aviso ${avisos[0].alumno}` : `Avisos ${grupo}`
  await entregarArchivo(blob, `${nombre}.pdf`)
}

// ── Clave de país para WhatsApp ──────────────────────────────
// Es un solo dato de este aparato, así que va en localStorage (como el encabezado).
const CLAVE_LADA = 'edugrado.lada'
export const leerLada = () => localStorage.getItem(CLAVE_LADA) || '52' // 52 = México
export const guardarLada = (l: string) => localStorage.setItem(CLAVE_LADA, l.replace(/\D/g, '') || '52')
