// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';

/** Recharge les modules pour repartir d'un état neuf (store + verrou). */
async function load() {
  vi.resetModules();
  const native = await import('#lib/native.js');
  const { deviceSettings } = await import('#lib/stores/deviceSettings.js');
  return { ...native, deviceSettings };
}

function fakeWakeLock() {
  const sentinels = [];
  const request = vi.fn(async () => {
    const listeners = [];
    const sentinel = {
      released: false,
      release: vi.fn(async () => {
        sentinel.released = true;
        listeners.forEach((l) => l());
      }),
      addEventListener: (_type, l) => listeners.push(l)
    };
    sentinels.push(sentinel);
    return sentinel;
  });
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
  return { request, sentinels };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => localStorage.clear());
afterEach(() => {
  const nav = /** @type {any} */ (navigator);
  delete nav.wakeLock;
  delete nav.vibrate;
});

describe('deviceSettings', () => {
  it('active les deux réglages par défaut', async () => {
    const { deviceSettings } = await load();
    expect(get(deviceSettings)).toEqual({ keepAwake: true, vibration: true });
  });

  it('persiste un changement et le relit au chargement', async () => {
    let { deviceSettings } = await load();
    deviceSettings.set('vibration', false);
    expect(JSON.parse(localStorage.getItem('pool_party_device'))).toEqual({
      keepAwake: true,
      vibration: false
    });
    ({ deviceSettings } = await load());
    expect(get(deviceSettings).vibration).toBe(false);
  });

  it('ignore une valeur stockée invalide', async () => {
    localStorage.setItem('pool_party_device', '{"keepAwake":"oui","vibration":false}');
    const { deviceSettings } = await load();
    expect(get(deviceSettings)).toEqual({ keepAwake: true, vibration: false });
  });
});

describe('vibrate', () => {
  it('vibre si le réglage est actif', async () => {
    navigator.vibrate = vi.fn();
    const { vibrate, VIBRATION } = await load();
    vibrate();
    vibrate(VIBRATION.win);
    expect(navigator.vibrate).toHaveBeenNthCalledWith(1, VIBRATION.tap);
    expect(navigator.vibrate).toHaveBeenNthCalledWith(2, VIBRATION.win);
  });

  it('ne vibre pas si le réglage est coupé', async () => {
    navigator.vibrate = vi.fn();
    const { vibrate, deviceSettings } = await load();
    deviceSettings.set('vibration', false);
    vibrate();
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it("ne plante pas sans l'API (iPhone)", async () => {
    const { vibrate } = await load();
    expect(() => vibrate()).not.toThrow();
  });
});

describe('keepScreenOn', () => {
  it("demande puis relâche le verrou d'écran", async () => {
    const { request, sentinels } = fakeWakeLock();
    const { keepScreenOn } = await load();
    keepScreenOn(true);
    await flush();
    expect(request).toHaveBeenCalledWith('screen');
    keepScreenOn(false);
    expect(sentinels[0].release).toHaveBeenCalled();
  });

  it('ne demande rien si le réglage est coupé', async () => {
    const { request } = fakeWakeLock();
    const { keepScreenOn, deviceSettings } = await load();
    deviceSettings.set('keepAwake', false);
    keepScreenOn(true);
    await flush();
    expect(request).not.toHaveBeenCalled();
  });

  it("redemande le verrou au retour sur l'appli", async () => {
    const { request, sentinels } = fakeWakeLock();
    const { keepScreenOn } = await load();
    keepScreenOn(true);
    await flush();
    // Le navigateur relâche le verrou quand l'onglet passe en arrière-plan.
    await sentinels[0].release();
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    keepScreenOn(false);
  });

  it("ne plante pas sans l'API", async () => {
    const { keepScreenOn } = await load();
    expect(() => keepScreenOn(true)).not.toThrow();
    keepScreenOn(false);
  });
});

describe('keepScreenOn avec un relais natif (appli Android)', () => {
  const fakeBackend = () => ({
    keepAwake: vi.fn(async () => {}),
    allowSleep: vi.fn(async () => {})
  });

  it('passe par le relais, pas par le navigateur', async () => {
    const { request } = fakeWakeLock();
    const { keepScreenOn, setScreenBackend } = await load();
    const backend = fakeBackend();
    setScreenBackend(backend);
    keepScreenOn(true);
    expect(backend.keepAwake).toHaveBeenCalledOnce();
    keepScreenOn(false);
    expect(backend.allowSleep).toHaveBeenCalledOnce();
    await flush();
    expect(request).not.toHaveBeenCalled();
  });

  it('réglage coupé : le relais laisse l’écran se mettre en veille', async () => {
    const { keepScreenOn, setScreenBackend, deviceSettings } = await load();
    const backend = fakeBackend();
    setScreenBackend(backend);
    deviceSettings.set('keepAwake', false);
    keepScreenOn(true);
    expect(backend.keepAwake).not.toHaveBeenCalled();
    expect(backend.allowSleep).toHaveBeenCalledOnce();
  });

  it('relais branché en pleine partie : appliqué tout de suite', async () => {
    const { sentinels } = fakeWakeLock();
    const { keepScreenOn, setScreenBackend } = await load();
    keepScreenOn(true);
    await flush();
    const backend = fakeBackend();
    setScreenBackend(backend);
    expect(sentinels[0].release).toHaveBeenCalled(); // verrou du navigateur rendu
    expect(backend.keepAwake).toHaveBeenCalledOnce();
    keepScreenOn(false);
  });

  it('une erreur du relais ne remonte pas', async () => {
    const { keepScreenOn, setScreenBackend } = await load();
    setScreenBackend({
      keepAwake: () => Promise.reject(new Error('non')),
      allowSleep: async () => {}
    });
    expect(() => keepScreenOn(true)).not.toThrow();
    await flush();
  });
});
