'use client';

/**
 * The admin as an installable app:
 *  - <AppInstall /> (once, in the admin layout) registers the service worker and keeps the
 *    browser's "install" offer for later;
 *  - useInstall() tells a button whether the app can be installed and does it.
 * On iPhone there is no install offer: the button shows the "Share → Add to Home Screen" steps.
 */
import { useEffect, useSyncExternalStore } from 'react';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function standalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

export function AppInstall() {
  useEffect(() => {
    // Only built versions: in development the files change all the time.
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' }).catch(() => {});
    }
    const onPrompt = (e: Event) => {
      e.preventDefault(); // we show our own button instead of the browser's banner
      deferred = e as InstallPrompt;
      emit();
    };
    const onInstalled = () => {
      installed = true;
      deferred = null;
      emit();
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return null;
}

/** 'prompt' = one-tap install, 'ios' = show the Add to Home Screen steps, null = nothing to offer. */
export function useInstall() {
  const mode = useSyncExternalStore(
    subscribe,
    () => (installed || standalone() ? null : deferred ? 'prompt' : isIos() ? 'ios' : null),
    () => null,
  );
  async function install() {
    if (!deferred) return false;
    const p = deferred;
    deferred = null;
    emit();
    await p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') installed = true;
    emit();
    return outcome === 'accepted';
  }
  return { mode: mode as 'prompt' | 'ios' | null, install, standalone: typeof window !== 'undefined' && standalone() };
}
