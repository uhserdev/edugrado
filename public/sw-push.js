// ─────────────────────────────────────────────────────────────
// sw-push.js — Etapa 24. Se agrega al "service worker" de la app
// (vite.config.ts → workbox.importScripts).
//
// El service worker es la parte de la app que el teléfono puede
// despertar aunque la app esté CERRADA. Cuando llega un mensaje push
// desde Supabase, aquí lo convertimos en una notificación.
// ─────────────────────────────────────────────────────────────

// 1) Llegó un mensaje push → mostrar la notificación.
//    (Siempre hay que mostrar algo: iPhone y Chrome lo exigen.)
self.addEventListener('push', (evento) => {
  let datos = {}
  try {
    datos = evento.data ? evento.data.json() : {}
  } catch {
    datos = { cuerpo: evento.data ? evento.data.text() : '' }
  }
  evento.waitUntil(
    self.registration.showNotification(datos.titulo || 'EduGrado', {
      body: datos.cuerpo || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: datos.tag, // mismo tag = reemplaza a la anterior en vez de duplicar
      data: { url: datos.url || '/' },
    }),
  )
})

// 2) Tocaron la notificación → abrir la app (o traerla al frente si ya está abierta).
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const url = new URL(evento.notification.data?.url || '/', self.location.origin).href
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (!v.url.startsWith(self.location.origin) || !('focus' in v)) continue
        // Etapa 26: si el aviso lleva a una pantalla (ej. "/?lista=7"),
        // llevamos la ventana abierta ahí; si no, solo la traemos al frente.
        if (url !== self.location.origin + '/' && 'navigate' in v)
          return v.navigate(url).then((w) => (w || v).focus())
        return v.focus()
      }
      return self.clients.openWindow(url)
    }),
  )
})
