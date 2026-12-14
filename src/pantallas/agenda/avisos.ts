// avisos.ts — Muestra una notificación cuando llega la hora de un
// recordatorio. Funciona mientras la app esté abierta (o instalada y
// en segundo plano reciente). Avisos con la app cerrada necesitan un
// servidor ("push"); eso llegará con Supabase.
import { useEffect } from 'react'
import { db, hoy, horaActual } from '../../db'

export async function pedirPermisoAvisos(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

async function mostrar(titulo: string, cuerpo: string) {
  // En Android la notificación debe pasar por el "service worker"
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) await reg.showNotification(titulo, { body: cuerpo, icon: '/icon-192.png' })
  else new Notification(titulo, { body: cuerpo, icon: '/icon-192.png' })
}

async function revisar() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const pendientes = await db.recordatorios.where({ fecha: hoy(), hecho: 0 }).toArray()
  const ahora = horaActual()
  for (const r of pendientes) {
    if (r.hora && r.hora <= ahora && !r.avisado) {
      await mostrar('⏰ Recordatorio', `${r.hora} · ${r.texto}`)
      await db.recordatorios.update(r.id, { avisado: true })
    }
  }
}

export function useAvisos() {
  useEffect(() => {
    revisar()
    const t = setInterval(revisar, 30_000) // cada 30 segundos
    return () => clearInterval(t)
  }, [])
}
