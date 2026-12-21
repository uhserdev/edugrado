// ─────────────────────────────────────────────────────────────
// avisar — Función de Supabase (Edge Function) · Etapa 24
//
// Vive en los servidores de Supabase, no en tu teléfono. Hace dos cosas:
//
//   1) Cada minuto la "despierta" un reloj de Supabase (Cron). Entonces
//      revisa los recordatorios y el horario de cada docente (los mismos
//      datos que sube la sincronización a la tabla "registros") y, si algo
//      toca ahora, manda una notificación "push" a sus aparatos.
//      Etapa 26: también avisa "te falta pasar lista" si una clase ya
//      empezó y su grupo no tiene asistencia de hoy.
//      Etapa 33: en un día sin clase de tu calendario escolar (vacaciones,
//      festivo, Consejo Técnico…) NO avisa de clases ni de listas.
//
//   2) La app la llama para: pedir la clave pública, guardar o quitar este
//      aparato, cambiar las preferencias y mandar una notificación de prueba.
//
// Cómo se publica: docs/PASOS.md, etapa 24 (se pega en el editor de Supabase).
// Necesita 3 "secretos": VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y VAPID_SUBJECT.
// ─────────────────────────────────────────────────────────────
import { withSupabase } from 'npm:@supabase/server@1'
import * as webpush from 'npm:web-push@4'

// ── Tipos ────────────────────────────────────────────────────

// Un aparato que aceptó notificaciones (una fila de suscripciones_push)
export interface Suscripcion {
  endpoint: string // la "dirección" del aparato en el servicio de push
  user_id: string
  p256dh: string // llaves para cifrar el mensaje (solo ese aparato lo lee)
  auth: string
  zona: string // zona horaria del aparato, ej. "America/Mexico_City"
  recordatorios: boolean // avisar a la hora de cada recordatorio
  clases_min: number | null // minutos antes de cada clase (null = no avisar)
  resumen: string | null // hora del resumen del día, ej. "07:00" (null = no)
  // Etapa 26: "te falta pasar lista". Minutos DESPUÉS de que empieza la
  // clase (10, 20…); -1 = al terminar la clase; null = no avisar.
  lista_min?: number | null
}

// Lo mínimo que necesitamos de los registros de la app (ver src/db.ts)
export interface Rec {
  id: number
  texto: string
  fecha: string // "2026-12-21"
  hora?: string // "10:30"
  hecho: 0 | 1
}
export interface Cla {
  id: number
  dia: number // 1 = lunes … 6 = sábado
  inicio: string // "08:00"
  fin: string
  titulo: string
  aula?: string
  grupoId?: number // etapa 26: para saber si ya pasaste lista
}
export interface Gru {
  id: number
  nombre: string
}
// Etapa 33: un evento del calendario escolar (ver src/db.ts → EventoCalendario)
export interface Cal {
  tipo: string // 'ciclo' | 'vacaciones' | 'festivo' | 'cte' | 'descarga' | 'suspension' | 'otro'
  nombre: string
  inicio: string // "2026-12-21"
  fin: string
}

// Una notificación lista para enviar
export interface Aviso {
  clave: string // para no mandarla dos veces (tabla push_enviados)
  titulo: string
  cuerpo: string
  tag: string // mismo tag = el sistema reemplaza en vez de duplicar
  url?: string // etapa 26: qué abrir al tocarla (por omisión, "/")
}

// ── Parte 1: cálculo (funciones puras, fáciles de probar) ───

// Si el reloj de Supabase se atrasa unos minutos, aún avisamos.
// Pasado este margen, ya no (sería un aviso viejo).
export const MARGEN_MIN = 15

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// "¿Qué fecha y hora es AHORA en la zona del docente?"
// El servidor vive en UTC; el docente, por ejemplo, en Ciudad de México.
export function horaLocal(ahora: Date, zona: string) {
  let partes: Intl.DateTimeFormatPart[]
  try {
    partes = new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    }).formatToParts(ahora)
  } catch {
    return horaLocal(ahora, 'America/Mexico_City') // zona desconocida
  }
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? ''
  const dias = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return {
    fecha: `${p('year')}-${p('month')}-${p('day')}`,
    hora: `${p('hour')}:${p('minute')}`,
    min: Number(p('hour')) * 60 + Number(p('minute')),
    dia: dias.indexOf(p('weekday')) + 1, // 1 = lunes … 7 = domingo
  }
}

