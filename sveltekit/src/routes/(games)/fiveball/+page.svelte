<!--
  Page complète du 5-Ball.

  Phases gérées par la variable `phase` :
   - 'setup1'   → nb joueurs + score commun
   - 'setup2'   → saisie des noms (page unique)
   - 'setup3'   → recap avec score modifiable par joueur
   - 'game'     → plateau de billes en T + scoreboard
   - 'win'      → overlay victoire

  Stress test des composants partagés de la phase 3.4 :
   - NumberSelector  : nb joueurs + score commun + score individuel
   - PlayerSetupList: saisie des noms
   - RecapList       : recap avec slot NumberSelector
   - askConfirm      : retour accueil
   - WinOverlay      : fin de partie
   - BallButton      : billes du plateau
   - Toast           : feedbacks
   - GameHeader      : header du jeu
-->
<script>
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { onMount } from 'svelte';
  import { shuffle } from '$lib/utils.js';
  import GameLayout from '$lib/components/GameLayout.svelte';
  import RulesViewer from '$lib/components/RulesViewer.svelte';
  import WinOverlay from '$lib/components/WinOverlay.svelte';
  import BallButton from '$lib/components/BallButton.svelte';
  import NumberSelector from '$lib/components/NumberSelector.svelte';
  import PlayerSetupList from '$lib/components/PlayerSetupList.svelte';
  import RecapList from '$lib/components/RecapList.svelte';
  import MatchSetup from '$lib/components/MatchSetup.svelte';
  import MatchRecapOverlay from '$lib/components/MatchRecapOverlay.svelte';
  import MatchSummaryOverlay from '$lib/components/MatchSummaryOverlay.svelte';
  import { showToast } from '$lib/stores/toast.js';
  import { askConfirm } from '$lib/stores/confirm.js';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import { matchStore, startMatch, recordResult, endMatch, undoResult } from '$lib/stores/match.js';
  import { recordHistory, cancelLastHistory } from '$lib/stores/history.js';
  import {
    FIVE_BALL_MIN_PLAYERS,
    FIVE_BALL_MAX_PLAYERS,
    FIVE_BALL_DEFAULT_PLAYERS,
    FIVE_BALL_DEFAULT_TARGET,
    FIVE_BALL_MIN_TARGET,
    FIVE_BALL_TARGET_STEP,
    FIVE_BALL_BALLS,
    FIVE_BALL_BOARD_LAYOUT,
    createInitialState,
    activeCueBall,
    selectedTotal,
    isBustRemaining,
    toggleBall,
    validateTurn,
    undo,
    findHintBalls
  } from '$lib/games/fiveball.js';

  // ── Phase courante ────────────────────────────────────
  let phase = 'setup1';
  $: (phase, typeof window !== 'undefined' && window.scrollTo({ top: 0, behavior: 'instant' }));

  // ── Mode match ────────────────────────────────────────
  let matchMode = false;
  let matchTotalGames = 3;
  let showMatchRecap = false;
  let showMatchSummary = false;
  let matchAbandoned = false;
  let picks = [];
  let picksMap = {};

  onMount(() => {
    if ($matchStore.isActive && $matchStore.gameId === 'fiveball') {
      const p = $matchStore.players;
      count = p.length;
      setupPlayers = p.map((name) => ({ name, target: FIVE_BALL_DEFAULT_TARGET }));
      matchMode = true;
      matchTotalGames = $matchStore.totalGames;
      picks = p.map((name) => ({ name, profileId: null }));
      startGame();
    }
  });

  // ── Setup ─────────────────────────────────────────────
  let count = FIVE_BALL_DEFAULT_PLAYERS;
  let defaultTarget = FIVE_BALL_DEFAULT_TARGET;
  let randomizeOrder = true;
  let breakOrder = 'alternate';
  let setupPlayers = [];

  function gotoSetup2() {
    // Crée le tableau de joueurs avec les valeurs par défaut.
    // On préserve les noms si on revient en arrière.
    setupPlayers = Array.from({ length: count }, (_, i) => ({
      name: setupPlayers[i]?.name ?? '',
      target: setupPlayers[i]?.target ?? defaultTarget
    }));
    picks = Array.from({ length: count }, (_, i) => ({
      name: picks[i]?.name ?? setupPlayers[i]?.name ?? '',
      profileId: picks[i]?.profileId ?? null
    }));
    phase = 'setup2';
  }

  function gotoSetup3() {
    // Defaults pour les noms vides
    setupPlayers = setupPlayers.map((p, i) => ({
      ...p,
      name: picks[i]?.name?.trim() || get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    }));
    phase = 'setup3';
  }

  // Mise à jour explicite du target d'un joueur dans le récap.
  // On réassigne le tableau pour forcer la réactivité Svelte (mutation
  // d'une propriété profonde n'est pas détectée automatiquement).
  function updatePlayerTarget(i, newTarget) {
    setupPlayers = setupPlayers.map((p, idx) => (idx === i ? { ...p, target: newTarget } : p));
  }

  // ── État de partie ────────────────────────────────────
  let state = null;
  let winnerName = null;

  function resolveBreakOrder() {
    if (!$matchStore.isActive || $matchStore.results.length === 0) {
      return randomizeOrder ? shuffle([...setupPlayers]) : [...setupPlayers];
    }
    if (breakOrder === 'winner') {
      const lastName = $matchStore.results[$matchStore.results.length - 1]?.winners[0];
      const idx = setupPlayers.findIndex((p) => p.name === lastName);
      return idx > 0
        ? [...setupPlayers.slice(idx), ...setupPlayers.slice(0, idx)]
        : [...setupPlayers];
    }
    const offset = ($matchStore.currentGame - 1) % setupPlayers.length;
    return [...setupPlayers.slice(offset), ...setupPlayers.slice(0, offset)];
  }

  function startGame() {
    picksMap = Object.fromEntries(picks.map((p) => [p.name.trim() || p.name, p.profileId]));
    const players = resolveBreakOrder();
    state = createInitialState(players);
    winnerName = null;
    phase = 'game';
    showToast(get(t)('fiveball.toast.start', { values: { name: state.players[0].name } }));
  }

  // ── Sélection / validation ────────────────────────────
  function onToggleBall(id) {
    state = toggleBall(state, id);
  }

  function onValidateTurn() {
    const { newState, outcome } = validateTurn(state);
    state = newState;

    if (outcome.kind === 'win') {
      winnerName = outcome.winner.name;
      recordHistory({
        gameId: 'fiveball',
        players: state.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
        winners: [outcome.winner.name],
        scores: Object.fromEntries(state.players.map((p) => [p.name, p.score]))
      });
      if ($matchStore.isActive) {
        // Lower score = better in fiveball (winner reached 0). Use negative for ranking.
        const allScores = state.players.map((p) => ({ name: p.name, score: -p.score }));
        recordResult([outcome.winner.name], allScores);
        showMatchRecap = true;
      } else {
        phase = 'win';
      }
    } else if (outcome.kind === 'scored') {
      showToast(get(t)('fiveball.toast.scored', { values: { delta: outcome.delta } }));
    } else if (outcome.kind === 'fault') {
      if (outcome.reason === 'bust') {
        showToast(get(t)('fiveball.toast.bust'));
      } else if (outcome.reason === 'engagement') {
        showToast(get(t)('fiveball.toast.engagementFail'));
      } else {
        showToast(get(t)('fiveball.toast.noScore'));
      }
    }
  }

  // ── Annuler (en jeu) ──────────────────────────────────
  function onUndo() {
    state = undo(state);
    showToast(get(t)('toast.actionCancelled'));
  }

  // ── Annuler depuis l'overlay de victoire ──────────────
  function onUndoFromWin() {
    cancelLastHistory();
    state = undo(state);
    winnerName = null;
    phase = 'game';
    showToast(get(t)('toast.finalShotCancelled'));
  }

  // ── Rejouer / Nouveau jeu / Accueil ───────────────────
  function replay() {
    startGame();
  }
  function newGame() {
    goto(base || '/');
  }
  async function confirmGoHome() {
    const _t = get(t);
    const ok = await askConfirm(_t('confirm.leaveGame'), {
      confirmLabel: _t('confirm.abandonLabel'),
      cancelLabel: _t('confirm.continueLabel'),
      iconImage: `${base}/assets/home.png`
    });
    if (ok) {
      if (matchMode) endMatch();
      goto(base || '/');
    }
  }

  // ── Overlay règles ────────────────────────────────────
  let rulesOpen = false;

  // ── Taille des billes selon la largeur du viewport ───
  let innerWidth = 480;
  onMount(() => {
    innerWidth = window.innerWidth;
  });
  $: boardBallSize = innerWidth >= 700 ? 82 : 62;
  $: tabCols = state ? (state.players.length >= 5 ? 3 : 2) : 2;
  // ── Handlers match recap ──────────────────────────────
  function onMatchNext() {
    showMatchRecap = false;
    winnerName = null;
    startGame();
  }
  function onMatchViewFinal() {
    showMatchRecap = false;
    showMatchSummary = true;
  }
  function onMatchUndo() {
    cancelLastHistory();
    undoResult();
    state = undo(state);
    winnerName = null;
    showMatchRecap = false;
    showToast(get(t)('toast.winCancelled'));
  }
  async function onMatchAbandon() {
    const _t = get(t);
    const ok = await askConfirm(_t('confirm.leaveMatch'), {
      confirmLabel: _t('confirm.abandonLabel'),
      cancelLabel: _t('confirm.continueLabel')
    });
    if (!ok) return;
    showMatchRecap = false;
    matchAbandoned = true;
    showMatchSummary = true;
  }
  function onMatchPlayAgain() {
    const savedPlayers = $matchStore.players;
    const savedTotal = $matchStore.totalGames;
    endMatch();
    startMatch('fiveball', savedPlayers, savedTotal);
    matchAbandoned = false;
    showMatchSummary = false;
    winnerName = null;
    startGame();
  }
  function onMatchNewGame() {
    endMatch();
    matchAbandoned = false;
    showMatchSummary = false;
    goto(base || '/');
  }

  // ── Helpers réactifs ──────────────────────────────────
  $: hintBalls = state ? findHintBalls(state) : null;
  $: cue = state ? activeCueBall(state) : null;
  $: cueLabel = cue ? $t('fiveball.balls.' + cue) : '';
  $: total = state ? selectedTotal(state) : 0;
  $: activePlayer = state ? state.players[state.currentIndex] : null;
  $: remaining = activePlayer ? activePlayer.score - total : 0;
  $: previewKind = computePreviewKind(state, total, remaining);
  $: matchRecapGameNumber = $matchStore.currentGame - 1;
  $: matchRecapWinners = $matchStore.results?.[$matchStore.results.length - 1]?.winners ?? [];

  function computePreviewKind(s, t, rem) {
    if (!s) return 'muted';
    const c = s.selected.length;
    if (c === 0) return 'muted-zero';
    if (c < 2) return 'muted-one';
    if (s.isFirstTurn && !s.selected.includes('red')) return 'engagement';
    if (isBustRemaining(rem)) return 'bust';
    if (rem === 0) return 'win';
    return 'ok';
  }
