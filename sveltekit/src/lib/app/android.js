/**
 * Démarrage propre à l'appli Android (Capacitor). Chargé uniquement dans le
 * build « appli » (__NATIVE_APP__), jamais par le site.
 */
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { handleBack, backTarget } from '#lib/back.js';

export function setupAndroid() {
  // Bouton retour : fenêtre ouverte, puis partie en cours, puis selon la page ;
  // sur l'accueil, on quitte l'appli.
  App.addListener('backButton', () => {
    if (handleBack()) return;
    const target = backTarget(page.route.id);
    if (target === null) App.exitApp();
    // @ts-ignore : id de route calculé, toujours une page sans paramètre
    else goto(resolve(target));
  });

  // L'écran de démarrage reste affiché jusqu'à ce que l'appli soit prête.
  SplashScreen.hide();
}
