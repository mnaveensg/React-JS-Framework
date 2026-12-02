import { useEffect, useRef, useState } from 'react';

const GOOGLE_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const BUTTON_WIDTH = 320;

let scriptPromise = null;

/** Loads Google Identity Services once per page; a failed load can be retried by the next call. */
const loadGoogleIdentity = () => {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GOOGLE_SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.google ? resolve(window.google.accounts.id) : reject(new Error('Google script missing'));
    script.onerror = () => reject(new Error('Google script blocked'));
    document.head.append(script);
  }).catch((error) => {
    scriptPromise = null;
    throw error;
  });
  return scriptPromise;
};

/** Renders Google's own sign-in button into `container` and reports the ID token it returns. */
export const useGoogleButton = (container, clientId, nonce, onCredential) => {
  const [state, setState] = useState(clientId ? 'loading' : 'error');
  const onCredentialRef = useRef(onCredential);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  });

  useEffect(() => {
    if (!clientId) return undefined;
    let cancelled = false;
    loadGoogleIdentity()
      .then((google) => {
        if (cancelled || !container.current) return;
        google.initialize({
          client_id: clientId,
          nonce,
          callback: (response) => onCredentialRef.current(response.credential),
        });
        google.renderButton(container.current, {
          type: 'standard',
          theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: BUTTON_WIDTH,
        });
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [container, clientId, nonce]);

  return state;
};
