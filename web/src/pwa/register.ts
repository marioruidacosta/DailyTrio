interface WorkerContainer extends EventTarget {
  controller: unknown
  register(url: string, options: { scope: string }): Promise<{ update(): Promise<unknown> }>
}

/** True once a new worker took over this page and the page has not reloaded yet. */
let updateWaiting = false
let reloadPage: () => void = () => undefined

/** A new deploy's worker controls this page, which still runs the old build until its deferred reload. */
export function updatePending(): boolean {
  return updateWaiting
}

/**
 * For a lazy chunk that failed to load: while an update is pending, the old hashed chunks are gone from the site and
 * no retry can succeed, so the page reloads now. Returns whether it did.
 */
export function reloadIfUpdatePending(): boolean {
  if (!updateWaiting) return false
  reloadPage()
  return true
}

/**
 * Registers the worker, then keeps the installed app current. A Home Screen app is resumed, not reopened, so on
 * every return to the foreground it asks for a new worker. A new worker takes over at once (skipWaiting and
 * clientsClaim), and the page reloads on the next return to the foreground, never while the player is using it:
 * the old page would otherwise ask for lazy chunks that the deploy replaced.
 */
export function startServiceWorker(
  sw: WorkerContainer,
  doc: Document,
  reload: () => void,
  url: string,
  scope: string,
): void {
  // A fresh page (every first launch of the Home Screen app) has no controller until the first worker claims it.
  let controlled = Boolean(sw.controller)
  let registration: { update(): Promise<unknown> } | undefined
  let reloadOnResume = false
  updateWaiting = false
  reloadPage = reload

  sw.addEventListener('controllerchange', () => {
    // The first worker claiming a fresh visit is not an update; every later change in this page's life is.
    if (controlled) {
      reloadOnResume = true
      updateWaiting = true
    }
    controlled = true
  })
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState !== 'visible') return
    if (reloadOnResume) {
      reloadOnResume = false
      reload()
    } else {
      registration?.update().catch(() => undefined)
    }
  })

  sw.register(url, { scope }).then(
    (r) => {
      registration = r
    },
    () => {
      // The game works without the worker; only installing is affected.
    },
  )
}

/** Production only: in `dev` a worker would serve stale files. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const start = () =>
    startServiceWorker(
      navigator.serviceWorker,
      document,
      () => location.reload(),
      `${import.meta.env.BASE_URL}sw.js`,
      import.meta.env.BASE_URL,
    )
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start)
}
