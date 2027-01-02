import { useEffect, useRef, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function PWAControls() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) {
      return () => {
        window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
        window.removeEventListener('appinstalled', handleInstalled);
      };
    }

    let active = true;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    const handleControllerChange = () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
      hadController = true;
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then(async (nextRegistration) => {
        if (!active) return;
        registrationRef.current = nextRegistration;
        setRegistration(nextRegistration);
        if (nextRegistration.waiting) setUpdateAvailable(true);

        nextRegistration.addEventListener('updatefound', () => {
          const installing = nextRegistration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        });

        await nextRegistration.update();
        if (nextRegistration.waiting) setUpdateAvailable(true);
      })
      .catch((error: unknown) => {
        console.error('Service worker registration failed:', error);
      });

    const checkForUpdates = () => {
      if (document.visibilityState === 'visible') void registrationRef.current?.update();
    };
    window.addEventListener('focus', checkForUpdates);
    document.addEventListener('visibilitychange', checkForUpdates);

    return () => {
      active = false;
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('focus', checkForUpdates);
      document.removeEventListener('visibilitychange', checkForUpdates);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  }

  function applyUpdate() {
    registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  }

  if (installed || (!installPrompt && !updateAvailable)) return null;

  return (
    <aside
      aria-live="polite"
      style={{
        position: 'fixed',
        zIndex: 1000,
        right: 'max(16px, env(safe-area-inset-right))',
        bottom: 'max(16px, env(safe-area-inset-bottom))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 8,
      }}
    >
      {updateAvailable && (
        <button
          type="button"
          onClick={applyUpdate}
          style={controlStyle}
        >
          Update available · Refresh now
        </button>
      )}
      {installPrompt && (
        <button
          type="button"
          onClick={() => void installApp()}
          style={controlStyle}
        >
          Install Super Love Beauty
        </button>
      )}
    </aside>
  );
}

const controlStyle: React.CSSProperties = {
  border: '1px solid #6f1737',
  borderRadius: 999,
  background: '#6f1737',
  color: '#fffdfb',
  padding: '12px 18px',
  minHeight: 48,
  font: 'inherit',
  fontWeight: 600,
  boxShadow: '0 4px 18px rgba(44, 8, 23, 0.2)',
  cursor: 'pointer',
};
