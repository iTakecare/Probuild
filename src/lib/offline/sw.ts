/**
 * Enregistre le service worker (/sw.js, émis par la construction) : l'application s'installe sur l'écran d'accueil
 * et s'ouvre sans réseau. En développement il n'y en a pas (les fichiers changent sans cesse).
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
