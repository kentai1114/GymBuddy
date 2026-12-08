/** Remove any service worker left over from when GymBuddy was an installable app. */
export function removeOldServiceWorkers(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  void navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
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