// Etapa 33: ¿esta fecha es día sin clase? Devuelve el nombre o null.
// Es la misma regla de la app (src/calendario/calculo.ts → diaLibre):
// dentro de un evento, o fuera de todos los ciclos (si capturaste alguno).
export function diaSinClase(fecha: string, cal: Cal[]): string | null {
  const libre = cal.find((e) => e.tipo !== 'ciclo' && fecha >= e.inicio && fecha <= e.fin)
  if (libre) return libre.nombre
  const ciclos = cal.filter((e) => e.tipo === 'ciclo')
  if (ciclos.length && !ciclos.some((c) => fecha >= c.inicio && fecha <= c.fin)) return 'Fuera del ciclo escolar'
  return null
}

// ¿Este momento (en minutos del día) "ya llegó, pero hace poco"?
const toca = (momento: number, ahora: number) => momento <= ahora && ahora - momento < MARGEN_MIN

// Etapa 26: ¿en qué minuto del día toca el aviso de lista de esta clase?
export function momentoLista(c: Cla, listaMin: number): number {
  return listaMin < 0 ? minutos(c.fin) : minutos(c.inicio) + listaMin
}

// Etapa 26: si a este aparato le podría tocar un aviso de lista AHORA,
// devuelve la fecha local (para buscar las asistencias de ese día).
// Así solo leemos asistencias cuando de verdad hace falta.
export function fechaParaLista(s: Suscripcion, clases: Cla[], ahora: Date, cal: Cal[] = []): string | null {
  if (s.lista_min == null) return null
  const t = horaLocal(ahora, s.zona)
  if (diaSinClase(t.fecha, cal)) return null // etapa 33: hoy no hay clases
  const hay = clases.some((c) => c.dia === t.dia && c.grupoId != null && toca(momentoLista(c, s.lista_min!), t.min))
  return hay ? t.fecha : null
}

// El corazón: qué notificaciones le tocan a UN aparato en este minuto.
// Etapa 26: "conLista" = ids de los grupos que YA tienen asistencia hoy;
// "grupos" = para poner el nombre del grupo en el aviso.
export function avisosQueTocan(
  s: Suscripcion,
  recs: Rec[],
  clases: Cla[],
  ahora: Date,
  conLista: Set<number> = new Set(),
  grupos: Gru[] = [],
  cal: Cal[] = [], // etapa 33: el calendario escolar
): Aviso[] {
  const t = horaLocal(ahora, s.zona)
  const avisos: Aviso[] = []
  const deHoy = recs.filter((r) => !r.hecho && r.fecha === t.fecha)
  // Etapa 33: en un día sin clase, hacemos como si no hubiera clases hoy
  // (los recordatorios sí se avisan: son tuyos, no de la escuela)
  const sinClase = diaSinClase(t.fecha, cal)
  const clasesHoy = sinClase ? [] : clases.filter((c) => c.dia === t.dia).sort((a, b) => a.inicio.localeCompare(b.inicio))

  // a) Recordatorios con hora: justo a su hora
  if (s.recordatorios) {
    for (const r of deHoy) {
      if (r.hora && toca(minutos(r.hora), t.min)) {
        avisos.push({
          clave: `r:${r.id}:${r.fecha} ${r.hora}`, // si cambias la hora, vuelve a avisar
          titulo: '⏰ Recordatorio',
          cuerpo: `${r.hora} · ${r.texto}`,
          tag: `r-${r.id}`,
        })
      }
    }
  }

  // b) Clases: X minutos antes de que empiecen
  if (s.clases_min !== null && s.clases_min >= 0) {
    for (const c of clasesHoy) {
      if (toca(minutos(c.inicio) - s.clases_min, t.min)) {
        avisos.push({
          clave: `c:${c.id}:${t.fecha}`,
          titulo: s.clases_min > 0 ? `📚 ${c.titulo} en ${s.clases_min} min` : `📚 ${c.titulo} ahora`,
          cuerpo: `${c.inicio}–${c.fin}${c.aula ? ` · ${c.aula}` : ''}`,
          tag: `c-${c.id}`,
        })
      }
    }
  }

  // c) Etapa 26: te falta pasar lista. Solo clases ligadas a un grupo.
  if (s.lista_min != null) {
    for (const c of clasesHoy) {
      if (c.grupoId == null || conLista.has(c.grupoId)) continue
      if (!toca(momentoLista(c, s.lista_min), t.min)) continue
      const grupo = grupos.find((g) => g.id === c.grupoId)?.nombre ?? c.titulo
      avisos.push({
        clave: `l:${c.id}:${t.fecha}`, // una vez por clase y por día
        titulo: `📋 Te falta pasar lista: ${grupo}`,
        cuerpo: `${c.titulo} · ${c.inicio}–${c.fin}. Toca aquí para pasarla.`,
        tag: `l-${c.grupoId}`, // dos clases del mismo grupo = un solo aviso en pantalla
        url: `/?lista=${c.grupoId}`, // abre la app directo en "Pasar lista"
      })
    }
  }

  // d) Resumen del día, a la hora elegida (una vez al día)
  // Etapa 33: en día sin clase, el resumen solo sale si hay recordatorios, y lo dice
  if (s.resumen && toca(minutos(s.resumen), t.min) && (deHoy.length || clasesHoy.length)) {
    const lineas: string[] = []
    if (sinClase) lineas.push(`Hoy no hay clases: ${sinClase}`)
    if (clasesHoy.length) lineas.push(`${clasesHoy.length} clase(s), la primera a las ${clasesHoy[0].inicio}`)
    const ordenados = [...deHoy].sort((a, b) => (a.hora ?? '').localeCompare(b.hora ?? ''))
    for (const r of ordenados.slice(0, 4)) lineas.push(`• ${r.hora ? r.hora + ' ' : ''}${r.texto}`)
    if (ordenados.length > 4) lineas.push(`… y ${ordenados.length - 4} más`)
    avisos.push({ clave: `d:${t.fecha}`, titulo: '🏠 Tu día en EduGrado', cuerpo: lineas.join('\n'), tag: 'resumen' })
  }

  return avisos
}

