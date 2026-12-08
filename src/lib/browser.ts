/** Remove any service worker left over from when GymBuddy was an installable app. */
export function removeOldServiceWorkers(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const controlled = Boolean(navigator.serviceWorker.controller)
  void navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      await Promise.all(regs.map((reg) => reg.unregister()))
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((key) => caches.delete(key)))
      }
      // A page still served by the old worker keeps using it until reload; reload once.
      if (controlled && regs.length && !sessionStorage.getItem('gymbuddy-sw-reloaded')) {
        sessionStorage.setItem('gymbuddy-sw-reloaded', '1')
        location.reload()
      }
    })
    .catch(() => {
      /* ignore */
    })
}

/** Ask the browser not to evict local data (workout history lives in localStorage). */
export function requestPersistentStorage(): void {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return
  void navigator.storage.persist().catch(() => {
    /* ignore */
  })
}
