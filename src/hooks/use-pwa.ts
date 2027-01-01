import { useSyncExternalStore } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface PwaSnapshot {
  canInstall: boolean
  isInstalled: boolean
  isDismissed: boolean
  hasUpdate: boolean
  isOnline: boolean
}

const DISMISS_KEY = 'cipherspan-pwa-install-dismissed'
const listeners = new Set<() => void>()

let deferredPrompt: BeforeInstallPromptEvent | null = null
let waitingWorker: ServiceWorker | null = null
let initialized = false

let snapshot: PwaSnapshot = {
  canInstall: false,
  isInstalled: readIsInstalled(),
  isDismissed: readIsDismissed(),
  hasUpdate: false,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
}

function readIsInstalled(): boolean {
  if (typeof window === 'undefined') return false
  const standaloneMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = (navigator as { standalone?: boolean }).standalone === true
  return standaloneMatch || iosStandalone
}

function readIsDismissed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function updateSnapshot(patch: Partial<PwaSnapshot>): void {
  const next = { ...snapshot, ...patch }
  if (
    next.canInstall === snapshot.canInstall &&
    next.isInstalled === snapshot.isInstalled &&
    next.isDismissed === snapshot.isDismissed &&
    next.hasUpdate === snapshot.hasUpdate &&
    next.isOnline === snapshot.isOnline
  ) {
    return
  }
  snapshot = next
  for (const listener of listeners) listener()
}

function trackRegistration(registration: ServiceWorkerRegistration): void {
  if (registration.waiting) {
    waitingWorker = registration.waiting
    updateSnapshot({ hasUpdate: true })
  }

  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    if (!installing) return
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        waitingWorker = registration.waiting ?? installing
        updateSnapshot({ hasUpdate: true })
      }
    })
  })
}

export function initPwaListeners(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    updateSnapshot({ canInstall: !snapshot.isInstalled })
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    updateSnapshot({ canInstall: false, isInstalled: true })
  })

  window.addEventListener('online', () => updateSnapshot({ isOnline: true }))
  window.addEventListener('offline', () => updateSnapshot({ isOnline: false }))

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(trackRegistration)
      .catch(() => {
        // Service worker registration may fail in restricted contexts; app continues normally.
      })

    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    })
  }
}

export async function installApp(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable'
  const prompt = deferredPrompt
  deferredPrompt = null
  await prompt.prompt()
  const { outcome } = await prompt.userChoice
  if (outcome === 'accepted') {
    updateSnapshot({ canInstall: false, isInstalled: true })
  } else {
    dismissInstall()
  }
  return outcome
}

export function dismissInstall(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    // Ignore storage failures.
  }
  updateSnapshot({ isDismissed: true })
}

export function applyUpdate(): void {
  if (!waitingWorker) return
  waitingWorker.postMessage({ type: 'SKIP_WAITING' })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePwa() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
  return {
    ...state,
    installApp,
    dismissInstall,
    applyUpdate,
  }
}
