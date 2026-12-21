import { describe, it, expect, vi, beforeEach } from 'vitest';

const listeners = {};
vi.mock('@capacitor/app', () => ({
  App: { addListener: vi.fn((name, fn) => (listeners[name] = fn)), exitApp: vi.fn() }
}));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide: vi.fn() } }));
vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: { keepAwake: vi.fn(async () => {}), allowSleep: vi.fn(async () => {}) }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (id) => `resolved:${id}` }));
const page = { route: { id: '/(shell)' } };
vi.mock('$app/state', () => ({ page }));

const { App } = await import('@capacitor/app');
const { SplashScreen } = await import('@capacitor/splash-screen');
const { goto } = await import('$app/navigation');
const { onBack } = await import('#lib/back.js');
const { setupAndroid } = await import('#lib/app/android.js');
const { KeepAwake } = await import('@capacitor-community/keep-awake');
const { keepScreenOn } = await import('#lib/native.js');

beforeEach(() => vi.clearAllMocks());

describe('setupAndroid', () => {
  it('masque l’écran de démarrage et écoute le bouton retour', () => {
    setupAndroid();
    expect(SplashScreen.hide).toHaveBeenCalled();
    expect(App.addListener).toHaveBeenCalledWith('backButton', expect.any(Function));
  });

  it('retour sur l’accueil : quitte l’appli', () => {
    page.route.id = '/(shell)';
    listeners.backButton();
    expect(App.exitApp).toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });

  it('retour sur une autre page : y revient', () => {
    page.route.id = '/(shell)/stats/[id]';
    listeners.backButton();
    expect(goto).toHaveBeenCalledWith('resolved:/(shell)/stats');
    expect(App.exitApp).not.toHaveBeenCalled();
  });

  it('une fenêtre ouverte passe avant tout', () => {
    page.route.id = '/(shell)';
    const close = vi.fn();
    const off = onBack(close);
    listeners.backButton();
    expect(close).toHaveBeenCalled();
    expect(App.exitApp).not.toHaveBeenCalled();
    off();
  });

  it('l’écran allumé passe par Android', () => {
    keepScreenOn(true);
    expect(KeepAwake.keepAwake).toHaveBeenCalled();
    keepScreenOn(false);
    expect(KeepAwake.allowSleep).toHaveBeenCalled();
  });
});