// ── Parte 2: enviar con Web Push ─────────────────────────────

function prepararVapid() {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  // Apple exige un contacto real: "mailto:tu@correo.com" o una página https
  const sujeto = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:sin-correo@example.com'
  if (!pub || !priv) throw new Error('Faltan los secretos VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY')
  webpush.setVapidDetails(sujeto, pub, priv)
  return pub
}

// Devuelve 'ok', 'vencida' (el aparato ya no existe: hay que borrarla) o el error
export async function enviar(s: Suscripcion, a: Aviso): Promise<string> {
  try {
    await webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      JSON.stringify({ titulo: a.titulo, cuerpo: a.cuerpo, tag: a.tag, url: a.url ?? '/' }),
      { TTL: 60 * 30, urgency: 'high' }, // si el teléfono está apagado, guardarla 30 min
    )
    return 'ok'
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode
    if (codigo === 404 || codigo === 410) return 'vencida'
    return `error ${codigo ?? ''} ${(e as Error).message}`
  }
}

// ── Parte 3: la revisión de cada minuto ──────────────────────

// "admin" es el cliente de Supabase con permiso total (se salta RLS).
// deno-lint-ignore no-explicit-any
type Admin = any

async function datosDe(admin: Admin, userId: string) {
  const { data, error } = await admin
    .from('registros')
    .select('tabla, datos')
    .eq('user_id', userId)
    .eq('borrado', false)
    .in('tabla', ['recordatorios', 'clases', 'grupos', 'calendario'])
  if (error) throw error
  const filas = (data ?? []) as { tabla: string; datos: unknown }[]
  return {
    recs: filas.filter((f) => f.tabla === 'recordatorios').map((f) => f.datos as Rec),
    clases: filas.filter((f) => f.tabla === 'clases').map((f) => f.datos as Cla),
    grupos: filas.filter((f) => f.tabla === 'grupos').map((f) => f.datos as Gru),
    cal: filas.filter((f) => f.tabla === 'calendario').map((f) => f.datos as Cal), // etapa 33
  }
}

// Etapa 26: ids de los grupos que ya tienen asistencia en esa fecha.
// "datos->>fecha" = el campo "fecha" dentro del JSON de cada asistencia.
async function gruposConLista(admin: Admin, userId: string, fecha: string): Promise<Set<number>> {
  const { data, error } = await admin
    .from('registros')
    .select('datos')
    .eq('user_id', userId)
    .eq('tabla', 'asistencias')
    .eq('borrado', false)
    .eq('datos->>fecha', fecha)
  if (error) throw error
  return new Set(((data ?? []) as { datos: { grupoId: number } }[]).map((f) => f.datos.grupoId))
}

