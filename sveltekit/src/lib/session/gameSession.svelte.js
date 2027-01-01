/**
 * Contrôleur de session de jeu — le squelette commun à toutes les pages de jeu.
 *
 * Une page garde sa propre logique (état du jeu, règles, affichage) et délègue
 * ici tout ce qui est identique d'un jeu à l'autre :
 *   - la phase affichée (réglages, partie, victoire) ;
 *   - la fin de partie : enregistrement dans l'historique et dans le match ;
 *   - l'annulation de la victoire (depuis l'écran de victoire ou le récap de match) ;
 *   - rejouer, partie suivante, abandon, fin de match, retour à l'accueil ;
 *   - continuer la partie après le premier vainqueur, pour les places
 *     suivantes (jeux à score à atteindre, 3 joueurs ou plus) ;
 *   - la sauvegarde de la partie en cours et sa reprise (option `persist`).
 *
 * L'affichage des overlays correspondants est fait par SessionOverlays.svelte.
 *
 * Usage :
 *   const session = createGameSession({
 *     gameId: 'nineball',
 *     startNext: () => …,  // partie suivante avec les mêmes joueurs
 *     onUndo:    () => …,  // remettre l'état du jeu avant la victoire
 *     persist: {             // facultatif : sauvegarde de la partie en cours
 *       snapshot: () => ({ game, … }),  // tout ce qu'il faut pour la reprendre
 *       restore:  (data) => { game = data.game; … },
 *       players:  () => […noms],        // affichés sur l'accueil
 *     },
 *   });
 *   onMount(() => { if (session.resume()) return; … });
 */
import { goto } from '$app/navigation';
import { asset, resolve } from '$app/paths';
import { get, fromStore } from 'svelte/store';
import { t } from 'svelte-i18n';
import { showToast } from '#lib/stores/toast.js';
import { askConfirm } from '#lib/stores/confirm.js';
import {
  recordHistory,
  cancelLastHistory,
  updateHistory,
  restoreHistory
} from '#lib/stores/history.js';
import {
  matchStore,
  startMatch,
  recordResult,
  undoResult,
  endMatch,
  setLastBreaks
} from '#lib/stores/match.js';
import { saveGame, getSavedGame, clearSavedGame } from '#lib/stores/savedGame.js';
import { vibrate, VIBRATION } from '#lib/native.js';
import { skipNextTips } from '#lib/stores/tips.js';

/**
 * Meilleur break de chaque joueur dans la partie, lu dans les extras de
 * l'historique (`extras[nom].breakMax`), ou null pour les jeux sans break.
 * @param {{ extras?: Record<string, { breakMax?: number }> } | undefined} history
 * @returns {Record<string, number> | null}
 */
function breaksOf(history) {
  const extras = history?.extras;
  if (!extras) return null;
  const entries = Object.entries(extras).filter(([, x]) => typeof x?.breakMax === 'number');
  return entries.length ? Object.fromEntries(entries.map(([n, x]) => [n, x.breakMax])) : null;
}

/**
 * @param {{
 *   gameId: string,
 *   initialPhase?: string,
 *   startNext: () => void,
 *   startFresh?: () => void,
 *   onUndo: () => void,
 *   undoToast?: string,
 *   onContinue?: () => void,
 *   persist?: { snapshot: () => object, restore: (data: any) => void, players: () => string[] },
 * }} options
 *   - startNext  : lance la partie suivante (« Rejouer », « Partie suivante »),
 *                  en gardant ce qui doit l'être (ex. qui casse).
 *   - startFresh : lance la première partie d'un nouveau match
 *                  (« Rejouer un match »). Par défaut : startNext.
 *   - onUndo     : restaure l'état du jeu d'avant la victoire.
 *   - undoToast  : clé i18n du message affiché après l'annulation.
 *   - onContinue : « Continuer » après une arrivée : le joueur arrivé sort du
 *                  jeu, le tour passe au suivant (voir #lib/games/places.js).
 *   - persist    : sauvegarde automatique pendant la partie. `snapshot` est
 *                  relu à chaque changement de l'état qu'il lit ; `restore`
 *                  remet la page dans cet état (appelé par `resume`).
 */
