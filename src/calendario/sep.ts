// ─────────────────────────────────────────────────────────────
// calendario/sep.ts — El calendario escolar oficial de la SEP para
// educación básica (preescolar, primaria y secundaria), listo para
// precargar con un botón. Etapa 33.
//
// Fuente: Acuerdo 07/07/26 publicado en el Diario Oficial de la
// Federación el 15 de julio de 2026 (inicio 31 ago 2026, fin 9 jul 2027,
// 185 días de clase). Las fechas de cada día sin clase vienen de la
// imagen del calendario oficial, como la publicaron Proceso e Infobae.
// Comprobación: con estas fechas salen exactamente 185 días de clase.
//
// Cada estado puede agregar días propios (ej. una fiesta local): eso
// lo agregas tú en la pantalla del calendario.
//
// Para el ciclo que sigue: agrega aquí otra lista igual con sus fechas.
// ─────────────────────────────────────────────────────────────
import type { EventoCalendario } from '../db'

type Nuevo = Omit<EventoCalendario, 'id'>

// Atajo para escribir menos: un día o un rango
const ev = (tipo: Nuevo['tipo'], nombre: string, inicio: string, fin = inicio): Nuevo => ({ tipo, nombre, inicio, fin, sep: 1 })

export interface CalendarioOficial {
  ciclo: string // "2026-2027"
  nombre: string
  fuente: string
  eventos: Nuevo[]
}

export const SEP_2026_2027: CalendarioOficial = {
  ciclo: '2026-2027',
  nombre: 'SEP 2026-2027 · Educación básica',
  fuente: 'Acuerdo 07/07/26, DOF 15-jul-2026',
  eventos: [
    ev('ciclo', 'Ciclo escolar 2026-2027', '2026-08-31', '2027-07-09'),
    // Consejo Técnico Escolar: fase intensiva (antes de empezar) y 8 sesiones ordinarias (viernes)
    ev('cte', 'Consejo Técnico Escolar (fase intensiva)', '2026-08-24', '2026-08-28'),
    ev('cte', 'Consejo Técnico Escolar', '2026-09-25'),
    ev('cte', 'Consejo Técnico Escolar', '2026-10-30'),
    ev('cte', 'Consejo Técnico Escolar', '2026-11-27'),
    ev('cte', 'Consejo Técnico Escolar', '2027-01-29'),
    ev('cte', 'Consejo Técnico Escolar', '2027-02-26'),
    ev('cte', 'Consejo Técnico Escolar', '2027-04-30'),
    ev('cte', 'Consejo Técnico Escolar', '2027-05-28'),
    ev('cte', 'Consejo Técnico Escolar', '2027-06-25'),
    // Suspensión de labores docentes (fechas cívicas)
    ev('festivo', 'Día de la Independencia', '2026-09-16'),
    ev('festivo', 'Día de Muertos', '2026-11-02'),
    ev('festivo', 'Aniversario de la Revolución Mexicana', '2026-11-16'),
    ev('festivo', 'Día de Reyes', '2027-01-06'),
    ev('festivo', 'Día de la Constitución', '2027-02-01'),
    ev('festivo', 'Natalicio de Benito Juárez', '2027-03-15'),
    ev('festivo', 'Batalla de Puebla', '2027-05-05'),
    // Registro de calificaciones: los docentes trabajan, sin alumnos
    ev('descarga', 'Registro de calificaciones', '2026-11-13'),
    ev('descarga', 'Registro de calificaciones', '2027-03-05'),
    ev('descarga', 'Registro de calificaciones', '2027-07-02'),
    // Vacaciones
    ev('vacaciones', 'Vacaciones de invierno', '2026-12-21', '2027-01-05'),
    ev('vacaciones', 'Vacaciones de primavera (Semana Santa)', '2027-03-22', '2027-04-02'),
  ],
}

// Los calendarios que la app sabe precargar (el más nuevo primero)
export const CALENDARIOS_OFICIALES: CalendarioOficial[] = [SEP_2026_2027]