export async function revisarTodo(admin: Admin, ahora: Date, mandar = enviar) {
  const { data: subs, error } = await admin.from('suscripciones_push').select('*')
  if (error) throw error
  const resultado = { aparatos: subs.length, enviados: 0, vencidas: 0, errores: [] as string[] }
  const cache = new Map<string, Awaited<ReturnType<typeof datosDe>>>()
  const cacheLista = new Map<string, Set<number>>() // "usuario fecha" → grupos con lista

  for (const s of subs as Suscripcion[]) {
    if (!cache.has(s.user_id)) cache.set(s.user_id, await datosDe(admin, s.user_id))
    const { recs, clases, grupos, cal } = cache.get(s.user_id)!
    // Etapa 26: solo si puede tocar un aviso de lista, leemos las asistencias de hoy
    let conLista = new Set<number>()
    const fecha = fechaParaLista(s, clases, ahora, cal)
    if (fecha) {
      const llave = `${s.user_id} ${fecha}`
      if (!cacheLista.has(llave)) cacheLista.set(llave, await gruposConLista(admin, s.user_id, fecha))
      conLista = cacheLista.get(llave)!
    }
    const avisos = avisosQueTocan(s, recs, clases, ahora, conLista, grupos, cal)
    if (!avisos.length) continue

    // ¿Cuáles ya mandamos a este aparato?
    const { data: ya } = await admin
      .from('push_enviados')
      .select('clave')
      .eq('endpoint', s.endpoint)
      .in('clave', avisos.map((a) => a.clave))
    const mandadas = new Set((ya ?? []).map((x: { clave: string }) => x.clave))

    for (const a of avisos.filter((x) => !mandadas.has(x.clave))) {
      const r = await mandar(s, a)
      if (r === 'vencida') {
        await admin.from('suscripciones_push').delete().eq('endpoint', s.endpoint)
        resultado.vencidas++
        break
      }
      if (r === 'ok') {
        await admin.from('push_enviados').insert({ endpoint: s.endpoint, clave: a.clave })
        resultado.enviados++
      } else resultado.errores.push(r)
    }
  }

  // Limpieza: lo enviado hace más de 3 días ya no sirve
  await admin.from('push_enviados').delete().lt('enviado', new Date(ahora.getTime() - 3 * 864e5).toISOString())
  return resultado
}

// ── Parte 4: la puerta de entrada ────────────────────────────
// auth: ['user', 'secret'] = la puede llamar un docente con sesión abierta
// (desde la app) o el reloj de Supabase con la clave secreta.
export default {
  fetch: withSupabase({ auth: ['user', 'secret'] }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    let clavePublica: string
    try {
      clavePublica = prepararVapid()
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 500 })
    }

    // El reloj (Cron), cada minuto
    if (ctx.authMode === 'secret') {
      return Response.json(await revisarTodo(admin, new Date()))
    }

    // La app (docente con sesión)
    const uid = ctx.userClaims!.id
    const body = await req.json().catch(() => ({}))
    const endpoint = String(body.endpoint ?? '')

    switch (body.accion) {
      case 'clave': // la app la necesita para registrar el aparato
        return Response.json({ clave: clavePublica })

      case 'suscribir': {
        const fila = {
          endpoint,
          user_id: uid,
          p256dh: String(body.p256dh ?? ''),
          auth: String(body.auth ?? ''),
          zona: String(body.zona ?? 'America/Mexico_City'),
          aparato: String(body.aparato ?? '').slice(0, 80),
          recordatorios: body.recordatorios !== false,
          clases_min: typeof body.clases_min === 'number' ? body.clases_min : null,
          resumen: typeof body.resumen === 'string' && /^\d\d:\d\d$/.test(body.resumen) ? body.resumen : null,
          // Etapa 26: minutos después de empezar la clase (-1 = al terminar)
          lista_min: typeof body.lista_min === 'number' && body.lista_min >= -1 && body.lista_min <= 120 ? Math.round(body.lista_min) : null,
        }
        if (!fila.endpoint.startsWith('https://') || !fila.p256dh || !fila.auth)
          return Response.json({ error: 'Suscripción incompleta' }, { status: 400 })
        const { error } = await admin.from('suscripciones_push').upsert(fila)
        if (error) return Response.json({ error: error.message }, { status: 500 })
        return Response.json({ ok: true })
      }

      case 'quitar': {
        await admin.from('suscripciones_push').delete().eq('endpoint', endpoint).eq('user_id', uid)
        return Response.json({ ok: true })
      }

      case 'prueba': {
        const { data } = await admin
          .from('suscripciones_push')
          .select('*')
          .eq('endpoint', endpoint)
          .eq('user_id', uid)
          .maybeSingle()
        if (!data) return Response.json({ error: 'Este aparato no está registrado' }, { status: 404 })
        const r = await enviar(data as Suscripcion, {
          clave: 'prueba',
          titulo: '🔔 ¡Funciona!',
          cuerpo: 'Así te llegarán los avisos de EduGrado, aunque la app esté cerrada.',
          tag: 'prueba',
        })
        if (r === 'vencida') await admin.from('suscripciones_push').delete().eq('endpoint', endpoint)
        return Response.json({ resultado: r })
      }

      default:
        return Response.json({ error: 'Acción desconocida' }, { status: 400 })
    }
  }),
}
