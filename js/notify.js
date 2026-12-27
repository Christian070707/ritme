// Meldingen op dit toestel. Alleen geladen als de groep online staat en er een meldingssleutel in config.js staat.
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** `rpc` bewaart het adres van dit toestel in de database, `key` is de publieke VAPID-sleutel. */
export function notifications(rpc, key) {
  const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  const store = subscription => { const { endpoint, keys } = subscription.toJSON(); return rpc('save_subscription', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth }); };
  return {
    /** 'on', 'off', 'blocked', 'install' (iPhone: eerst op het beginscherm zetten) of 'none'. */
    async state() {
      if (!supported) return ios ? 'install' : 'none';
      if (Notification.permission === 'denied') return 'blocked';
      return Notification.permission === 'granted' && await current() ? 'on' : 'off';
    },
    /** Roep dit direct vanuit een tik aan, anders toont iPhone de vraag niet. */
    async on() {
      if (await Notification.requestPermission() !== 'granted') return false;
      const registration = await navigator.serviceWorker.ready;
      await store(await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
      return true;
    },
    async off() {
      const subscription = supported && await current();
      if (!subscription) return;
      await rpc('remove_subscription', { p_endpoint: subscription.endpoint }).catch(() => {}); // ruimt de server later zelf op
      await subscription.unsubscribe();
    },
    /** Het adres kan veranderen, dus bij het openen geven we het opnieuw door. */
    async refresh() { const subscription = supported && Notification.permission === 'granted' && await current(); if (subscription) await store(subscription); },
  };
}
