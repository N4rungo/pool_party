<!--
  Page complète du Casin.

  Phases :
   - 'setup1' → nb joueurs + X global
   - 'setup2' → noms
   - 'setup3' → recap avec X individuel
   - 'game'   → scoreboard + grille des 9 actions cliquables
   - 'win'    → WinOverlay
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import PlayerCountHint from '#lib/components/PlayerCountHint.svelte';
  import NumberSelector from '#lib/components/NumberSelector.svelte';
  import PlayerSetupList from '#lib/components/PlayerSetupList.svelte';
  import RecapList from '#lib/components/RecapList.svelte';
  import MatchSetup from '#lib/components/MatchSetup.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { arrival, finishPlayer, medal, ranking } from '#lib/games/places.js';
  import PlaceRanking from '#lib/components/PlaceRanking.svelte';
  import { nameSetup, profilesByName, resizeSetup } from '#lib/session/setup.js';
  import { createOrderPrompt } from '#lib/session/orderPrompt.svelte.js';
  import NextOrderDialog from '#lib/components/NextOrderDialog.svelte';
  import { showToast } from '#lib/stores/toast.js';
  import {
    CASIN_ACTIONS,
    CASIN_MIN_PLAYERS,
    CASIN_MAX_PLAYERS,
    CASIN_DEFAULT_X,
    CASIN_MIN_X,
    CASIN_MAX_X,
    createInitialState,
    doAction,
    isBlocked,
    neutralShot,
    nextPlayer,
    undo,
    doneCount
  } from '#lib/games/casin.js';

  const EMOJIS = ['🟡', '🔵', '🔴', '⚪', '🟠', '🟣', '🟤', '🟢'];

  // ── Session (phase, fin de partie, match) ──────────────
  const session = createGameSession({
    gameId: 'casin',
    initialPhase: 'setup1',
    startNext: requestNextGame,
    onUndo: () => {
      game = undo(game);
      winnerName = null;
    },
    // le joueur arrivé sort du jeu, le tour passe au suivant
    onContinue: () => {
      game = finishPlayer(game, game.currentIndex);
      winnerName = null;
      showToast(
        get(t)('casin.toast.turn', { values: { name: game.players[game.currentIndex].name } })
      );
    },
    persist: {
      snapshot: () => ({
        game,
        ...orderPrompt.snapshot(),
        picks,
        setupPlayers,
        randomizeOrder,
        breakOrder,
        picksMap
      }),
      restore: (d) => {
        orderPrompt.restore(d);
        ({ game, picks, setupPlayers, randomizeOrder, breakOrder, picksMap } = d);
        count = setupPlayers.length;
        winnerName = null;
      },
      players: () => game.players.map((p) => p.name)
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── Setup ──────────────────────────────────────────────
  let matchMode = $state(false);
  let matchTotalGames = $state(3);
  let breakOrder = $state('alternate');
  let picks = $state([]);
  let picksMap = {};

  let count = $state(CASIN_MIN_PLAYERS);
  let globalX = $state(CASIN_DEFAULT_X);
  let randomizeOrder = $state(true);
  let setupPlayers = $state([]);

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    if (session.resume()) return;
    const pending = session.pendingMatch();
    if (!pending) return;
    count = pending.players.length;
    setupPlayers = pending.players.map((name) => ({ name, x: CASIN_DEFAULT_X }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = pending.players.map((name) => ({ name, profileId: null }));
    startGame();
  });

  function gotoSetup2() {
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count, { x: globalX }));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    setupPlayers = nameSetup(setupPlayers, picks, (i) =>
      get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    );
    session.phase = 'setup3';
  }

  function updatePlayerX(i, newX) {
    setupPlayers[i] = { ...setupPlayers[i], x: newX };
  }

  function launch() {
    orderPrompt.reset();
    session.beginMatch(
      matchMode,
      setupPlayers.map((p) => p.name),
      matchTotalGames
    );
    startGame();
  }

  // ── Partie ─────────────────────────────────────────────
  let game = $state.raw(null);
  let winnerName = $state(null);
  let rulesOpen = $state(false);

  /** Ordre entre les parties d'un match, et la question « Ordre de jeu ». */
  const orderPrompt = createOrderPrompt(session);

  // Partie suivante d'un match : à 3 joueurs ou plus avec l'ordre aléatoire,
  // on demande s'il faut garder l'ordre ou le retirer au sort
  function requestNextGame() {
    orderPrompt.nextGame({
      players: $state.snapshot(setupPlayers),
      randomize: randomizeOrder,
      breakOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      start: startGame
    });
  }

  function startGame(reshuffle = false) {
    picksMap = profilesByName(picks);
    const order = orderPrompt.arrange($state.snapshot(setupPlayers), {
      randomize: randomizeOrder,
      breakOrder,
      // ordre de la partie qui vient de se terminer (match)
      previous: game?.players.map((p) => p.name) ?? null,
      reshuffle
    });
    game = createInitialState(order);
    winnerName = null;
    session.phase = 'game';
    showToast(get(t)('casin.toast.turn', { values: { name: game.players[0].name } }));
  }

  let winnerPlace = $state(1);
  /** @type {{ name: string, place?: number, score: string }[]} */
  let winnerRows = $state.raw([]);
  /** Classement des joueurs pas encore arrivés : actions finies, puis réussites. */
  const total = (p) => Object.values(p.scores).reduce((sum, n) => sum + n, 0);
  const byProgress = (a, b) => doneCount(b) - doneCount(a) || total(b) - total(a);

  function onDoAction(actionId) {
    const { newState, outcome } = doAction(game, actionId);
    game = newState;

    if (outcome.kind === 'closed') {
      showToast(get(t)('casin.alreadyDone'));
    } else if (outcome.kind === 'win') {
      const a = arrival(game);
      winnerName = outcome.winner.name;
      winnerPlace = a.place;
      winnerRows = ranking(a.preview.players, byProgress).map((p) => ({
        name: p.name,
        place: p.place,
        score: `${doneCount(p)} / ${CASIN_ACTIONS.length}`
      }));
      const scores = Object.fromEntries(game.players.map((p) => [p.name, doneCount(p)]));
      if (a.place > 1) {
        session.finishPlace({
          history: { places: a.places, scores },
          continuePlace: a.continuePlace
        });
        return;
      }
      session.finish({
        continuePlace: a.continuePlace,
        history: {
          players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners: [outcome.winner.name],
          places: a.places,
          scores
        },
        match: {
          winners: [outcome.winner.name],
          allScores: game.players.map((p) => ({ name: p.name, score: doneCount(p) }))
        }
      });
    } else if (outcome.kind === 'scored') {
      showToast(
        get(t)('casin.actionDone', {
          values: { label: get(t)('casin.actions.' + outcome.actionId) }
        })
      );
    }
  }

  function onNeutralShot() {
    const { newState, outcome } = neutralShot(game);
    game = newState;
    if (outcome.kind === 'reset') {
      showToast(get(t)('casin.neutralResetToast'));
    } else {
      showToast(get(t)('casin.neutralNoneToast'));
    }
  }

  function onNextPlayer() {
    game = nextPlayer(game);
    showToast(get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } }));
  }

  function onUndo() {
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  const activePlayer = $derived(game ? game.players[game.currentIndex] : null);
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 1);
</script>

