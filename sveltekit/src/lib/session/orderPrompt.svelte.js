/**
 * Ordre de jeu entre les parties d'un match, avec la question
 * « 🔀 Ordre de jeu » : garder l'ordre ou le retirer au sort.
 *
 * Partagé par les jeux à 3 joueurs ou plus où l'ordre peut être tiré au
 * sort (Chicago, Snooker, 5 Ball, Casin, 14-1, carambole, Killer). La
 * fenêtre elle-même : NextOrderDialog.svelte.
 *
 * Règles (voir matchOrder) :
 * - 1re partie du match : ordre tiré au sort (ou saisi) ; il devient le
 *   « tour de table » (`seats`) ;
 * - ensuite, la casse tourne dans ce tour de table (ou va au vainqueur,
 *   option du mode match) ; les autres gardent l'ordre de la partie d'avant,
 *   ou sont retirés au sort (« Nouvel ordre », toujours différent) ;
 * - on pose la question avant chaque partie si l'ordre aléatoire est choisi
 *   et qu'il y a au moins 3 joueurs ; « Ne plus demander pour ce match »
 *   retient la réponse jusqu'à la fin du match.
 *
 * Usage (page de jeu) :
 *   const order = createOrderPrompt(session);
 *   startNext: () => order.nextGame({ players, randomize, breakOrder, previous, start })
 *   start(reshuffle) → order.arrange(players, { randomize, breakOrder, previous, reshuffle })
 *   persist : { ...order.snapshot() } / order.restore(d)
 *   <NextOrderDialog prompt={order} />
 */
import { matchOrder } from './setup.js';

/**
 * @param {{ match: { isActive: boolean, results: Array<{ winners: string[] }> } }} session
 */
export function createOrderPrompt(session) {
  /** Ordre de la 1re partie du match (noms) : la casse tourne dans cet ordre. */
  let seats = null;
  /** Demander avant chaque partie (décoché : « Ne plus demander »). */
  let askOrder = true;
  /** Réponse retenue quand on ne demande plus : true = nouvel ordre. */
  let keepChoice = null;
  /** @type {((reshuffle: boolean) => void)|null} */
  let pending = null;

  let open = $state(false);
  let breaker = $state('');
  let team = $state(false);

  const firstGame = () => !session.match.isActive || session.match.results.length === 0;

  /** Nouveau match (ou hors match) : on repose la question. */
  function reset() {
    seats = null;
    askOrder = true;
    keepChoice = null;
  }

  /**
   * Ordre de la partie qui commence. `players` : objets avec un `name`
   * (réglages de chaque joueur compris), rendus dans l'ordre de jeu.
   * @template {{ name: string }} P
   * @param {P[]} players
   * @param {{ randomize: boolean, breakOrder?: string, previous?: string[]|null,
   *           reshuffle?: boolean }} opts
   * @returns {P[]}
   */
  function arrange(
    players,
    { randomize, breakOrder = 'alternate', previous = null, reshuffle = false }
  ) {
    const names = players.map((p) => p.name);
    const first = firstGame();
    if (first) reset();
    const ordered = matchOrder(names, {
      match: session.match,
      randomize,
      breakOrder,
      previous,
      seats,
      reshuffle
    });
    if (first) seats = ordered;
    return ordered.map((n) => players.find((p) => p.name === n));
  }

  /**
   * Partie suivante : pose la question si besoin, puis lance `start`.
   * @param {{ asks: boolean, breaker: () => string, team?: boolean,
   *           start: (reshuffle: boolean) => void }} opts
   */
  function next({ asks, breaker: breakerName, team: isTeam = false, start }) {
    if (!asks || firstGame()) return start(false);
    if (!askOrder) return start(keepChoice === true);
    pending = start;
    breaker = breakerName();
    team = isTeam;
    open = true;
  }

  /**
   * Partie suivante d'un jeu à joueurs individuels : question à partir de
   * 3 joueurs, avec l'ordre aléatoire.
   * @param {{ players: { name: string }[], randomize: boolean, breakOrder?: string,
   *           previous?: string[]|null, start: (reshuffle: boolean) => void }} opts
   */
  function nextGame({ players, randomize, breakOrder = 'alternate', previous = null, start }) {
    const names = players.map((p) => p.name);
    next({
      asks: randomize && names.length >= 3,
      breaker: () =>
        matchOrder(names, { match: session.match, randomize, breakOrder, previous, seats })[0],
      start
    });
  }

  /** Réponse à la question. */
  function choose(reshuffle, dontAsk = false) {
    open = false;
    if (dontAsk) {
      askOrder = false;
      keepChoice = reshuffle;
    }
    const start = pending;
    pending = null;
    start?.(reshuffle);
  }

  return {
    get open() {
      return open;
    },
    get breaker() {
      return breaker;
    },
    get team() {
      return team;
    },
    reset,
    arrange,
    next,
    nextGame,
    choose,
    /** À sauvegarder avec la partie en cours. */
    snapshot: () => ({ seats, askOrder, keepChoice }),
    /** Reprise d'une partie sauvegardée. */
    restore(d) {
      seats = d?.seats ?? null;
      askOrder = d?.askOrder ?? true;
      keepChoice = d?.keepChoice ?? null;
    }
  };
}
