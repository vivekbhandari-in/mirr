import { useCallback, useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 15 * 60 * 1000; // Check every 15 minutes while open

export type UpdateCheckResult = 'updated' | 'latest' | 'unavailable';

export interface AppUpdaterState {
  updateReady: boolean;
  checking: boolean;
  applyUpdate: () => Promise<void>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  forceUpdateApp: () => Promise<void>;
}

/**
 * Keeps mobile PWAs reliably up-to-date:
 * - Registers the service worker with skipWaiting + clientsClaim
 * - Polls registration.update() on foreground resume, focus, online, and every 15m
 * - Auto-reloads cleanly when a new worker activates (unless user is mid-edit)
 * - Exposes a manual "Check for updates" trigger for Settings
 */
export function useAppUpdater(
  isEditing: boolean,
  onBeforeReload?: () => Promise<void>,
): AppUpdaterState {
  const [updateReady, setUpdateReady] = useState(false);
  const [checking, setChecking] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const isEditingRef = useRef(isEditing);
  const onBeforeReloadRef = useRef(onBeforeReload);
  const reloadingRef = useRef(false);

  isEditingRef.current = isEditing;
  onBeforeReloadRef.current = onBeforeReload;

  const flushSafe = useCallback(async () => {
    try {
      await onBeforeReloadRef.current?.();
    } catch {
      // Never block an update reload if flush reports an error.
    }
  }, []);

  const triggerReload = useCallback(async () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    await flushSafe();
    window.location.reload();
  }, [flushSafe]);

  const applyUpdate = useCallback(async () => {
    setUpdateReady(false);
    await flushSafe();
    if (updateSwRef.current) {
      await updateSwRef.current(true);
      return;
    }
    await triggerReload();
  }, [flushSafe, triggerReload]);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (
      typeof navigator === 'undefined' ||
      !('serviceWorker' in navigator)
    ) {
      return 'unavailable';
    }

    setChecking(true);
    try {
      const reg =
        registrationRef.current ?? (await navigator.serviceWorker.getRegistration());
      if (!reg) return 'unavailable';
      registrationRef.current = reg;

      await reg.update();

      if (reg.waiting || reg.installing) {
        setUpdateReady(true);
        return 'updated';
      }
      return 'latest';
    } catch {
      return 'unavailable';
    } finally {
      setChecking(false);
    }
  }, []);

  const forceUpdateApp = useCallback(async () => {
    setChecking(true);
    try {
      await flushSafe();

      // Update service worker if available
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg =
          registrationRef.current ?? (await navigator.serviceWorker.getRegistration());
        if (reg) {
          registrationRef.current = reg;
          await reg.update().catch(() => undefined);
          if (reg.waiting) {
            setUpdateReady(false);
            if (updateSwRef.current) {
              await updateSwRef.current(true);
              return;
            }
          }
        }
      }

      // Clear ONLY Cache Storage (Workbox/HTTP assets) — NEVER IndexedDB (mirr-db)!
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Fall through to reload so user still gets a fresh network check.
    } finally {
      setChecking(false);
    }

    reloadingRef.current = false;
    await triggerReload();
  }, [flushSafe, triggerReload]);

  useEffect(() => {
    if (
      import.meta.env.MODE === 'test' ||
      import.meta.env.DEV ||
      typeof navigator === 'undefined' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    let disposed = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      // Only reload when replacing an existing controller (skip first install).
      if (!hadController || disposed) return;
      if (isEditingRef.current) {
        setUpdateReady(true);
      } else {
        void triggerReload();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (disposed) return;
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (disposed) return;
            if (isEditingRef.current) {
              setUpdateReady(true);
            } else {
              void flushSafe().then(() => updateSW(true));
            }
          },
          onRegisteredSW(_swUrl, registration) {
            if (!registration || disposed) return;
            registrationRef.current = registration;
            // Immediately check for a newer version on app launch
            void registration.update().catch(() => undefined);
          },
        });
        updateSwRef.current = updateSW;
      })
      .catch(() => undefined);

    const runBackgroundCheck = () => {
      const reg = registrationRef.current;
      if (reg) {
        void reg.update().catch(() => undefined);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runBackgroundCheck();
      }
    };

    window.addEventListener('focus', runBackgroundCheck);
    window.addEventListener('online', runBackgroundCheck);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(runBackgroundCheck, CHECK_INTERVAL_MS);

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange,
      );
      window.removeEventListener('focus', runBackgroundCheck);
      window.removeEventListener('online', runBackgroundCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [flushSafe, triggerReload]);

  return {
    updateReady,
    checking,
    applyUpdate,
    checkForUpdates,
    forceUpdateApp,
  };
}