<!-- ============== SETUP 1 ============== -->
{#if session.phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src={asset('assets/3_billes_check.png')} alt="" class="icon-title" />
      {$t('games.names.casin')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={CASIN_MIN_PLAYERS}
        max={CASIN_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />
      <PlayerCountHint gameId="casin" {count} />

      <div class="sep"></div>

      <NumberSelector
        bind:value={globalX}
        min={CASIN_MIN_X}
        max={CASIN_MAX_X}
        label={$t('casin.repetitionsLabel')}
      />
      <div class="setup-tip">
        {$t('casin.repetitionsTip')}
      </div>

      <button class="btn-main btn-gold" onclick={gotoSetup2}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" onclick={() => goto(resolve('/(shell)'))}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 2 ============== -->
{#if session.phase === 'setup2'}
  <div class="setup">
    <h1>
      <img src={asset('assets/3_billes_check.png')} alt="" class="icon-title" />
      {$t('games.names.casin')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 2, total: 3 } })} — {$t('setup.playerNames')}
    </div>

    <div class="popup-box setup-box">
      <PlayerSetupList bind:picks count={setupPlayers.length} />

      <button class="btn-main btn-gold" onclick={gotoSetup3}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" onclick={() => (session.phase = 'setup1')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 3 ============== -->
{#if session.phase === 'setup3'}
  <div class="setup">
    <h1>
      <img src={asset('assets/3_billes_check.png')} alt="" class="icon-title" />
      {$t('games.names.casin')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="casin-target-title">{$t('casin.targetPerPlayer')}</div>
      <div class="casin-target-sub">{$t('casin.targetPerPlayerSub')}</div>

      <RecapList players={setupPlayers}>
        {#snippet extra(player, i)}
          <NumberSelector
            value={player.x}
            min={CASIN_MIN_X}
            max={CASIN_MAX_X}
            onchange={(v) => updatePlayerX(i, v)}
          />
        {/snippet}
      </RecapList>

      <MatchSetup
        bind:randomizeOrder
        bind:matchMode
        bind:totalGames={matchTotalGames}
        bind:breakOrder
      />

      <button class="btn-main btn-gold" onclick={launch}>
        {matchMode ? $t('setup.launchMatch') : $t('setup.launchGame')}
      </button>
      <button class="btn-main btn-gray" onclick={() => (session.phase = 'setup2')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== GAME ============== -->
{#if session.phase === 'game' && game && activePlayer}
  <div class="game">
    <GameLayout
      tipsId="casin"
      title={$t('games.names.casin')}
      icon={asset('assets/3_billes_check.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Scoreboard compact -->
      {#if game.players.length === 2}
        <div class="casin-scores-2p">
          {#each game.players as player, i (i)}
            {@const isActive = i === game.currentIndex}
            {@const blockedAction =
              isActive && player.lastAction && player.scores[player.lastAction] < player.x
                ? CASIN_ACTIONS.find((a) => a.id === player.lastAction)
                : null}
            <div class="casin-card-2p" class:casin-card-active={isActive}>
              <div class="casin-card-emoji">{EMOJIS[i % EMOJIS.length]}</div>
              <div class="casin-card-name">{player.name}</div>
              <div class="casin-card-progress">
                <span class="casin-card-score-val">{doneCount(player)}</span>
                <span class="casin-card-total">/ {CASIN_ACTIONS.length}</span>
              </div>
              {#if blockedAction}
                <div class="casin-blocked-badge">
                  {$t('casin.blockedBadge', {
                    values: { action: $t('casin.actions.' + blockedAction.id) }
                  })}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <div class="casin-scoreboard" style="--tab-cols: {tabCols}">
          {#each game.players as player, i (i)}
            {@const isActive = i === game.currentIndex}
            {@const blockedAction =
              isActive && player.lastAction && player.scores[player.lastAction] < player.x
                ? CASIN_ACTIONS.find((a) => a.id === player.lastAction)
                : null}
            <div
              class="casin-score-card"
              class:active={isActive}
              class:finished={!!player.place}
              aria-current={isActive ? 'true' : undefined}
            >
              <span class="casin-score-emoji">
                {player.place ? medal(player.place) : EMOJIS[i % EMOJIS.length]}
              </span>
              <span class="casin-score-name">{player.name}</span>
              {#if blockedAction}
                <span class="casin-blocked-badge">
                  {$t('casin.blockedBadge', {
                    values: { action: $t('casin.actions.' + blockedAction.id) }
                  })}
                </span>
              {/if}
              <span class="casin-score-progress">{doneCount(player)} / {CASIN_ACTIONS.length}</span>
            </div>
          {/each}
        </div>
      {/if}

      <!-- Grille des actions -->
      <div class="casin-grid">
        {#each CASIN_ACTIONS as action (action.id)}
          {@const count = activePlayer.scores[action.id]}
          {@const closed = count >= activePlayer.x}
          {@const blocked = isBlocked(activePlayer, action.id)}
          {@const disabled = closed || blocked}
          <button
            class="casin-action-btn"
            class:closed
            class:blocked
            {disabled}
            title={$t('casin.actions.' + action.id + 'Desc')}
            onclick={() => onDoAction(action.id)}
          >
            <span class="casin-action-icon">{action.icon}</span>
            <span class="casin-action-label">{$t('casin.actions.' + action.id)}</span>
            <div class="casin-pips">
              {#each Array(activePlayer.x) as _, h}
                <span class="casin-pip" class:filled={h < count}></span>
              {/each}
            </div>
          </button>
        {/each}
      </div>

      {#snippet footer()}
        <div class="game-bottombar">
          <button class="btn-neutral" onclick={onNeutralShot}>{$t('casin.neutralShot')}</button>
          <button class="btn-next" onclick={onNextPlayer}>{$t('setup.next')}</button>
        </div>
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ============== FIN DE PARTIE / MATCH ============== -->
<NextOrderDialog prompt={orderPrompt} />

<SessionOverlays
  {session}
  trophy={winnerPlace > 1 ? medal(winnerPlace) : '🏆'}
  name={winnerName}
  sub={winnerPlace > 1
    ? $t('win.placeSub', { values: { place: winnerPlace } })
    : $t('casin.winSub')}
  canUndo={game?.history?.length > 0}
>
  <PlaceRanking rows={winnerRows} highlight={winnerName} />
</SessionOverlays>

<!-- ============== RULES ============== -->
<RulesViewer gameId="casin" open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  .casin-target-title {
    font-size: 22px;
    color: var(--color-gold);
    text-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.4);
    text-align: center;
    margin-bottom: 4px;
  }

  .casin-target-sub {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    text-align: center;
    margin-bottom: 12px;
  }

  /* ── 2 joueurs : cartes style Chicago ── */
  .casin-scores-2p {
    display: flex;
    gap: 12px;
    margin-bottom: 10px;
  }

  .casin-card-2p {
    flex: 1;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 16px;
    padding: 14px 10px 12px;
    text-align: center;
    transition:
      border-color 0.3s,
      box-shadow 0.3s;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .casin-card-2p.casin-card-active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.25);
  }

  .casin-card-emoji {
    font-size: 22px;
  }

  .casin-card-name {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .casin-card-2p.casin-card-active .casin-card-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .casin-card-progress {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 3px;
    line-height: 1;
  }

  .casin-card-score-val {
    font-size: 28px;
    font-weight: bold;
    color: white;
  }

  .casin-card-2p.casin-card-active .casin-card-score-val {
    color: var(--color-gold);
    text-shadow: 0 0 20px rgba(var(--color-gold-rgb), 0.4);
  }

  .casin-card-total {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.35);
    font-weight: normal;
  }

  /* ===== Scoreboard ===== */
  .casin-scoreboard {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 10px;
  }

  @media (min-width: 700px) {
    .casin-scoreboard {
      display: grid;
      grid-template-columns: repeat(var(--tab-cols, 1), 1fr);
      gap: 6px;
    }
  }

  .casin-score-card {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.06);
    border-radius: 10px;
    padding: 6px 10px;
    font-size: 13px;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
  }

  /* arrivé (partie continuée) : ne joue plus */
  .casin-score-card.finished {
    opacity: 0.45;
  }

  .casin-score-card.active {
    border-color: var(--color-gold);
    box-shadow: 0 0 12px rgba(var(--color-gold-rgb), 0.2);
  }

  .casin-score-emoji {
    font-size: 16px;
    width: 22px;
    text-align: center;
    flex-shrink: 0;
  }

  .casin-score-name {
    flex: 1;
    color: rgba(var(--color-text-rgb), 0.85);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .casin-score-card.active .casin-score-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .casin-score-progress {
    font-weight: bold;
    color: white;
  }

  .casin-blocked-badge {
    font-size: 11px;
    color: #ff8a8a;
    background: rgba(255, 100, 100, 0.12);
    border-radius: 6px;
    padding: 2px 6px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  /* ===== Grille 9 actions ===== */
  .casin-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }

  .casin-action-btn {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 14px;
    padding: 10px 6px 8px;
    color: white;
    font-family: inherit;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    transition:
      transform 0.1s,
      border-color 0.15s,
      box-shadow 0.15s,
      opacity 0.2s;
    -webkit-tap-highlight-color: transparent;
  }

  .casin-action-btn:active:not(:disabled) {
    transform: scale(0.97);
  }

  .casin-action-btn:not(:disabled):hover {
    border-color: rgba(var(--color-gold-rgb), 0.6);
    box-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.15);
  }

  .casin-action-btn.closed {
    opacity: 0.45;
    cursor: default;
    background: rgba(var(--color-gold-rgb), 0.1);
    border-color: rgba(var(--color-gold-rgb), 0.4);
  }

  .casin-action-btn.blocked {
    opacity: 0.35;
    cursor: not-allowed;
    background: rgba(255, 100, 100, 0.1);
    border-color: rgba(255, 100, 100, 0.3);
  }

  .casin-action-icon {
    font-size: 24px;
    line-height: 1;
  }

  .casin-action-label {
    font-size: 12px;
    font-weight: bold;
    color: rgba(var(--color-text-rgb), 0.9);
    text-align: center;
  }

  .casin-pips {
    display: flex;
    gap: 3px;
    margin-top: 2px;
  }

  .casin-pip {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: rgba(var(--color-text-rgb), 0.15);
    border: 1px solid rgba(var(--color-text-rgb), 0.2);
    transition: background 0.2s;
  }

  .casin-pip.filled {
    background: var(--color-gold);
    border-color: var(--color-gold-light);
    box-shadow: 0 0 4px rgba(var(--color-gold-rgb), 0.6);
  }

  /* ===== Bottombar ===== */

  .btn-neutral {
    flex: 1;
    padding: 14px;
    background: rgba(var(--color-text-rgb), 0.1);
    color: rgba(var(--color-text-rgb), 0.85);
    border: 1px solid rgba(var(--color-text-rgb), 0.2);
    border-radius: 50px;
    font-family: inherit;
    font-size: 15px;
    font-weight: bold;
    cursor: pointer;
    transition: background 0.15s;
  }
  .btn-neutral:hover {
    background: rgba(var(--color-text-rgb), 0.15);
  }
</style>
