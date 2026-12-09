'use client';

import { useEffect, useState } from 'react';

const KEY = 'wishbook-install-dismissed';

function readDismissed() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

// Shows how to put Wishbook on the home screen. `variant="card"` is dismissible; `variant="help"` always shows.
export default function InstallPrompt({ variant = 'card' }) {
  const [mode, setMode] = useState(null); // 'installed' | 'prompt' | 'ios' | 'other'
  const [deferred, setDeferred] = useState(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const ua = window.navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
    setMode(standalone ? 'installed' : ios ? 'ios' : 'other');
    setHidden(variant === 'card' && readDismissed());
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); setMode('prompt'); };
    const onInstalled = () => setMode('installed');
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [variant]);

  if (!mode || (variant === 'card' && (hidden || mode === 'installed' || mode === 'other'))) return null;

  const dismiss = () => {
    try { localStorage.setItem(KEY, '1'); } catch {}
    setHidden(true);
  };
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setMode('other');
  };

  return (
    <div className={variant === 'card' ? 'install-card' : 'install-help'}>
      {mode === 'installed' && <p>Wishbook is already on your home screen. You’re using it now.</p>}
      {mode === 'prompt' && (
        <>
          <p><strong>Put Wishbook on your home screen</strong> so it opens like an app.</p>
          <button type="button" className="btn" onClick={install}>Install Wishbook</button>
        </>
      )}
      {mode === 'ios' && (
        <p>
          <strong>Put Wishbook on your home screen:</strong> in Safari, tap the Share button
          (the square with an arrow), then <strong>Add to Home Screen</strong>.
        </p>
      )}
      {mode === 'other' && variant === 'help' && (
        <p>
          On Android, open the browser menu (⋮) and choose <strong>Add to Home screen</strong> or
          <strong> Install app</strong>. On a computer, look for the install icon at the right end of the address bar.
        </p>
      )}
      {variant === 'card' && (
        <button type="button" className="link-btn small" onClick={dismiss}>Not now</button>
      )}
    </div>
  );
}
