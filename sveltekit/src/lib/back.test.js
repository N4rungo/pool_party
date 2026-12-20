import { describe, it, expect, vi } from 'vitest';
import { onBack, handleBack, backTarget, BACK_LEVEL } from '#lib/back.js';

describe('bouton retour', () => {
  it('rien d’inscrit : le retour n’est pas pris en charge', () => {
    expect(handleBack()).toBe(false);
  });

  it('une fenêtre passe avant le plateau, même ouverte avant lui', () => {
    const game = vi.fn();
    const win = vi.fn();
    const offWin = onBack(win);
    const offGame = onBack(game, BACK_LEVEL.page);
    expect(handleBack()).toBe(true);
    expect(win).toHaveBeenCalledOnce();
    expect(game).not.toHaveBeenCalled();

    offWin();
    handleBack();
    expect(game).toHaveBeenCalledOnce();
    offGame();
    expect(handleBack()).toBe(false);
  });

  it('deux fenêtres : la dernière ouverte se ferme d’abord', () => {
    const first = vi.fn();
    const second = vi.fn();
    const off1 = onBack(first);
    const off2 = onBack(second);
    handleBack();
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    off2();
    off1();
  });

  it('se désinscrire deux fois ne retire rien d’autre', () => {
    const a = vi.fn();
    const offB = onBack(vi.fn());
    const offA = onBack(a);
    offB();
    offB();
    handleBack();
    expect(a).toHaveBeenCalledOnce();
    offA();
  });

  it('sans fenêtre ni partie : la page où revenir', () => {
    expect(backTarget('/(shell)')).toBeNull(); // accueil : on quitte l'appli
    expect(backTarget('/(shell)/stats/[id]')).toBe('/(shell)/stats');
    expect(backTarget('/(shell)/privacy')).toBe('/(shell)/settings');
    expect(backTarget('/(shell)/settings')).toBe('/(shell)');
    expect(backTarget('/(games)/chicago')).toBe('/(shell)');
    expect(backTarget(null)).toBe('/(shell)');
  });
});
