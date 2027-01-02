<!--
  Page des jeux comptés par séries jusqu'à un score cible : 14-1 continu et
  carambole (config dans breakGames.js).

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
   - 'setup1' → nb joueurs + score commun
   - 'setup2' → noms
   - 'setup3' → recap avec score modifiable individuellement
   - 'game'   → scoreboard + sélecteur de break + boutons Faute (14-1) / Suivant
   - 'win'    → WinOverlay avec ranking final en contenu
-->
<script>
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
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
  import { nameSetup, profilesByName, resizeSetup } from '#lib/session/setup.js';
  import { createOrderPrompt } from '#lib/session/orderPrompt.svelte.js';
  import NextOrderDialog from '#lib/components/NextOrderDialog.svelte';
  import { showToast } from '#lib/stores/toast.js';

  /** @type {{ config: import('./breakGames.js').BreakGameConfig }} */
  let { config } = $props();

  const EMOJIS = ['🟡', '🔵', '🔴', '⚪', '🟠', '🟣', '🟤', '🟢'];
  /** Clé i18n propre au jeu : `straightpool.winSub`, `carom.winSub`… */
  const k = (key) => `${config.id}.${key}`;
  const icon = $derived(dynamicAsset(`assets/${config.icon}`));
  // La config ne change pas pendant la vie de la page.
  // svelte-ignore state_referenced_locally
  const { logic, limits } = config;

  // ── Session (phase, fin de partie, match) ──────────────
  // svelte-ignore state_referenced_locally
  const session = createGameSession({
    gameId: config.id,
    initialPhase: 'setup1',
    startNext: requestNextGame,
    onUndo: () => {
      game = logic.undo(game);
      winnerName = null;
      winnerRanking = [];
    },
    // le joueur arrivé sort du jeu, le tour passe au suivant (break remis à 0)
    onContinue: () => {
      game = finishPlayer(game, game.currentIndex, { currentBreak: 0 });
      winnerName = null;
      winnerRanking = [];
      showToast(
        get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } })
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
        winnerRanking = [];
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
  let picks = $state([]);
  let picksMap = {};

  let count = $state(2);
  let defaultTarget = $state(limits.defaultTarget);
  let randomizeOrder = $state(true);
  let breakOrder = $state('alternate');
  let setupPlayers = $state([]);

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    if (session.resume()) return;
    const pending = session.pendingMatch();
    if (!pending) return;
    count = pending.players.length;
    setupPlayers = pending.players.map((name) => ({ name, target: limits.defaultTarget }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = pending.players.map((name) => ({ name, profileId: null }));
    startGame();
  });

  function gotoSetup2() {
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count, { target: defaultTarget }));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    setupPlayers = nameSetup(setupPlayers, picks, (i) =>
      get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    );
    session.phase = 'setup3';
  }

  function updatePlayerTarget(i, newTarget) {
    setupPlayers[i] = { ...setupPlayers[i], target: newTarget };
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
  let winnerRanking = $state.raw([]);
  let winnerPlace = $state(1);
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
    game = logic.createInitialState(order);
    winnerName = null;
    winnerRanking = [];
    session.phase = 'game';
    showToast(get(t)(k('toast.starts'), { values: { name: game.players[0].name } }));
  }

  function onIncBreak() {
    const { newState, outcome } = logic.incBreak(game);
    game = newState;
    if (outcome.kind !== 'win') return;
    const a = arrival(game);
    winnerName = outcome.winner.name;
    winnerPlace = a.place;
    winnerRanking = ranking(a.preview.players, (x, y) => y.score - x.score);
    const scores = Object.fromEntries(game.players.map((p) => [p.name, p.score]));
    const extras = Object.fromEntries(game.players.map((p) => [p.name, { breakMax: p.bestBreak }]));
    if (a.place > 1) {
      // partie continuée : une place de plus
      session.finishPlace({
        history: { places: a.places, scores, extras },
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
        scores,
        extras
      },
      match: {
        winners: [outcome.winner.name],
        allScores: game.players.map((p) => ({ name: p.name, score: p.score }))
      }
    });
  }

  function onDecBreak() {
    game = logic.decBreak(game);
  }

  function onPassTurn() {
    game = logic.passTurn(game);
    showToast(get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } }));
  }

  function onFault() {
    game = logic.fault(game);
    showToast(get(t)(k('toast.fault')));
  }

  function onUndo() {
    game = logic.undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  const progressPct = (p) => Math.min(100, Math.max(0, (p.score / p.target) * 100));
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 1);
  const activePlayer = $derived(game ? game.players[game.currentIndex] : null);
