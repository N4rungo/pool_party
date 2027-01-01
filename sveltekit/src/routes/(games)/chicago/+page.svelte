<!--
  Page complète du jeu Chicago.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
  - 'setup' → nombre de joueurs (2 à 4), noms, règle des fautes (bille
              empochée sur faute : remise en jeu ou perdue), mode match
  - 'game'  → plateau avec triangle de billes + scores
  - 'win'   → overlay de victoire (ou égalité), avec bouton Annuler
              pour revenir en jeu si le coup décisif était une erreur
  - 'place' → à 3 ou 4 joueurs, arrivée à la place suivante (partie
              continuée après le vainqueur)

  À 3 ou 4 joueurs en match, avec l'ordre aléatoire : avant chaque partie,
  on demande s'il faut retirer l'ordre au sort (le casseur ne change pas).

  Toute la logique métier vit dans #lib/games/chicago.js (testable, pure).
  Ce composant n'est que de l'orchestration UI + état réactif local.
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import { SvelteSet } from 'svelte/reactivity';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import BallButton from '#lib/components/BallButton.svelte';
  import Overlay from '#lib/components/Overlay.svelte';
  import MatchSetup from '#lib/components/MatchSetup.svelte';
  import NumberSelector from '#lib/components/NumberSelector.svelte';
  import PlayerSetupList from '#lib/components/PlayerSetupList.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { matchOrder } from '#lib/session/setup.js';
  import { showToast } from '#lib/stores/toast.js';
  import { finishPlayer, medal, placesOf, ranking } from '#lib/games/places.js';
  import {
    CHICAGO_MAX_PLAYERS,
    CHICAGO_MIN_PLAYERS,
    CHICAGO_TRIANGLE,
    chicagoArrival,
    chicagoTarget,
    clearPlaces,
    createInitialState,
    pocketBall,
    foulLost,
    isOut,
    endTurn,
    undo,
    currentBreakOf,
    bestBreakOf,
    targetOf
  } from '#lib/games/chicago.js';

  // ── Session (phase, fin de partie, match) ─────────────
  const session = createGameSession({
    gameId: 'chicago',
    startNext: requestNextGame,
    onUndo: () => {
      game = undo(game);
      clearWin();
    },
    // le joueur arrivé sort du jeu, le tour passe au suivant (break remis à 0)
    onContinue: () => {
      game = finishPlayer(game, game.currentIndex, { currentBreak: 0 });
      clearWin();
      showToast(
        get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } })
      );
    },
    persist: {
      snapshot: () => ({
        game,
        picks,
        breakOrder,
        foulRule,
        picksMap,
        randomizeOrder,
        seats,
        askOrder,
        keepChoice
      }),
      restore: (d) => {
        ({ game, breakOrder, picksMap } = d);
        // sauvegarde d'avant la 1.6.36 : deux joueurs pick1 / pick2
        picks = d.picks ?? [d.pick1, d.pick2];
        count = picks.length;
        foulRule = d.foulRule ?? 'respot';
        randomizeOrder = d.randomizeOrder ?? true;
        seats = d.seats ?? null;
        askOrder = d.askOrder ?? true;
        keepChoice = d.keepChoice ?? null;
        clearWin();
      },
      players: () => game.players.map((p) => p.name)
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── État du setup ─────────────────────────────────────
  let count = $state(2);
  let picks = $state([
    { name: '', profileId: null },
    { name: '', profileId: null }
  ]);
  /** Bille empochée sur faute : 'respot' (remise en jeu) ou 'lost' (perdue). */
  let foulRule = $state('respot');
  let randomizeOrder = $state(true);

  // ── Mode match ────────────────────────────────────────
  let matchMode = $state(false);
  let matchTotalGames = $state(3);
  /** @type {'alternate'|'winner'} */
  let breakOrder = $state('alternate');
  let picksMap = {};
  /** Ordre de la 1re partie du match : la casse tourne dans cet ordre. */
  let seats = null;
  /** Demander l'ordre avant chaque partie (décoché : « Ne plus demander »). */
  let askOrder = true;
  /** Choix retenu quand on ne demande plus : true = nouvel ordre. */
  let keepChoice = null;

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    if (session.resume()) return;
    const pending = session.pendingMatch();
    if (!pending) return;
    picks = pending.players.map((name) => ({ name, profileId: null }));
    count = picks.length;
    matchMode = true;
    matchTotalGames = pending.totalGames;
    startGame();
  });

  // ── État de la partie (créé par startGame) ────────────
  let game = $state.raw(null);
  let rulesOpen = $state(false);

  // Écran de fin (victoire, égalité, ou arrivée à une place)
  let winName = $state('');
  let winPlace = $state(1);
  let winDraw = $state(false);
  let winScore = $state(0);
  let winBreak = $state(0);
  let winSettled = $state(false);
  let winRanking = $state.raw([]);

  function clearWin() {
    winName = '';
    winPlace = 1;
    winDraw = false;
    winSettled = false;
    winRanking = [];
  }

  /** Noms des joueurs, « Joueur N » si non saisi. */
  function playerNames() {
    const _t = get(t);
    return picks.map(
      (p, i) => p.name.trim() || _t('setup.defaultPlayer', { values: { n: i + 1 } })
    );
  }

  // ── Démarrage ─────────────────────────────────────────
  // Hors match, et à la 1re partie d'un match : ordre tiré au sort (ou saisi).
  // Ensuite : la casse alterne (ou le gagnant casse, option du mode match),
  // et à 3 ou 4 joueurs on peut retirer au sort l'ordre des autres.
  function startGame(reshuffle = false) {
    const names = playerNames();
    picksMap = Object.fromEntries(names.map((n, i) => [n, picks[i]?.profileId ?? null]));
    const { match } = session;
    const firstGame = !match.isActive || match.results.length === 0;
    const order = matchOrder(names, {
      match,
      randomize: randomizeOrder,
      breakOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      seats,
      reshuffle
    });
    if (firstGame) {
      seats = order;
      askOrder = true;
      keepChoice = null;
    }
    game = createInitialState(order, { foulRule });
    clearWin();
    session.phase = 'game';
    showToast(get(t)('chicago.toast.starts', { values: { name: order[0] } }));
  }

  // ── Partie suivante d'un match : garder l'ordre ou le retirer ──
  let orderOpen = $state(false);
  let orderDontAsk = $state(false);
  let nextBreaker = $state('');

  function requestNextGame() {
    const { match } = session;
    const asks = match.isActive && match.results.length > 0 && randomizeOrder && picks.length >= 3;
    if (!asks) return startGame();
    if (!askOrder) return startGame(keepChoice === true);
    nextBreaker = matchOrder(playerNames(), {
      match,
      randomize: randomizeOrder,
      breakOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      seats
    })[0];
    orderDontAsk = false;
    orderOpen = true;
  }

  function chooseOrder(reshuffle) {
    orderOpen = false;
    if (orderDontAsk) {
      askOrder = false;
      keepChoice = reshuffle;
    }
    startGame(reshuffle);
  }

  function handleLaunch() {
    seats = null;
    session.beginMatch(matchMode, playerNames(), matchTotalGames);
    startGame();
  }

  // ── Empocher une bille ────────────────────────────────
  function onPocketBall(n) {
    const playerName = game.players[game.currentIndex].name;
    const { newState, outcome } = pocketBall(game, n);
    game = newState;
    if (!endIfOver(outcome) && outcome.kind === 'continue') {
      showToast(get(t)('chicago.toast.points', { values: { n, name: playerName } }));
    }
  }

  const scoresOf = () => Object.fromEntries(game.players.map((p) => [p.name, p.score]));
  const extrasOf = () =>
    Object.fromEntries(game.players.map((p) => [p.name, { breakMax: bestBreakOf(p) }]));
  const byScore = (a, b) => b.score - a.score;
  const several = () => game.players.length > 2;

  /** Partie (ou place) terminée : on la clôt. Renvoie true si c'est le cas. */
  function endIfOver(outcome) {
    if (outcome.kind === 'win') {
      onArrival();
      return true;
    }
    if (outcome.kind === 'settled') {
      onSettled(outcome.ranking);
      return true;
    }
    return false;
  }

  /** Le joueur actif atteint l'objectif : il prend la place suivante. */
  function onArrival() {
    const player = game.players[game.currentIndex];
    const a = chicagoArrival(game);
    showWin(player, a.place, false, several() ? ranking(a.preview.players, byScore) : []);
    if (a.place > 1) {
      session.finishPlace({
        history: { places: a.places, scores: scoresOf(), extras: extrasOf() },
        continuePlace: a.continuePlace
      });
      return;
    }
    finishGame([player.name], several() ? a.places : null, a.continuePlace);
  }

  /**
   * Plus personne ne peut atteindre l'objectif, et l'ordre ne peut plus
   * changer : les joueurs restants sont classés au score.
   */
  function onSettled(rest) {
    const arrived = placesOf(game.players);
    const places = [...arrived, ...clearPlaces(rest)];
    const top = rest.filter((p) => p.score === rest[0].score);
    const board = several()
      ? ranking(
          game.players.map((p) =>
            p.place || !places.includes(p.name) ? p : { ...p, place: places.indexOf(p.name) + 1 }
          ),
          byScore
        )
      : [];
    showWin(top[0], arrived.length + 1, top.length > 1, board, true);
    if (arrived.length > 0) {
      session.finishPlace({
        history: { places, scores: scoresOf(), extras: extrasOf() },
        continuePlace: 0
      });
      return;
    }
    finishGame(
      top.map((p) => p.name),
      several() ? places : null,
      0
    );
  }

  function showWin(player, place, draw, board, settled = false) {
    winName = draw ? '' : player.name;
    winPlace = place;
    winDraw = draw;
    winScore = player.score;
    winBreak = bestBreakOf(player);
    winSettled = settled;
    winRanking = board;
  }

  function finishGame(winners, places, continuePlace) {
    session.finish({
      continuePlace,
      history: {
        players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
        winners,
        ...(places ? { places } : {}),
        scores: scoresOf(),
        extras: extrasOf()
      },
      match: {
        winners,
        allScores: game.players.map((p) => ({ name: p.name, score: p.score }))
      }
    });
  }

  // ── Faute (variante « perdue ») ───────────────────────
  // On sélectionne les billes tombées pendant la faute : elles sortent de
  // la table sans points, et la main passe.
  let foulOpen = $state(false);
  const foulBalls = new SvelteSet();

  function openFoul() {
    foulBalls.clear();
    foulOpen = true;
  }

  function toggleFoulBall(n) {
    if (foulBalls.has(n)) foulBalls.delete(n);
    else foulBalls.add(n);
  }

  function confirmFoul() {
    const { newState, outcome } = foulLost(game, [...foulBalls]);
    game = newState;
    foulOpen = false;
    if (endIfOver(outcome)) return;
    showToast(
      get(t)('chicago.toast.foul', { values: { name: game.players[game.currentIndex].name } })
    );
  }

  // ── Passer la main ────────────────────────────────────
  function onEndTurn() {
    game = endTurn(game);
    showToast(get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } }));
  }

  // ── Annuler (en jeu) ──────────────────────────────────
  function onUndo() {
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  const target = $derived(game ? targetOf(game) : chicagoTarget(count));
  const progressPct = (p) => Math.min(100, Math.round((p.score / target) * 100));

  // Contenu de l'écran de fin
  const winTrophy = $derived(winDraw ? '🤝' : winPlace > 1 ? medal(winPlace) : '🏆');
  const winTitle = $derived(winDraw ? $t('chicago.drawName') : winName);
  const winSub = $derived(
    winDraw
      ? $t('chicago.drawSub', { values: { score: winScore } })
      : winSettled && several()
        ? $t('chicago.settledSub', { values: { target } })
        : winPlace > 1
          ? $t('win.placeSub', { values: { place: winPlace } })
          : $t('chicago.winSub', { values: { score: winScore, breakMax: winBreak } })
  );
</script>

<!-- ===== PHASE SETUP ===== -->
{#if session.phase === 'setup'}
  <div class="setup">
    <h1>
      <img src={asset('assets/3_billes_americain.png')} alt="" class="icon-title" />
      {$t('games.names.chicago')}
    </h1>
    <div class="setup-sub">{$t('setup.configuration')}</div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={CHICAGO_MIN_PLAYERS}
        max={CHICAGO_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />
      <div class="setup-tip chicago-target-tip">
        {$t('chicago.targetTip', { values: { target: chicagoTarget(count) } })}
      </div>

      <PlayerSetupList bind:picks {count} />

      <div class="ns-label" style="margin:14px 0 10px;">{$t('chicago.foulRule')}</div>
      <div class="toggle-group">
        <button
          class="toggle-btn"
          class:active={foulRule === 'respot'}
          onclick={() => (foulRule = 'respot')}
        >
          {$t('chicago.foulRespot')}
        </button>
        <button
          class="toggle-btn"
          class:active={foulRule === 'lost'}
          onclick={() => (foulRule = 'lost')}
        >
          {$t('chicago.foulLost')}
        </button>
      </div>
      <div class="setup-tip">
        {foulRule === 'respot' ? $t('chicago.foulRespotTip') : $t('chicago.foulLostTip')}
      </div>

      <MatchSetup
        bind:randomizeOrder
        bind:matchMode
        bind:totalGames={matchTotalGames}
        bind:breakOrder
      />

      <button class="btn-main btn-gold" onclick={handleLaunch}>
        {matchMode ? $t('setup.launchMatch') : $t('setup.launchGame')}
      </button>
      <button class="btn-main btn-gray" onclick={() => goto(resolve('/(shell)'))}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ===== PHASE GAME ===== -->
{#if session.phase === 'game' && game}
  <div class="game">
    <GameLayout
      tipsId="chicago"
      title={$t('games.names.chicago')}
      icon={asset('assets/3_billes_americain.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Cartes de score -->
      <div class="chicago-scores" class:grid={game.players.length > 2}>
        {#each game.players as player, i (i)}
          <div
            class="chicago-score-card"
            class:active-card={game.currentIndex === i}
            class:arrived={player.place}
          >
            <div class="chicago-player-name" class:chicago-active={game.currentIndex === i}>
              {#if player.place}<span class="chicago-medal">{medal(player.place)}</span>{/if}
              {player.name}
            </div>
            <div class="chicago-score" class:chicago-active={game.currentIndex === i}>
              {player.score}
            </div>
            <div class="chicago-progress-bar">
              <div class="chicago-progress-fill" style="width: {progressPct(player)}%"></div>
            </div>
            <div class="chicago-target">/ {target}</div>
            <div class="chicago-best-break">
              {$t('chicago.bestBreak', { values: { n: bestBreakOf(player) } })}
            </div>
          </div>
        {/each}
      </div>
      <div class="chicago-break-now">
        {$t('chicago.currentBreak', { values: { n: currentBreakOf(game) } })}
      </div>

      <!-- Triangle de billes : utilise le composant BallButton partagé -->
      <div class="chicago-triangle-wrap">
        <div class="chicago-triangle">
          {#each CHICAGO_TRIANGLE as row, r (r)}
            <div class="chicago-row">
              {#each row as n (n)}
                {@const lost = game.lostBalls?.has(n)}
                <span class="chicago-ball" class:lost>
                  <BallButton
                    src={dynamicAsset(`assets/bille_${n}.png`)}
                    alt={lost
                      ? $t('chicago.lostBall', { values: { n } })
                      : $t('common.ballN', { values: { n } })}
                    pocketed={isOut(game, n)}
                    onclick={() => onPocketBall(n)}
                  />
                </span>
              {/each}
            </div>
          {/each}
        </div>
      </div>

      {#snippet footer()}
        <div class="game-bottombar">
          {#if game.foulRule === 'lost'}
            <button class="btn-fault" onclick={openFoul}>{$t('cutthroat.faultBtn')}</button>
          {/if}
          <button class="btn-next" onclick={onEndTurn}>{$t('setup.next')}</button>
        </div>
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ===== FAUTE : billes perdues ===== -->
<Overlay open={foulOpen} onclose={() => (foulOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('chicago.foulTitle')}</h2>
    <div class="chicago-foul-hint">{$t('chicago.foulHint')}</div>
    <div class="chicago-triangle chicago-foul-triangle">
      {#each CHICAGO_TRIANGLE as row, r (r)}
        <div class="chicago-row">
          {#each row as n (n)}
            {#if !isOut(game, n)}
              <BallButton
                src={dynamicAsset(`assets/bille_${n}.png`)}
                alt={$t('common.ballN', { values: { n } })}
                size={42}
                selected={foulBalls.has(n)}
                onclick={() => toggleFoulBall(n)}
              />
            {/if}
          {/each}
        </div>
      {/each}
    </div>
  {/if}
  {#snippet footer()}
    <button class="btn-main btn-gold" onclick={confirmFoul}>
      {foulBalls.size
        ? $t('chicago.foulConfirm', { values: { n: foulBalls.size } })
        : $t('chicago.foulConfirmNone')}
    </button>
    <button class="btn-main btn-gray" onclick={() => (foulOpen = false)}>
      {$t('common.cancel')}
    </button>
  {/snippet}
</Overlay>

<!-- ===== VICTOIRE / ÉGALITÉ, RÉCAP DE MATCH, RÉCAP FINAL ===== -->
<SessionOverlays
  {session}
  trophy={winTrophy}
  name={winTitle}
  sub={winSub}
  canUndo={game?.history?.length > 0}
>
  {#if winRanking.length > 0}
    <div class="chicago-ranking">
      {#each winRanking as p (p.name)}
        <div class="chicago-ranking-row" class:winner={p.name === winName}>
          <span class="chicago-rank-medal">{p.place ? medal(p.place) : '•'}</span>
          <span class="chicago-rank-name">{p.name}</span>
          <span class="chicago-rank-score">{$t('chicago.points', { values: { n: p.score } })}</span>
          <span class="chicago-rank-break">🏅 {bestBreakOf(p)}</span>
        </div>
      {/each}
    </div>
  {/if}
</SessionOverlays>

<!-- ===== MATCH : ORDRE DE LA PARTIE SUIVANTE ===== -->
<Overlay open={orderOpen} onclose={() => chooseOrder(false)}>
  <h2 style="text-align:center;margin-bottom:6px;">{$t('chicago.orderTitle')}</h2>
  <div class="chicago-order-hint">
    {$t('chicago.orderBreaker', { values: { name: nextBreaker } })}
  </div>
  <label class="chicago-order-dontask">
    <input type="checkbox" bind:checked={orderDontAsk} />
    {$t('chicago.orderDontAsk')}
  </label>
  {#snippet footer()}
    <button class="btn-main btn-gold" onclick={() => chooseOrder(true)}>
      {$t('chicago.orderNew')}
    </button>
    <button class="btn-main btn-gray" onclick={() => chooseOrder(false)}>
      {$t('chicago.orderKeep')}
    </button>
  {/snippet}
</Overlay>

<!-- ===== OVERLAY RÈGLES ===== -->
<RulesViewer gameId="chicago" open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  /* ===== Layout général ===== */

  /* ===== Setup ===== */

  /* ===== Cartes de score ===== */
  .chicago-scores {
    display: flex;
    justify-content: space-between;
    align-items: stretch;
    gap: 12px;
    margin-bottom: 16px;
  }

  .chicago-score-card {
    flex: 1;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 16px;
    padding: 14px 10px 10px;
    text-align: center;
    transition: border-color 0.3s;
  }

  /* 3 ou 4 joueurs : grille de 2 colonnes, cartes plus compactes */
  .chicago-scores.grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .chicago-scores.grid .chicago-score-card {
    padding: 10px 8px 8px;
  }
  .chicago-scores.grid .chicago-score {
    font-size: 32px;
  }
  .chicago-scores.grid .chicago-best-break {
    margin-top: 4px;
  }
  .chicago-score-card.arrived {
    opacity: 0.55;
  }
  .chicago-medal {
    margin-right: 4px;
  }

  .chicago-score-card.active-card {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.25);
  }

  .chicago-player-name {
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.6);
    margin-bottom: 6px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chicago-player-name.chicago-active {
    color: var(--color-gold);
    font-weight: bold;
  }

  .chicago-score {
    font-size: 42px;
    font-weight: bold;
    color: white;
    line-height: 1;
  }
  .chicago-score.chicago-active {
    color: var(--color-gold);
    text-shadow: 0 0 20px rgba(var(--color-gold-rgb), 0.5);
  }

  .chicago-target {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.3);
    margin-top: 4px;
  }

  .chicago-best-break {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.6);
    margin-top: 6px;
  }

  .chicago-break-now {
    text-align: center;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.85);
    margin: -6px 0 12px;
  }

  .chicago-progress-bar {
    height: 4px;
    background: rgba(var(--color-text-rgb), 0.1);
    border-radius: 4px;
    margin-top: 8px;
    overflow: hidden;
  }
  .chicago-progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--color-gold), #ffa500);
    border-radius: 4px;
    transition: width 0.4s ease;
  }

  /* ===== Triangle de billes ===== */
  .chicago-triangle-wrap {
    background: rgba(0, 0, 0, 0.2);
    border-radius: 18px;
    padding: 18px 10px;
    margin-bottom: 14px;
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
  }

  .chicago-row {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin-bottom: 6px;
  }

  /* Bille perdue sur faute : grisée et barrée */
  .chicago-ball {
    position: relative;
    display: inline-block;
  }
  .chicago-ball.lost::after {
    content: '✕';
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 34px;
    font-weight: bold;
    color: #ff5a5a;
    text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
    pointer-events: none;
  }

  /* ===== Fenêtre Faute ===== */
  .chicago-foul-hint {
    text-align: center;
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    margin-bottom: 14px;
  }
  .chicago-foul-triangle .chicago-row {
    gap: 4px;
    margin-bottom: 4px;
  }

  /* ===== Classement (écran de fin, 3 ou 4 joueurs) ===== */
  .chicago-ranking {
    margin: 10px 0 4px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .chicago-ranking-row {
    display: grid;
    grid-template-columns: 28px 1fr auto auto;
    gap: 8px;
    align-items: center;
    padding: 6px 10px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.2);
    font-size: 14px;
  }
  .chicago-ranking-row.winner {
    color: var(--color-gold);
    font-weight: bold;
  }
  .chicago-rank-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
  }
  .chicago-rank-break {
    color: rgba(var(--color-text-rgb), 0.6);
    font-size: 12px;
  }

  /* ===== Fenêtre « Ordre de la partie suivante » ===== */
  .chicago-order-hint {
    text-align: center;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.75);
    margin-bottom: 14px;
  }
  .chicago-order-dontask {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.7);
  }
  .chicago-order-dontask input {
    width: 18px;
    height: 18px;
    accent-color: var(--color-gold);
  }

  /* ===== Barre du bas ===== */

  .btn-next {
    width: 100%;
    padding: 15px;
    font-size: 16px;
  }
</style>