</script>

<!-- ============== SETUP 1 : nb joueurs + score commun ============== -->
{#if phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/5-ball.png" alt="" class="icon-title" />
      5-Ball
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={FIVE_BALL_MIN_PLAYERS}
        max={FIVE_BALL_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />

      <div class="sep"></div>

      <NumberSelector
        bind:value={defaultTarget}
        min={FIVE_BALL_MIN_TARGET}
        step={FIVE_BALL_TARGET_STEP}
        label={$t('setup.targetScore')}
      />
      <div class="setup-tip">{$t('fiveball.goalTip')}</div>

      <button class="btn-main btn-gold" on:click={gotoSetup2}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" on:click={() => goto(base || '/')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 2 : noms ============== -->
{#if phase === 'setup2'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/5-ball.png" alt="" class="icon-title" />
      5-Ball
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 2, total: 3 } })} — {$t('setup.playerNames')}
    </div>

    <div class="popup-box setup-box">
      <PlayerSetupList bind:picks count={setupPlayers.length} />

      <button class="btn-main btn-gold" on:click={gotoSetup3}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" on:click={() => (phase = 'setup1')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 3 : recap avec score individuel ============== -->
{#if phase === 'setup3'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/5-ball.png" alt="" class="icon-title" />
      5-Ball
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="setup-tip" style="margin-bottom:8px;">
        {$t('fiveball.targetPerPlayer')}
      </div>

      <RecapList players={setupPlayers} let:player let:i>
        <NumberSelector
          value={player.target}
          min={FIVE_BALL_MIN_TARGET}
          step={FIVE_BALL_TARGET_STEP}
          on:change={(e) => updatePlayerTarget(i, e.detail)}
        />
      </RecapList>

      <MatchSetup
        bind:randomizeOrder
        bind:matchMode
        bind:totalGames={matchTotalGames}
        bind:breakOrder
      />

      <button
        class="btn-main btn-gold"
        on:click={() => {
          if (matchMode)
            startMatch(
              'fiveball',
              setupPlayers.map((p) => p.name),
              matchTotalGames
            );
          startGame();
        }}
      >
        {matchMode ? $t('setup.launchMatch') : $t('setup.launchGame')}
      </button>
      <button class="btn-main btn-gray" on:click={() => (phase = 'setup2')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== GAME ============== -->
{#if phase === 'game' && state && activePlayer}
  <div class="game">
    <GameLayout
      title="5-BALL"
      icon="{base}/assets/5-ball.png"
      canUndo={state.history.length > 0}
      on:home={confirmGoHome}
      on:undo={onUndo}
      on:rules={() => (rulesOpen = true)}
    >
      <!-- Scoreboard -->
      {#if state.players.length === 2}
        <div class="fb-scores-2p">
          {#each state.players as player, i (i)}
            <div class="fb-card-2p" class:fb-card-active={i === state.currentIndex}>
              <div class="fb-card-emoji">{['🟡', '🔵', '🔴', '⚪', '🟠', '🟣'][i % 6]}</div>
              <div class="fb-card-name">{player.name}</div>
              <div class="fb-card-score">
                {player.score}<span class="fb-card-target"> / {player.target}</span>
              </div>
              <div class="fb-card-bar">
                <div
                  class="fb-card-fill"
                  style="width: {Math.min(
                    100,
                    Math.round(((player.target - player.score) / player.target) * 100)
                  )}%"
                ></div>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="fb-scoreboard" style="--tab-cols: {tabCols}">
          {#each state.players as player, i (i)}
            <div class="fb-player-row" class:active={i === state.currentIndex}>
              <span class="fb-player-emoji">
                {['🟡', '🔵', '🔴', '⚪', '🟠', '🟣'][i % 6]}
              </span>
              <span class="fb-player-name">{player.name}</span>
              <span class="fb-player-score">
                {player.score}<span class="fb-player-target"> / {player.target}</span>
              </span>
            </div>
          {/each}
        </div>
      {/if}

      <svelte:fragment slot="footer">
        <!-- Bandeau d'info — toujours visible avec le plateau -->
        <div class="fb-banner">
          <div class="fb-banner-line">
            {$t('fiveball.currentTurn', { values: { name: activePlayer.name } })}
            <span class="fb-banner-cue">
              — {$t('fiveball.cueBall', { values: { ball: cueLabel } })}
            </span>
          </div>
          {#if state.isFirstTurn}
            <div class="fb-banner-engagement">
              {$t('fiveball.engagement')}
            </div>
          {/if}
        </div>

        <!-- Plateau en T — toujours visible -->
        <div class="fb-board">
          {#each FIVE_BALL_BOARD_LAYOUT as ballId}
            {@const ball = FIVE_BALL_BALLS[ballId]}
            {@const isCue = ballId === cue}
            <div class="fb-cell fb-cell-{ballId}">
              <BallButton
                src={`${base}/assets/${ball.asset}`}
                alt={`${$t('fiveball.balls.' + ballId)} (${ball.value})`}
                size={boardBallSize}
                disabled={isCue}
                selected={state.selected.includes(ballId)}
                hint={!!hintBalls?.has(ballId)}
                on:click={() => onToggleBall(ballId)}
              />
            </div>
          {/each}
        </div>
        <!-- Preview du score + bouton Valider, fixés en bas -->
        <div class="fb-action-bar">
          {#if previewKind === 'muted-zero'}
            <span class="fb-preview-muted">{$t('fiveball.preview.zero')}</span>
          {:else if previewKind === 'muted-one'}
            <span class="fb-preview-muted">{$t('fiveball.preview.one')}</span>
          {:else if previewKind === 'engagement'}
            <span class="fb-preview-bust">{$t('fiveball.preview.engagementFail')}</span>
          {:else if previewKind === 'bust'}
            <span class="fb-preview-bust">
              {$t('fiveball.preview.bust', { values: { total, remaining } })}
            </span>
          {:else if previewKind === 'win'}
            <span class="fb-preview-win">{$t('fiveball.preview.win', { values: { total } })}</span>
          {:else if previewKind === 'ok'}
            <span class="fb-preview-ok">
              {$t('fiveball.preview.ok', { values: { total, remaining } })}
            </span>
          {/if}
        </div>

        <button class="btn-main btn-gold" on:click={onValidateTurn}>
          {$t('fiveball.validate')}
        </button>
      </svelte:fragment>
    </GameLayout>
  </div>
{/if}

<!-- ============== WIN ============== -->
<WinOverlay
  open={phase === 'win'}
  trophy="🏆"
  name={winnerName}
  sub={$t('fiveball.winSub')}
  canUndo={state?.history?.length > 0}
  on:undo={onUndoFromWin}
  on:replay={replay}
  on:newGame={newGame}
/>

<!-- ============== OVERLAY RÉCAP MATCH ============== -->
{#if showMatchRecap}
  <MatchRecapOverlay
    gameNumber={matchRecapGameNumber}
    totalGames={$matchStore.totalGames}
    winners={matchRecapWinners}
    matchScores={$matchStore.matchScores}
    isLastGame={matchRecapGameNumber === $matchStore.totalGames}
    canUndo={state?.history?.length > 0}
    onUndo={onMatchUndo}
    onNext={onMatchNext}
    onViewFinal={onMatchViewFinal}
    onAbandon={onMatchAbandon}
  />
{/if}

<!-- ============== OVERLAY RÉCAP FINAL MATCH ============== -->
{#if showMatchSummary}
  <MatchSummaryOverlay
    matchScores={$matchStore.matchScores}
    results={$matchStore.results}
    totalGames={$matchStore.totalGames}
    abandoned={matchAbandoned}
    onPlayAgain={onMatchPlayAgain}
    onNewGame={onMatchNewGame}
  />
{/if}

<!-- ============== RULES ============== -->
<RulesViewer gameId="fiveball" open={rulesOpen} on:close={() => (rulesOpen = false)} />

<style>
  /* ===== Layout général ===== */
  .setup,
  .game {
    width: var(--content-w, 92%);
    max-width: var(--content-max, 480px);
    padding-top: 10px;
  }

  /* ===== Setup ===== */
  .setup-sub {
    text-align: center;
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.4);
    letter-spacing: 1px;
    text-transform: uppercase;
    margin-bottom: 18px;
  }

  .setup-box {
    background: linear-gradient(160deg, var(--color-pool-mid), var(--color-pool-dark));
    border: 2px solid var(--color-gold);
    border-radius: 20px;
    padding: 22px;
    text-align: center;
  }

  .setup-tip {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    margin: 6px 0 4px;
    font-style: italic;
  }

  .sep {
    height: 1px;
    background: rgba(var(--color-text-rgb), 0.1);
    margin: 16px 0;
  }

  /* ── 2 joueurs : cartes style Chicago ── */
  .fb-scores-2p {
    display: flex;
    gap: 12px;
    margin-bottom: 12px;
  }

  .fb-card-2p {
    flex: 1;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 16px;
    padding: 14px 10px 10px;
    text-align: center;
    transition:
      border-color 0.3s,
      box-shadow 0.3s;
  }

  .fb-card-2p.fb-card-active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.25);
  }

  .fb-card-emoji {
    font-size: 22px;
    margin-bottom: 4px;
  }

  .fb-card-name {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-bottom: 6px;
  }

  .fb-card-2p.fb-card-active .fb-card-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .fb-card-score {
    font-size: 36px;
    font-weight: bold;
    color: white;
    line-height: 1;
  }

  .fb-card-2p.fb-card-active .fb-card-score {
    color: var(--color-gold);
    text-shadow: 0 0 20px rgba(var(--color-gold-rgb), 0.5);
  }

  .fb-card-target {
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.35);
    font-weight: normal;
  }

  .fb-card-bar {
    height: 4px;
    background: rgba(var(--color-text-rgb), 0.1);
    border-radius: 4px;
    margin-top: 10px;
    overflow: hidden;
  }

  .fb-card-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--color-gold), #ffa500);
    border-radius: 4px;
    transition: width 0.4s ease;
  }

  /* ===== Scoreboard ===== */
  .fb-scoreboard {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 12px;
  }

  .fb-player-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.06);
    border-radius: 12px;
    padding: 6px 10px;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
  }

  .fb-player-row.active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.2);
  }

  .fb-player-emoji {
    font-size: 18px;
    width: 26px;
    text-align: center;
    flex-shrink: 0;
  }

  .fb-player-name {
    flex: 1;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.85);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .fb-player-row.active .fb-player-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .fb-player-score {
    font-size: 20px;
    font-weight: bold;
    color: white;
    line-height: 1;
  }

  .fb-player-row.active .fb-player-score {
    color: var(--color-gold);
  }

  .fb-player-target {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.4);
    font-weight: normal;
  }

  /* ── Tablette : tuiles 2 ou 3 colonnes ── */
  @media (min-width: 700px) {
    .fb-scoreboard {
      display: grid;
      grid-template-columns: repeat(var(--tab-cols, 2), 1fr);
      gap: 8px;
    }
    .fb-player-row {
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 14px 10px;
      gap: 4px;
    }
    .fb-player-emoji {
      font-size: 24px;
      width: auto;
    }
    .fb-player-name {
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }
    .fb-player-score {
      font-size: 26px;
    }
    .fb-player-target {
      font-size: 13px;
    }
    /* Plateau centré dans le footer, plus grand */
    .fb-board {
      max-width: 440px;
      margin-bottom: 8px;
    }
  }

  /* ===== Bandeau info ===== */
  .fb-banner {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 8px 14px;
    margin-bottom: 12px;
    text-align: center;
  }

  .fb-banner-line {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.75);
  }

  .fb-banner-cue {
    color: rgba(var(--color-text-rgb), 0.5);
  }

  .fb-banner-engagement {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px solid rgba(var(--color-gold-rgb), 0.3);
    font-size: 12px;
    color: var(--color-gold);
  }

  /* ===== Plateau en T ===== */
  .fb-board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, auto);
    gap: 2px;
    justify-items: center;
    align-items: center;
    background: rgba(0, 0, 0, 0.2);
    border-radius: 18px;
    padding: 0;
    margin: 0 auto 12px;
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    max-width: 280px;
  }

  /* Positionnement de chaque cellule dans le T */
  .fb-cell-red {
    grid-column: 2;
    grid-row: 1;
  }
  .fb-cell-blue {
    grid-column: 2;
    grid-row: 2;
  }
  .fb-cell-white {
    grid-column: 1;
    grid-row: 3;
  }
  .fb-cell-green {
    grid-column: 2;
    grid-row: 3;
  }
  .fb-cell-yellow {
    grid-column: 3;
    grid-row: 3;
  }

  /* ===== Action bar (preview) ===== */
  .fb-action-bar {
    padding: 0 4px 6px;
    text-align: center;
    min-height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .fb-preview-muted {
    color: rgba(var(--color-text-rgb), 0.45);
    font-size: 13px;
  }
  .fb-preview-bust {
    color: #ff7a7a;
    font-size: 13px;
    font-weight: bold;
  }
  .fb-preview-ok {
    color: var(--color-gold);
    font-size: 14px;
    font-weight: bold;
  }
  .fb-preview-win {
    color: var(--color-gold-light);
    font-size: 14px;
    font-weight: bold;
  }
</style>