export function createGameSession({
  gameId,
  initialPhase = 'setup',
  startNext,
  startFresh = startNext,
  onUndo,
  undoToast = 'toast.finalShotCancelled',
  onContinue = () => {},
  persist
}) {
  const match = fromStore(matchStore);
  const _t = () => get(t);
  // nouvelle page de jeu : le prochain lancement ouvre les astuces
  skipNextTips(false);
  const goHome = () => goto(resolve('/(shell)'));

  let phase = $state(initialPhase);
  let showMatchRecap = $state(false);
  let showMatchSummary = $state(false);
  let matchAbandoned = $state(false);
  // On quitte la page : plus rien à sauvegarder, même si l'état change encore
  // pendant la navigation (récap fermé avant de partir…).
  let leaving = $state(false);

  // Partie continuée après le premier vainqueur
  /** Place qu'on peut encore jouer (« Continuer pour la 2e place »), sinon 0. */
  let continuePlace = $state(0);
  /** Entrée d'historique de la partie en cours, complétée à chaque arrivée. */
  let entryId = null;
  /** Entrées d'historique d'avant chaque arrivée, pour les annuler. */
  let placeUndo = [];
  const resetPlaces = () => {
    continuePlace = 0;
    entryId = null;
    placeUndo = [];
  };
  // Retour au plateau depuis l'écran de victoire, d'arrivée ou le récap
  // (annuler, continuer, retour au récap) : l'écran de jeu se recrée, mais ce
  // n'est pas un lancement, donc pas d'astuces.
  const backToGame = () => {
    if (phase !== 'game') skipNextTips();
    phase = 'game';
  };
  const next = () => {
    resetPlaces();
    skipNextTips();
    startNext();
  };

  // Sauvegarde : seulement pendant le jeu. Une partie terminée est déjà dans
  // l'historique, et le récap de match sait relancer la partie suivante.
  if (persist) {
    $effect(() => {
      if (leaving || phase !== 'game' || showMatchRecap || showMatchSummary) return;
      // l'entrée d'historique suit la sauvegarde : une partie continuée
      // reprise après un rechargement complète toujours la même
      const data = entryId ? { ...persist.snapshot(), __entryId: entryId } : persist.snapshot();
      const m = match.current;
      saveGame(gameId, data, {
        matchGame: m.isActive && m.gameId === gameId ? m.currentGame : null,
        players: persist.players()
      });
    });
  }

  /** La sauvegarde correspond-elle toujours au match en cours (ou à son absence) ? */
  function matchesCurrentMatch(saved) {
    const m = match.current;
    const inThisMatch = m.isActive && m.gameId === gameId;
    return saved.matchGame === null
      ? !inThisMatch
      : inThisMatch && m.currentGame === saved.matchGame;
  }

  return {
    get phase() {
      return phase;
    },
    set phase(v) {
      phase = v;
    },
    get showMatchRecap() {
      return showMatchRecap;
    },
    get showMatchSummary() {
      return showMatchSummary;
    },
    get matchAbandoned() {
      return matchAbandoned;
    },

    // ── Match (lecture) ────────────────────────────────
    get match() {
      return match.current;
    },
    get inMatch() {
      return match.current.isActive;
    },
    /** Numéro de la partie qui vient de se terminer (pour le récap). */
    get recapGameNumber() {
      return match.current.currentGame - 1;
    },
    get recapWinners() {
      const r = match.current.results;
      return r?.[r.length - 1]?.winners ?? [];
    },
    get isLastGame() {
      return this.recapGameNumber === match.current.totalGames;
    },

    /**
     * Match de ce jeu resté en cours (après un rechargement de page) :
     * `{ players, totalGames }` pour relancer une partie, sinon null.
     */
    pendingMatch() {
      const m = match.current;
      if (!m.isActive || m.gameId !== gameId) return null;
      return { players: [...m.players], totalGames: m.totalGames };
    },

    /**
     * Reprend la partie sauvegardée de ce jeu, s'il y en a une (à appeler au
     * montage de la page, avant toute autre initialisation).
     * @returns {boolean} true si la partie a été reprise.
     */
    resume() {
      const saved = persist && getSavedGame(gameId);
      if (!saved) return false;
      if (!matchesCurrentMatch(saved)) {
        clearSavedGame();
        return false;
      }
      try {
        persist.restore(saved.data);
        entryId = saved.data?.__entryId ?? null;
      } catch {
        // Sauvegarde illisible (format d'une autre version…) : on repart du setup.
        clearSavedGame();
        return false;
      }
      skipNextTips();
      phase = 'game';
      showToast(_t()('toast.gameResumed'));
      return true;
    },

    /** Démarre un match si l'option est cochée, avant la première partie. */
    beginMatch(enabled, players, totalGames) {
      if (enabled) startMatch(gameId, players, totalGames);
    },

    /**
     * Fin de partie : enregistre l'historique (et le résultat du match s'il y
     * en a un), puis affiche le récap de match ou l'écran de victoire.
     *
     * @param {{
     *   history: { players: object[], winners: string[], scores: object, extras?: object, places?: string[], teams?: string[][] },
     *   match:   { winners: string[], allScores: { name: string, score: number|null }[] },
     *   continuePlace?: number,
     * }} result
     *   continuePlace : place qu'on peut jouer en continuant (2 pour la 2e),
     *                   ou 0 si la partie ne peut pas continuer.
     */
    finish(result) {
      vibrate(VIBRATION.win);
      clearSavedGame();
      resetPlaces();
      entryId = recordHistory({ gameId, ...result.history }).id;
      continuePlace = result.continuePlace ?? 0;
      if (match.current.isActive) {
        recordResult(result.match.winners, result.match.allScores, breaksOf(result.history));
        showMatchRecap = true;
      } else {
        phase = 'win';
      }
    },

    // ── Partie continuée ──────────────────────────────
    /** Place qu'on peut jouer en continuant, ou 0. */
    get continuePlace() {
      return continuePlace;
    },

    /** « Continuer » : on reprend la partie pour la place suivante. */
    continueGame() {
      continuePlace = 0;
      showMatchRecap = false;
      backToGame();
      onContinue();
    },

    /**
     * Un joueur de plus est arrivé, dans une partie continuée : on complète
     * l'entrée d'historique (places, scores), puis on affiche son arrivée.
     * @param {{ history: { places: string[], scores?: object, extras?: object },
     *           continuePlace?: number }} result
     */
    finishPlace(result) {
      vibrate(VIBRATION.win);
      clearSavedGame();
      const entry = entryId ? updateHistory(entryId, result.history) : null;
      const breaks = breaksOf(result.history);
      const prevBreaks = match.current.isActive && breaks ? setLastBreaks(breaks) : undefined;
      placeUndo.push({ entry, prevBreaks });
      continuePlace = result.continuePlace ?? 0;
      phase = 'place';
    },

    /** Annule la dernière arrivée : retour en jeu, historique d'avant. */
    undoPlace() {
      const undo = placeUndo.pop();
      restoreHistory(undo?.entry ?? null);
      if (undo && undo.prevBreaks !== undefined) setLastBreaks(undo.prevBreaks);
      continuePlace = 0;
      backToGame();
      onUndo();
      showToast(_t()(undoToast));
    },

    /** Match : retour au récap de la partie, une fois les places jouées. */
    backToRecap() {
      continuePlace = 0;
      backToGame();
      showMatchRecap = true;
    },

    /** Annule la victoire, depuis l'écran de victoire ou le récap de match. */
    undoFinish() {
      resetPlaces();
      cancelLastHistory();
      if (showMatchRecap) {
        undoResult();
        showMatchRecap = false;
      } else {
        backToGame();
      }
      onUndo();
      showToast(_t()(undoToast));
    },

    /** « Rejouer » depuis l'écran de victoire. */
    replay() {
      next();
    },

    /** « Nouveau jeu » depuis l'écran de victoire. */
    newGame() {
      leaving = true;
      if (match.current.isActive) endMatch();
      goHome();
    },

    /** Bouton accueil pendant la partie : confirmation, puis abandon. */
    async confirmLeave() {
      const tr = _t();
      const ok = await askConfirm(tr('confirm.leaveGame'), {
        confirmLabel: tr('confirm.abandonLabel'),
        cancelLabel: tr('confirm.continueLabel'),
        iconImage: asset('assets/home.png')
      });
      if (!ok) return;
      leaving = true;
      clearSavedGame();
      if (match.current.isActive) endMatch();
      goHome();
    },

    // ── Récap de match ─────────────────────────────────
    matchNext() {
      showMatchRecap = false;
      next();
    },
    matchViewFinal() {
      showMatchRecap = false;
      showMatchSummary = true;
    },
    async matchAbandon() {
      const tr = _t();
      const ok = await askConfirm(tr('confirm.leaveMatch'), {
        confirmLabel: tr('confirm.abandonLabel'),
        cancelLabel: tr('confirm.continueLabel')
      });
      if (!ok) return;
      showMatchRecap = false;
      matchAbandoned = true;
      showMatchSummary = true;
    },

    // ── Récap final ────────────────────────────────────
    matchPlayAgain() {
      const { players, totalGames } = match.current;
      endMatch();
      startMatch(gameId, players, totalGames);
      matchAbandoned = false;
      showMatchSummary = false;
      resetPlaces();
      startFresh();
    },
    matchQuit() {
      leaving = true;
      clearSavedGame();
      endMatch();
      matchAbandoned = false;
      showMatchSummary = false;
      goHome();
    }
  };
}
