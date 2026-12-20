// @vitest-environment jsdom
// Le bouton retour d'Android ferme la fenêtre ouverte, si elle peut l'être.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Overlay from './Overlay.svelte';
import { handleBack } from '#lib/back.js';

let component;
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
});

function show(props) {
  const state = $state({ open: true, ...props });
  component = mount(Overlay, { target: document.body, props: state });
  flushSync();
  return state;
}

describe('Overlay et bouton retour', () => {
  it('ouverte : le retour la ferme ; fermée : plus inscrite', () => {
    const onclose = vi.fn();
    const state = show({ onclose });
    expect(handleBack()).toBe(true);
    expect(onclose).toHaveBeenCalledOnce();

    state.open = false;
    flushSync();
    expect(handleBack()).toBe(false);
  });

  it('fenêtre qu’on ne peut pas fermer (victoire…) : pas inscrite', () => {
    show({ onclose: vi.fn(), showClose: false, dismissOnBackdrop: false });
    expect(handleBack()).toBe(false);
  });

  it('démontée : plus inscrite', () => {
    show({ onclose: vi.fn() });
    unmount(component);
    component = undefined;
    expect(handleBack()).toBe(false);
  });
});
