export const LINDY_EMBED_SRC = 'https://api.lindy.ai/api/lindyEmbed/lindyEmbed.js?a=cfcd6689-55b8-4968-94d2-c7c2afee49fa';

let scheduled = false;
let loaded = false;
let onInteract: (() => void) | null = null;
let observer: MutationObserver | null = null;
let disconnectTimer: number | null = null;

function disconnectLindyObserver(): void {
  observer?.disconnect();
  observer = null;
  if (disconnectTimer != null && typeof window !== 'undefined') {
    window.clearTimeout(disconnectTimer);
    disconnectTimer = null;
  }
}

function keepWidgetClearOfLandingCtas(): void {
  if (typeof window === 'undefined' || window.innerWidth > 640) return;
  const nodes = document.querySelectorAll<HTMLElement>('iframe[src*="lindy"], [id*="lindy"], [class*="lindy"]');
  nodes.forEach(node => {
    node.style.setProperty('bottom', '5.5rem', 'important');
  });
}

function injectLindyScript(): void {
  if (loaded || typeof document === 'undefined') return;
  if (document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)) {
    loaded = true;
    keepWidgetClearOfLandingCtas();
    return;
  }
  loaded = true;
  const script = document.createElement('script');
  script.src = LINDY_EMBED_SRC;
  script.async = true;
  script.crossOrigin = 'use-credentials';
  script.onload = () => {
    keepWidgetClearOfLandingCtas();
    window.setTimeout(keepWidgetClearOfLandingCtas, 1500);
  };
  document.head.appendChild(script);
  observer = new MutationObserver(() => {
    keepWidgetClearOfLandingCtas();
    if (document.querySelector('iframe[src*="lindy"], [id*="lindy"], [class*="lindy"]')) {
      disconnectLindyObserver();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  disconnectTimer = window.setTimeout(disconnectLindyObserver, 5000);
}

function detachInteractionListeners(): void {
  if (!onInteract || typeof window === 'undefined') return;
  window.removeEventListener('pointerdown', onInteract);
  window.removeEventListener('keydown', onInteract);
  onInteract = null;
}

/** Load the chat widget only after the first pointer or keyboard interaction. */
export function scheduleLindyWidget(): void {
  if (scheduled || typeof window === 'undefined') return;
  scheduled = true;

  onInteract = () => {
    detachInteractionListeners();
    injectLindyScript();
  };
  window.addEventListener('pointerdown', onInteract, { once: true, passive: true });
  window.addEventListener('keydown', onInteract, { once: true });
}

export function resetLindyScheduleForTests(): void {
  detachInteractionListeners();
  disconnectLindyObserver();
  scheduled = false;
  loaded = false;
}
