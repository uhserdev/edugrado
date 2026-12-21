// avisos.ts — Muestra una notificación cuando llega la hora de un
// recordatorio. Funciona mientras la app esté abierta (o instalada y
// en segundo plano reciente).
// Etapa 24: si este aparato ya tiene notificaciones push (Cuenta →
// Notificaciones), los avisos llegan desde Supabase aunque la app esté
// cerrada, y esta revisión local se apaga para no avisar dos veces.
import { useEffect } from 'react'
import { db, hoy, horaActual } from '../../db'
import { pushActivo, refrescarPush } from '../../nube/push'

export async function pedirPermisoAvisos(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

async function mostrar(titulo: string, cuerpo: string, tag: string) {
  // En Android la notificación debe pasar por el "service worker".
  // "tag" igual al del push (r-<id>): si llegan las dos, se ve solo una.
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(titulo, { body: cuerpo, icon: '/icon-192.png', tag })
  else new Notification(titulo, { body: cuerpo, icon: '/icon-192.png', tag })
}

async function revisar() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  if (pushActivo()) return // los manda Supabase (etapa 24)
  const pendientes = await db.recordatorios.where({ fecha: hoy(), hecho: 0 }).toArray()
  const ahora = horaActual()
  for (const r of pendientes) {
    if (r.hora && r.hora <= ahora && !r.avisado) {
      await mostrar('⏰ Recordatorio', `${r.hora} · ${r.texto}`, `r-${r.id}`)
      await db.recordatorios.update(r.id, { avisado: true })
    }
  }
}

export function useAvisos() {
  useEffect(() => {
    revisar()
    const t = setInterval(revisar, 30_000) // cada 30 segundos
    const r = setTimeout(() => void refrescarPush(), 5_000) // etapa 24
    return () => {
      clearInterval(t)
      clearTimeout(r)
    }
  }, [])
}