</script>

{#snippet setupTitle()}
  <h1>
    <img src={icon} alt="" class="icon-title" />
    {$t('games.names.' + config.id)}
  </h1>
{/snippet}

<!-- ============== SETUP 1 ============== -->
{#if session.phase === 'setup1'}
  <div class="setup">
    {@render setupTitle()}
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={limits.minPlayers}
        max={limits.maxPlayers}
        label={$t('setup.playerCount')}
      />
      <PlayerCountHint gameId={config.id} {count} />

      <div class="sep"></div>

      <NumberSelector
        bind:value={defaultTarget}
        min={limits.minTarget}
        max={limits.maxTarget}
        step={limits.targetStep}
        label={$t('setup.targetScore')}
      />
      <div class="setup-tip">{$t(k('setupTip'))}</div>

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
    {@render setupTitle()}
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
    {@render setupTitle()}
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="sp-target-title">{$t(k('targetPerPlayer'))}</div>
      <div class="sp-target-sub">{$t(k('targetPerPlayerSub'))}</div>

      <RecapList players={setupPlayers}>
        {#snippet extra(player, i)}
          <NumberSelector
            value={player.target}
            min={limits.minTarget}
            max={limits.maxTarget}
            step={limits.targetStep}
            onchange={(v) => updatePlayerTarget(i, v)}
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
{#if session.phase === 'game' && game}
  <div class="game">
    <GameLayout
      tipsId={config.id}
      title={$t('games.names.' + config.id)}
      {icon}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Liste des joueurs -->
      <div class="sp-players" style="--tab-cols: {tabCols}">
        {#each game.players as player, i (i)}
          <div
            class="sp-player-card"
            class:active={i === game.currentIndex}
            class:finished={!!player.place}
            aria-current={i === game.currentIndex ? 'true' : undefined}
          >
            <div class="sp-card-top">
              <div class="sp-player-name">
                {player.place ? medal(player.place) : EMOJIS[i % EMOJIS.length]}
                {player.name}
                {#if i === game.currentIndex}
                  <span class="sp-badge-active">{$t('common.activeBadge')}</span>
                {/if}
              </div>
              <div class="sp-score">
                {player.score} <span class="sp-target-label">/ {player.target}</span>
              </div>
            </div>
            <div class="sp-progress-bar">
              <div class="sp-progress-fill" style="width: {progressPct(player)}%"></div>
            </div>
            <div class="sp-best-break">
              {$t(k('bestBreak'), { values: { n: player.bestBreak } })}
            </div>
          </div>
        {/each}
      </div>

      {#snippet footer()}
        <div class="sp-action-title">
          {$t(k('currentTurn'), { values: { name: activePlayer.name } })}
        </div>
        <!-- Sélecteur de break courant — toujours visible -->
        <div class="sp-break-section">
          <div class="sp-break-label">{$t(k('currentBreakLabel'))}</div>
          <div class="sp-break-selector">
            <button class="sp-break-btn" onclick={onDecBreak} disabled={game.currentBreak === 0}>
              −
            </button>
            <span class="sp-break-value">{game.currentBreak}</span>
            <button class="sp-break-btn" onclick={onIncBreak}>+</button>
          </div>
          <div class="sp-break-hint">{$t(k('breakHint'))}</div>
        </div>
        <div class="game-bottombar">
          {#if config.fault}
            <button class="btn-fault" onclick={onFault}>{$t('cutthroat.faultBtn')}</button>
          {/if}
          <button class="btn-next" onclick={onPassTurn}>{$t(config.nextKey)}</button>
        </div>
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ============== VICTOIRE (avec classement), RÉCAP DE MATCH, RÉCAP FINAL ============== -->
<NextOrderDialog prompt={orderPrompt} />

<SessionOverlays
  {session}
  trophy={winnerPlace > 1 ? medal(winnerPlace) : '🏆'}
  name={winnerName}
  sub={winnerPlace > 1 ? $t('win.placeSub', { values: { place: winnerPlace } }) : $t(k('winSub'))}
  canUndo={game?.history?.length > 0}
>
  {#if winnerRanking.length > 0}
    <div class="sp-ranking">
      {#each winnerRanking as p (p.name)}
        {@const idx = game.players.indexOf(p)}
        {@const isWin = p.name === winnerName}
        <div class="sp-ranking-row" class:winner={isWin}>
          <span class="sp-rank-emoji">
            {p.place ? medal(p.place) : EMOJIS[idx % EMOJIS.length]}
          </span>
          <span class="sp-rank-name">{p.name}</span>
          <span class="sp-rank-score">{p.score} pts</span>
          <span class="sp-rank-break">🏅 {p.bestBreak}</span>
        </div>
      {/each}
    </div>
  {/if}
</SessionOverlays>

<!-- ============== RÈGLES ============== -->
<RulesViewer gameId={config.id} open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  .sp-target-title {
    font-size: 22px;
    color: var(--color-gold);
    text-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.4);
    text-align: center;
    margin-bottom: 4px;
  }

  .sp-target-sub {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    text-align: center;
    margin-bottom: 12px;
  }

  /* ===== Cartes joueurs ===== */
  .sp-players {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 16px;
  }

  @media (min-width: 700px) {
    .sp-players {
      display: grid;
      grid-template-columns: repeat(var(--tab-cols, 1), 1fr);
      gap: 10px;
    }
    .sp-player-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .sp-player-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 12px 14px;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
  }

  /* arrivé (partie continuée) : ne joue plus */
  .sp-player-card.finished {
    opacity: 0.45;
  }

  .sp-player-card.active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.2);
  }

  .sp-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .sp-player-name {
    font-size: 15px;
    color: rgba(var(--color-text-rgb), 0.9);
    font-weight: bold;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .sp-player-card.active .sp-player-name {
    color: var(--color-gold);
  }

  .sp-badge-active {
    font-size: 10px;
    background: var(--color-gold);
    color: var(--color-pool);
    padding: 2px 8px;
    border-radius: 8px;
    letter-spacing: 1px;
  }

  .sp-score {
    font-size: 22px;
    font-weight: bold;
    color: white;
    line-height: 1;
  }

  .sp-player-card.active .sp-score {
    color: var(--color-gold);
  }

  .sp-target-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.4);
    font-weight: normal;
  }

  .sp-progress-bar {
    height: 4px;
    background: rgba(var(--color-text-rgb), 0.1);
    border-radius: 4px;
    overflow: hidden;
    margin: 4px 0 6px;
  }

  .sp-progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--color-gold), #ffa500);
    border-radius: 4px;
    transition: width 0.4s ease;
  }

  .sp-best-break {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  /* ===== Section break courant ===== */
  .sp-action-title {
    text-align: center;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.85);
    margin-bottom: 8px;
  }

  .sp-break-section {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 16px;
    padding: 14px;
    margin-bottom: 14px;
    text-align: center;
  }

  .sp-break-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 8px;
  }

  .sp-break-selector {
    display: inline-flex;
    align-items: center;
    gap: 24px;
  }

  .sp-break-value {
    font-size: 48px;
    font-weight: bold;
    color: var(--color-gold);
    text-shadow: 0 0 20px rgba(var(--color-gold-rgb), 0.4);
    min-width: 64px;
    text-align: center;
    line-height: 1;
  }

  .sp-break-btn {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: none;
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    color: var(--color-pool);
    font-size: 28px;
    font-weight: bold;
    cursor: pointer;
    box-shadow: 0 4px 0 var(--color-gold-dark);
    transition:
      transform 0.1s,
      box-shadow 0.1s,
      opacity 0.15s;
    line-height: 1;
  }

  .sp-break-btn:active:not(:disabled) {
    transform: translateY(2px);
    box-shadow: none;
  }

  .sp-break-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .sp-break-hint {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    margin-top: 8px;
    font-style: italic;
  }

  /* ===== Boutons bottombar ===== */

  /* ===== Ranking final dans WinOverlay ===== */
  .sp-ranking {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 16px;
  }

  .sp-ranking-row {
    background: rgba(0, 0, 0, 0.25);
    border-radius: 10px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
  }

  .sp-ranking-row.winner {
    background: rgba(var(--color-gold-rgb), 0.15);
    border: 1px solid var(--color-gold);
  }

  .sp-rank-emoji {
    font-size: 18px;
  }

  .sp-rank-name {
    flex: 1;
    text-align: left;
    color: white;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sp-rank-score {
    font-weight: bold;
    color: var(--color-gold);
  }

  .sp-rank-break {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.6);
  }
</style>
