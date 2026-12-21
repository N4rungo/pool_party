/**
 * Contrôleur de session de jeu — le squelette commun à toutes les pages de jeu.
 *
 * Une page garde sa propre logique (état du jeu, règles, affichage) et délègue
 * ici tout ce qui est identique d'un jeu à l'autre :
 *   - la phase affichée (réglages, partie, victoire) ;
 *   - la fin de partie : enregistrement dans l'historique et dans le match ;
 *   - l'annulation de la victoire (depuis l'écran de victoire ou le récap de match) ;
 *   - rejouer, partie suivante, abandon, fin de match, retour à l'accueil ;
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
import { recordHistory, cancelLastHistory } from '#lib/stores/history.js';
import { matchStore, startMatch, recordResult, undoResult, endMatch } from '#lib/stores/match.js';
import { saveGame, getSavedGame, clearSavedGame } from '#lib/stores/savedGame.js';
import { vibrate, VIBRATION } from '#lib/native.js';

/**
 * @param {{
 *   gameId: string,
 *   initialPhase?: string,
 *   startNext: () => void,
 *   startFresh?: () => void,
 *   onUndo: () => void,
 *   undoToast?: string,
 *   persist?: { snapshot: () => object, restore: (data: any) => void, players: () => string[] },
 * }} options
 *   - startNext  : lance la partie suivante (« Rejouer », « Partie suivante »),
 *                  en gardant ce qui doit l'être (ex. qui casse).
 *   - startFresh : lance la première partie d'un nouveau match
 *                  (« Rejouer un match »). Par défaut : startNext.
 *   - onUndo     : restaure l'état du jeu d'avant la victoire.
 *   - undoToast  : clé i18n du message affiché après l'annulation.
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
  persist
}) {
  const match = fromStore(matchStore);
  const _t = () => get(t);
  const goHome = () => goto(resolve('/(shell)'));

  let phase = $state(initialPhase);
  let showMatchRecap = $state(false);
  let showMatchSummary = $state(false);
  let matchAbandoned = $state(false);
  // On quitte la page : plus rien à sauvegarder, même si l'état change encore
  // pendant la navigation (récap fermé avant de partir…).
  let leaving = $state(false);

  // Sauvegarde : seulement pendant le jeu. Une partie terminée est déjà dans
  // l'historique, et le récap de match sait relancer la partie suivante.
  if (persist) {
    $effect(() => {
      if (leaving || phase !== 'game' || showMatchRecap || showMatchSummary) return;
      const data = persist.snapshot();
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
      } catch {
        // Sauvegarde illisible (format d'une autre version…) : on repart du setup.
        clearSavedGame();
        return false;
      }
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
     *   history: { players: object[], winners: string[], scores: object, extras?: object },
     *   match:   { winners: string[], allScores: { name: string, score: number|null }[] },
     * }} result
     */
    finish(result) {
      vibrate(VIBRATION.win);
      clearSavedGame();
      recordHistory({ gameId, ...result.history });
      if (match.current.isActive) {
        recordResult(result.match.winners, result.match.allScores);
        showMatchRecap = true;
      } else {
        phase = 'win';
      }
    },

    /** Annule la victoire, depuis l'écran de victoire ou le récap de match. */
    undoFinish() {
      cancelLastHistory();
      if (showMatchRecap) {
        undoResult();
        showMatchRecap = false;
      } else {
        phase = 'game';
      }
      onUndo();
      showToast(_t()(undoToast));
    },

    /** « Rejouer » depuis l'écran de victoire. */
    replay() {
      startNext();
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
      startNext();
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
