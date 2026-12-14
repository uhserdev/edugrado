// ─────────────────────────────────────────────────────────────
// exportar.ts — Descarga las calificaciones como archivo CSV,
// que Excel, Google Sheets y LibreOffice abren directamente.
// ─────────────────────────────────────────────────────────────
import type { Alumno, Nota } from '../db'
import { estadoDe, formatear, textoNota, type DatosGrupo, type ResultadoAlumno } from './calculo'

// Encierra cada celda entre comillas para que comas y acentos no rompan el archivo
function celda(v: string | number): string {
  return `"${String(v).replaceAll('"', '""')}"`
}

function descargar(nombre: string, filas: (string | number)[][]) {
  const texto = filas.map((f) => f.map(celda).join(',')).join('\r\n')
  // "\uFEFF" (BOM) le avisa a Excel que el archivo usa acentos UTF-8 (á, ñ…)
  const blob = new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre.replace(/[\\/:*?"<>|]/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const estadoTexto = { reprobado: 'Reprobado', riesgo: 'En riesgo', bien: 'Aprobado' }

// Concentrado: una fila por alumno con cada periodo y el final
export function exportarConcentrado(
  grupo: string,
  alumnos: Alumno[],
  d: DatosGrupo,
  res: Map<number, ResultadoAlumno>,
) {
  const cfg = d.cfg
  const filas: (string | number)[][] = [
    ['#', 'Alumno', ...d.periodos.map((p) => p.nombre), 'Final', 'Estado', 'Asistencia %'],
  ]
  alumnos.forEach((a, i) => {
    const r = res.get(a.id)
    if (!r) return
    const e = estadoDe(r.final.valor, cfg)
    filas.push([
      i + 1,
      a.nombre,
      ...d.periodos.map((p) => formatear(r.periodos.get(p.id)?.valor, cfg)),
      formatear(r.final.valor, cfg),
      e ? estadoTexto[e] : '',
      r.asistencia.pct == null ? '' : Math.round(r.asistencia.pct * 100),
    ])
  })
  descargar(`Calificaciones ${grupo}.csv`, filas)
}

// Detalle de un periodo: cada actividad, cada criterio y la calificación
export function exportarPeriodo(
  grupo: string,
  periodoId: number,
  alumnos: Alumno[],
  d: DatosGrupo,
  res: Map<number, ResultadoAlumno>,
) {
  const cfg = d.cfg
  const periodo = d.periodos.find((p) => p.id === periodoId)
  const acts = d.actividades.filter((a) => a.periodoId === periodoId)
  const notas = new Map<string, Nota>()
  for (const n of d.notas) notas.set(`${n.actividadId}-${n.alumnoId}`, n)
  const crit = new Map(d.criterios.map((c) => [c.id, c.nombre]))

  const filas: (string | number)[][] = [
    [
      '#',
      'Alumno',
      ...acts.map((a) => `${a.nombre} (${crit.get(a.criterioId)}, /${a.max})`),
      ...d.criterios.map((c) => `${c.nombre} ${c.peso}% (logro %)`),
      periodo?.nombre ?? 'Periodo',
    ],
  ]
  alumnos.forEach((al, i) => {
    const r = res.get(al.id)?.periodos.get(periodoId)
    filas.push([
      i + 1,
      al.nombre,
      ...acts.map((a) => textoNota(notas.get(`${a.id}-${al.id}`))),
      ...d.criterios.map((c) => {
        const pct = r?.desglose.find((x) => x.criterio.id === c.id)?.pct
        return pct == null ? '' : Math.round(pct * 100)
      }),
      formatear(r?.valor, cfg),
    ])
  })
  descargar(`${grupo} - ${periodo?.nombre ?? 'periodo'}.csv`, filas)
}
