<!--
  Page complète du Snooker.

  Phases setup :
   - 'setup1' → nb joueurs + mode (simple / expert)
   - 'setup2' → noms
   - 'setup3' → recap
   - 'game'   → 3 phases internes (red / color / endgame)
   - 'win'    → WinOverlay avec ranking final

  Overlays modaux superposés à 'game' :
   - multiShotOpen   : empocher plusieurs rouges + couleurs en un coup
   - faultOpen       : sélecteur de valeur de faute
   - expertChoiceOpen: choix prendre points / faire rejouer depuis la
                       position d'origine ou la nouvelle position (mode expert)
   - freeBallAskOpen : proposer la free ball (mode expert, après faute)
   - tieOpen         : égalité en fin de frame → remettre la noire / match nul
-->
<script>
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { shuffle } from '$lib/utils.js';
  import { onMount } from 'svelte';
  import GameLayout from '$lib/components/GameLayout.svelte';
  import RulesViewer from '$lib/components/RulesViewer.svelte';
  import WinOverlay from '$lib/components/WinOverlay.svelte';
  import Overlay from '$lib/components/Overlay.svelte';
  import NumberSelector from '$lib/components/NumberSelector.svelte';
  import PlayerSetupList from '$lib/components/PlayerSetupList.svelte';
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
    SNOOKER_BALLS,
    SNOOKER_COLORS_ORDER,
    SNOOKER_MIN_PLAYERS,
    SNOOKER_MAX_PLAYERS,
    SNOOKER_DEFAULT_PLAYERS,
    SNOOKER_MIN_FAULT,
    createInitialState,
    pocketBall,
    multiShotPoints,
    applyMultiShot,
    getMinFault,
    maxPointsRemaining,
    applyFaultSimple,
    applyFaultExpert,
    respotBlack,
    applyFaultRespot,
    setFreeBall,
    playFreeBall,
    endTurn,
    phaseLabel,
    rankedPlayers,
    undo
  } from '$lib/games/snooker.js';

  const EMOJIS = ['🟡', '🔵', '🔴', '⚪'];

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
    if ($matchStore.isActive && $matchStore.gameId === 'snooker') {
      const p = $matchStore.players;
      count = p.length;
      setupPlayers = p.map((name) => ({ name }));
      matchMode = true;
      matchTotalGames = $matchStore.totalGames;
      picks = p.map((name) => ({ name, profileId: null }));
      startGame();
    }
  });

  // Setup
  let count = SNOOKER_DEFAULT_PLAYERS;
  let mode = 'simple';
  let shortMode = false;
  let randomizeOrder = true;
  let breakOrder = 'alternate';
  let setupPlayers = [];

  function gotoSetup2() {
    setupPlayers = Array.from({ length: count }, (_, i) => ({
      name: setupPlayers[i]?.name ?? ''
    }));
    picks = Array.from({ length: count }, (_, i) => ({
      name: picks[i]?.name ?? setupPlayers[i]?.name ?? '',
      profileId: picks[i]?.profileId ?? null
    }));
    phase = 'setup2';
  }

  function gotoSetup3() {
    const _t = get(t);
    setupPlayers = setupPlayers.map((p, i) => ({
      ...p,
      name: picks[i]?.name?.trim() || _t('setup.defaultPlayer', { values: { n: i + 1 } })
    }));
    phase = 'setup3';
  }

  // Game state
  let state = null;
  let winnerName = null;
  let winnerScore = 0;
  let winnerBreak = 0;
  let finalRanking = [];
  let isDraw = false;
  let drawScore = 0;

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
    state = createInitialState(players, mode, shortMode);
    winnerName = null;
    finalRanking = [];
    isDraw = false;
    tieOpen = false;
    phase = 'game';
    showToast(get(t)('toast.starts', { values: { name: state.players[0].name } }));
  }

  // ── Empocher une bille ────────────────────────────────
  function onPocketBall(ballId) {
    const { newState, outcome } = pocketBall(state, ballId);
    state = newState;
    if (outcome.kind === 'win' || outcome.kind === 'tie') {
      handleFrameEnd(outcome);
    } else {
      const b = SNOOKER_BALLS[ballId];
      showToast(
        get(t)('snooker.toast.ball', {
          values: { label: get(t)('snooker.balls.' + ballId), points: b.points }
        })
      );
    }
  }

  function handleFrameEnd(outcome) {
    if (outcome.kind === 'tie') {
      tiePlayers = outcome.players;
      tieScore = outcome.score;
      tieOpen = true;
    } else {
      finishWin(outcome.winner);
    }
  }

  function finishWin(winner) {
    isDraw = false;
    winnerName = winner.name;
    winnerScore = winner.score;
    winnerBreak = winner.bestBreak;
    finishFrame([winner.name]);
  }

  function finishDraw() {
    tieOpen = false;
    isDraw = true;
    drawScore = tieScore;
    winnerName = get(t)('snooker.drawName');
    finishFrame(tiePlayers.map((i) => state.players[i].name));
  }

  function finishFrame(winners) {
    finalRanking = rankedPlayers(state);
    recordHistory({
      gameId: 'snooker',
      players: state.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
      winners,
      scores: Object.fromEntries(state.players.map((p) => [p.name, p.score])),
      extras: Object.fromEntries(state.players.map((p) => [p.name, { breakMax: p.bestBreak }]))
    });
    if ($matchStore.isActive) {
      const allScores = state.players.map((p) => ({ name: p.name, score: p.score }));
      recordResult(winners, allScores);
      showMatchRecap = true;
    } else {
      phase = 'win';
    }
  }

  // ── Égalité en fin de frame ───────────────────────────
  let tieOpen = false;
  let tiePlayers = [];
  let tieScore = 0;

  function onRespotBlack() {
    tieOpen = false;
    state = respotBlack(state, tiePlayers);
    showToast(
      get(t)('snooker.toast.respot', { values: { name: state.players[state.currentIndex].name } })
    );
  }

  function onUndoFromTie() {
    tieOpen = false;
    state = undo(state);
    showToast(get(t)('toast.finalShotCancelled'));
  }

  // ── Multi-shot overlay ────────────────────────────────
  let multiShotOpen = false;
  let multiShot = null;

  function openMultiShot() {
    multiShot = {
      reds: Math.min(1, state.redsRemaining),
      colors: Object.fromEntries(SNOOKER_COLORS_ORDER.map((c) => [c, false]))
    };
    multiShotOpen = true;
  }

  function multiShotChangeReds(delta) {
    const next = Math.min(state.redsRemaining, Math.max(1, multiShot.reds + delta));
    multiShot = { ...multiShot, reds: next };
  }

  function multiShotToggleColor(colorId) {
    multiShot = {
      ...multiShot,
      colors: { ...multiShot.colors, [colorId]: !multiShot.colors[colorId] }
    };
  }

  function confirmMultiShot() {
    const { newState, points } = applyMultiShot(state, multiShot);
    state = newState;
    multiShotOpen = false;
    showToast(get(t)('snooker.toast.multiShot', { values: { reds: multiShot.reds, points } }));
  }

  // ── Faute ──────────────────────────────────────────────
  let faultOpen = false;
  let faultValue = SNOOKER_MIN_FAULT;
  let faultRedPotted = false;
  let faultRedsPocketed = 0;
  let pendingFaultValue = 0;
  let pendingRedsPocketed = 0;

  let expertChoiceOpen = false;
  let freeBallAskOpen = false;

  function openFault() {
    faultValue = getMinFault(state);
    faultRedPotted = false;
    faultRedsPocketed = 0;
    faultOpen = true;
  }

  function changeFaultValue(delta) {
    const min = getMinFault(state);
    faultValue = Math.max(min, Math.min(7, faultValue + delta));
  }

  function toggleFaultRedPotted() {
    faultRedPotted = !faultRedPotted;
    faultRedsPocketed = faultRedPotted ? 1 : 0;
  }

  function changeFaultRedsPocketed(delta) {
    faultRedsPocketed = Math.max(1, Math.min(state.redsRemaining, faultRedsPocketed + delta));
  }

  function confirmFault() {
    faultOpen = false;
    if (state.respotPlayers) {
      // Faute sur la noire remise en jeu : fin de la frame
      const { newState, outcome } = applyFaultRespot(state, faultValue);
      state = newState;
      showToast(get(t)('snooker.toast.fault', { values: { value: faultValue } }));
      handleFrameEnd(outcome);
    } else if (state.mode === 'simple') {
      const { newState } = applyFaultSimple(state, faultValue, faultRedsPocketed);
      state = newState;
      showToast(get(t)('snooker.toast.fault', { values: { value: faultValue } }));
    } else {
      // Mode expert : on attend le choix
      pendingFaultValue = faultValue;
      pendingRedsPocketed = faultRedsPocketed;
      expertChoiceOpen = true;
    }
  }

  function expertChoice(choice) {
    expertChoiceOpen = false;
    const { newState, askFreeBall } = applyFaultExpert(
      state,
      pendingFaultValue,
      choice,
      pendingRedsPocketed
    );
    state = newState;
    if (choice !== 'take') {
      const key =
        choice === 'replayNew' ? 'snooker.toast.faultReplayNew' : 'snooker.toast.faultReplay';
      showToast(
        get(t)(key, {
          values: { value: pendingFaultValue, name: state.players[state.currentIndex].name }
        })
      );
    } else {
      showToast(get(t)('snooker.toast.faultPass', { values: { value: pendingFaultValue } }));
      if (askFreeBall) {
        freeBallAskOpen = true;
      }
    }
  }

  function freeBallChoice(useFreeBall) {
    freeBallAskOpen = false;
    state = setFreeBall(state, useFreeBall);
    if (useFreeBall) {
      showToast(
        get(t)('snooker.toast.freeball', {
          values: { name: state.players[state.currentIndex].name }
        })
      );
    }
  }

  function onPlayFreeBall() {
    state = playFreeBall(state);
    showToast(get(t)('snooker.toast.freeballPlayed'));
  }

  // ── Suivant volontaire / Annuler ──────────────────────
  function onEndTurn() {
    state = endTurn(state);
    showToast(
      get(t)('toast.yourTurn', { values: { name: state.players[state.currentIndex].name } })
    );
  }

  function onUndo() {
    state = undo(state);
    showToast(get(t)('toast.actionCancelled'));
  }

  function onUndoFromWin() {
    cancelLastHistory();
    state = undo(state);
    winnerName = null;
    isDraw = false;
    finalRanking = [];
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

  let rulesOpen = false;

  // ── Handlers match recap ──────────────────────────────
  function onMatchNext() {
    showMatchRecap = false;
    winnerName = null;
    winnerScore = 0;
    winnerBreak = 0;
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
    isDraw = false;
    winnerScore = 0;
    winnerBreak = 0;
    finalRanking = [];
    showMatchRecap = false;
    showToast(get(t)('toast.finalShotCancelled'));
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
    startMatch('snooker', savedPlayers, savedTotal);
    matchAbandoned = false;
    showMatchSummary = false;
    winnerName = null;
    winnerScore = 0;
    winnerBreak = 0;
    finalRanking = [];
    startGame();
  }
  function onMatchNewGame() {
    endMatch();
    matchAbandoned = false;
    showMatchSummary = false;
    goto(base || '/');
  }

  // Helpers réactifs
  $: activePlayer = state ? state.players[state.currentIndex] : null;
  $: phaseInfo = state ? phaseLabel(state) : null;
  $: phaseLabelText = phaseInfo
    ? $t(phaseInfo.key, {
        values: phaseInfo.ball
          ? { ball: $t('snooker.balls.' + phaseInfo.ball), points: phaseInfo.points }
          : {}
      })
    : '';
  $: winSubText = isDraw
    ? $t('snooker.drawSub', { values: { score: drawScore } })
    : $t('snooker.winSub', { values: { score: winnerScore, breakMax: winnerBreak } });
  $: tieNames = tiePlayers.map((i) => state?.players[i]?.name).join(' & ');
  $: respotNames = state?.respotPlayers
    ? state.respotPlayers.map((i) => state.players[i].name).join(' & ')
    : '';
  $: msPoints = multiShot ? multiShotPoints(multiShot) : null;
  $: maxRemainingPoints = state ? maxPointsRemaining(state) : 0;
  $: showMaxRemaining =
    state &&
    (state.phase === 'endgame' || (state.totalReds - state.redsRemaining) * 2 >= state.totalReds);
  $: tabCols = state ? (state.players.length >= 5 ? 3 : 2) : 1;
  $: matchRecapGameNumber = $matchStore.currentGame - 1;
  $: matchRecapWinners = $matchStore.results?.[$matchStore.results.length - 1]?.winners ?? [];
</script>

<!-- ============== SETUP 1 ============== -->
{#if phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/3_billes_snooker.png" alt="" class="icon-title" />
      Snooker
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={SNOOKER_MIN_PLAYERS}
        max={SNOOKER_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />

      <div class="sep"></div>

      <div class="ns-label" style="margin-bottom:10px;">{$t('snooker.gameMode')}</div>
      <div class="toggle-group">
        <button
          class="toggle-btn"
          class:active={mode === 'simple'}
          on:click={() => (mode = 'simple')}
        >
          {$t('snooker.modeSimple')}
        </button>
        <button
          class="toggle-btn"
          class:active={mode === 'expert'}
          on:click={() => (mode = 'expert')}
        >
          {$t('snooker.modeExpert')}
        </button>
      </div>
      <div class="setup-tip">
        {#if mode === 'simple'}
          {$t('snooker.simpleTip')}
        {:else}
          {$t('snooker.expertTip')}
        {/if}
      </div>

      <button class="btn-main btn-gold" on:click={gotoSetup2}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" on:click={() => goto(base || '/')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 2 ============== -->
{#if phase === 'setup2'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/3_billes_snooker.png" alt="" class="icon-title" />
      Snooker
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

<!-- ============== SETUP 3 ============== -->
{#if phase === 'setup3'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/3_billes_snooker.png" alt="" class="icon-title" />
      Snooker
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="setup-tip" style="margin-bottom:10px;">
        {$t('snooker.faultRulesLabel')}
        {mode === 'simple' ? $t('snooker.modeSimple') : $t('snooker.modeExpert')}
      </div>

      <div class="recap-list">
        {#each setupPlayers as p, i (i)}
          <div class="recap-row">
            <span class="recap-emoji">{EMOJIS[i % EMOJIS.length]}</span>
            <span class="recap-name">{p.name}</span>
          </div>
        {/each}
      </div>

      <MatchSetup
        bind:extraToggle={shortMode}
        extraToggleLabel={$t('snooker.shortMode')}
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
              'snooker',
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
      title="SNOOKER"
      icon="{base}/assets/3_billes_snooker.png"
      canUndo={state.history.length > 0}
      on:home={confirmGoHome}
      on:undo={onUndo}
      on:rules={() => (rulesOpen = true)}
    >
      <!-- Scoreboard -->
      {#if state.players.length === 2}
        <div class="snk-scores-2p">
          {#each state.players as player, i (i)}
            <div class="snk-card-2p" class:snk-card-active={i === state.currentIndex}>
              <span class="snk-card-emoji">{EMOJIS[i % EMOJIS.length]}</span>
              <span class="snk-card-name">{player.name}</span>
              <span class="snk-card-score">{player.score}</span>
              <span class="snk-card-break">🏅 {player.bestBreak}</span>
            </div>
          {/each}
        </div>
      {:else}
        <div class="snk-scoreboard" style="--tab-cols: {tabCols}">
          {#each state.players as player, i (i)}
            <div class="snk-score-card" class:active={i === state.currentIndex}>
              <span class="snk-score-emoji">{EMOJIS[i % EMOJIS.length]}</span>
              <span class="snk-score-name">{player.name}</span>
              <span class="snk-score-pts">{player.score}</span>
              <span class="snk-best-break" title={$t('snooker.bestBreakTitle')}>
                🏆 {player.bestBreak}
              </span>
            </div>
          {/each}
        </div>
      {/if}

      <!-- Bandeau actif -->
      <div class="snk-active-info">
        <div class="snk-active-name">
          {$t('snooker.currentTurn', { values: { name: activePlayer.name } })}
        </div>
        <div class="snk-break-now">
          {#if state.mustReplay}
            {$t('snooker.replaying')}
          {:else}
            {$t('snooker.currentBreak', { values: { n: activePlayer.currentBreak } })}
          {/if}
        </div>
        <div class="snk-phase-label">
          {$t('snooker.redsLeft', { values: { n: state.redsRemaining } })}
          {phaseLabelText}
        </div>
        {#if state.respotPlayers}
          <div class="snk-phase-label snk-max-remaining">
            {$t('snooker.respotBanner', { values: { names: respotNames } })}
          </div>
        {/if}
        {#if showMaxRemaining}
          <div class="snk-phase-label snk-max-remaining">
            {$t('snooker.maxRemaining', { values: { n: maxRemainingPoints } })}
          </div>
        {/if}
      </div>

      <!-- Action zone selon la phase -->
      <div class="snk-action-zone">
        {#if state.phase === 'red'}
          <div class="snk-red-wrap">
            <button class="snk-ball-btn" on:click={() => onPocketBall('red')}>
              <img src="{base}{SNOOKER_BALLS.red.icon}" alt={$t('snooker.balls.red')} />
              <span>1 pt</span>
            </button>
            <button
              class="btn-multired"
              on:click={openMultiShot}
              disabled={state.redsRemaining < 1}
            >
              {$t('snooker.multiShot')}
            </button>
          </div>
        {:else if state.phase === 'color'}
          <div class="snk-colors-grid">
            {#each SNOOKER_COLORS_ORDER as colorId (colorId)}
              {@const b = SNOOKER_BALLS[colorId]}
              <button class="snk-ball-btn" on:click={() => onPocketBall(colorId)}>
                <img src="{base}{b.icon}" alt={$t('snooker.balls.' + b.id)} />
                <span>{b.points} pts</span>
              </button>
            {/each}
          </div>
        {:else if state.phase === 'endgame'}
          <div class="snk-colors-grid">
            {#each SNOOKER_COLORS_ORDER as colorId, idx (colorId)}
              {@const b = SNOOKER_BALLS[colorId]}
              {@const isNext = idx === state.endgameColorIdx}
              <button
                class="snk-ball-btn"
                class:snk-btn-inactive={!isNext}
                class:snk-btn-next={isNext}
                disabled={!isNext}
                on:click={() => onPocketBall(colorId)}
              >
                <img src="{base}{b.icon}" alt={$t('snooker.balls.' + b.id)} />
                <span>{b.points} pts</span>
              </button>
            {/each}
          </div>
        {/if}

        {#if state.freeBallActive && state.mode === 'expert'}
          <button class="btn-main btn-gold snk-freeball-btn" on:click={onPlayFreeBall}>
            🎱 Free Ball
          </button>
        {/if}
      </div>

      <svelte:fragment slot="footer">
        <div class="game-bottombar">
          <button class="btn-fault" on:click={openFault}>{$t('snooker.faultTitle')}</button>
          <button class="btn-next" on:click={onEndTurn}>{$t('setup.next')}</button>
        </div>
      </svelte:fragment>
    </GameLayout>
  </div>
{/if}

<!-- ============== OVERLAY MULTI-SHOT ============== -->
<Overlay open={multiShotOpen} on:close={() => (multiShotOpen = false)}>
  {#if multiShot}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.multiShotTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {$t('snooker.multiShotHint')}
    </div>

    <div class="snk-multi-section">
      <div class="snk-multi-label">{$t('snooker.redsLabel')}</div>
      <div class="snk-multi-red-stepper">
        <button
          class="btn-round-sm"
          on:click={() => multiShotChangeReds(-1)}
          disabled={multiShot.reds <= 1}
        >
          −
        </button>
        <span class="snk-multi-red-value">{multiShot.reds}</span>
        <button
          class="btn-round-sm"
          on:click={() => multiShotChangeReds(+1)}
          disabled={multiShot.reds >= state.redsRemaining}
        >
          +
        </button>
      </div>
    </div>

    <div class="snk-multi-section">
      <div class="snk-multi-label">{$t('snooker.colorsLabel')}</div>
      <div class="snk-colors-grid">
        {#each SNOOKER_COLORS_ORDER as colorId (colorId)}
          {@const b = SNOOKER_BALLS[colorId]}
          <button
            class="snk-ball-btn"
            class:selected={multiShot.colors[colorId]}
            on:click={() => multiShotToggleColor(colorId)}
          >
            <img src="{base}{b.icon}" alt={$t('snooker.balls.' + b.id)} />
            <span>{b.points} pts</span>
          </button>
        {/each}
      </div>
    </div>

    <div class="snk-multi-total">
      {$t('snooker.totalLabel')} <strong>{msPoints?.total ?? 0} pts</strong>
    </div>

    <button class="btn-main btn-gold" on:click={confirmMultiShot}>{$t('setup.validate')}</button>
    <button class="btn-main btn-gray" on:click={() => (multiShotOpen = false)}>
      {$t('common.cancel')}
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY FAUTE ============== -->
<Overlay open={faultOpen} on:close={() => (faultOpen = false)}>
  {#if state}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.faultTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {$t('snooker.faultHint', { values: { min: getMinFault(state) } })}
    </div>
    <div class="snk-fault-stepper">
      <button
        class="btn-round-sm"
        on:click={() => changeFaultValue(-1)}
        disabled={faultValue <= getMinFault(state)}
      >
        −
      </button>
      <span class="snk-fault-value">{faultValue}</span>
      <button class="btn-round-sm" on:click={() => changeFaultValue(+1)} disabled={faultValue >= 7}>
        +
      </button>
    </div>

    {#if state.redsRemaining > 0}
      <div class="snk-option-row">
        <span class="option-label">{$t('snooker.redsPocketedFault')}</span>
        <div
          class="snk-toggle-track"
          class:on={faultRedPotted}
          on:click={toggleFaultRedPotted}
          role="switch"
          aria-checked={faultRedPotted}
          tabindex="0"
          on:keydown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleFaultRedPotted()}
        >
          <div class="snk-toggle-thumb"></div>
        </div>
      </div>

      {#if faultRedPotted}
        <div class="snk-multi-section">
          <div class="snk-multi-red-stepper">
            <button
              class="btn-round-sm"
              on:click={() => changeFaultRedsPocketed(-1)}
              disabled={faultRedsPocketed <= 1}
            >
              −
            </button>
            <span class="snk-multi-red-value">{faultRedsPocketed}</span>
            <button
              class="btn-round-sm"
              on:click={() => changeFaultRedsPocketed(+1)}
              disabled={faultRedsPocketed >= state.redsRemaining}
            >
              +
            </button>
          </div>
        </div>
      {/if}
    {/if}

    <button class="btn-main btn-gold" on:click={confirmFault}>{$t('setup.validate')}</button>
    <button class="btn-main btn-gray" on:click={() => (faultOpen = false)}>
      {$t('common.cancel')}
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY EXPERT — choix après faute ============== -->
<Overlay open={expertChoiceOpen} on:close={() => (expertChoiceOpen = false)}>
  {#if state}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.expertChoiceTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);margin-bottom:14px;">
      {$t('snooker.expertChoiceHint', { values: { value: pendingFaultValue } })}
    </div>
    <button class="btn-main btn-gold" on:click={() => expertChoice('take')}>
      {$t('snooker.takePoints')}
    </button>
    <button class="btn-main btn-gray snk-choice-btn" on:click={() => expertChoice('replayOrigin')}>
      {$t('snooker.replayOrigin')}
      <span class="snk-choice-hint">{$t('snooker.replayOriginHint')}</span>
    </button>
    <button class="btn-main btn-gray snk-choice-btn" on:click={() => expertChoice('replayNew')}>
      {$t('snooker.replayNew')}
      <span class="snk-choice-hint">{$t('snooker.replayNewHint')}</span>
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY FREE BALL ============== -->
<Overlay
  open={freeBallAskOpen}
  on:close={() => (freeBallAskOpen = false)}
  dismissOnBackdrop={false}
>
  <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.freeBallTitle')}</h2>
  <div
    style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);
              line-height:1.6;margin-bottom:14px;"
  >
    {$t('snooker.freeBallHint')}
  </div>
  <button class="btn-main btn-gold" on:click={() => freeBallChoice(true)}>
    {$t('snooker.useFreeBall')}
  </button>
  <button class="btn-main btn-gray" on:click={() => freeBallChoice(false)}>
    {$t('snooker.noFreeBall')}
  </button>
</Overlay>

<!-- ============== OVERLAY ÉGALITÉ ============== -->
<Overlay open={tieOpen} dismissOnBackdrop={false} showClose={false}>
  <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.tieTitle')}</h2>
  <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);margin-bottom:14px;">
    {$t('snooker.tieHint', { values: { names: tieNames, score: tieScore } })}
  </div>
  <button class="btn-main btn-gold snk-choice-btn" on:click={onRespotBlack}>
    {$t('snooker.respotBlack')}
    <span class="snk-choice-hint">{$t('snooker.respotBlackHint')}</span>
  </button>
  <button class="btn-main btn-gray" on:click={finishDraw}>
    {$t('snooker.declareDraw')}
  </button>
  <button class="btn-main btn-gray" on:click={onUndoFromTie}>
    {$t('win.undo')}
  </button>
</Overlay>

<!-- ============== WIN avec ranking ============== -->
<WinOverlay
  open={phase === 'win'}
  trophy={isDraw ? '🤝' : '🏆'}
  name={winnerName}
  sub={winSubText}
  canUndo={state?.history?.length > 0}
  on:undo={onUndoFromWin}
  on:replay={replay}
  on:newGame={newGame}
>
  {#if finalRanking.length > 0}
    <div class="snk-final-ranking">
      {#each finalRanking as p, i (p.name)}
        {@const isTop = i === 0 || (isDraw && p.score === finalRanking[0].score)}
        <div class="snk-ranking-row" class:winner={isTop}>
          <span>
            {isTop ? (isDraw ? '🤝' : '🏆') : EMOJIS[state.players.indexOf(p) % EMOJIS.length]}
          </span>
          <span class="snk-rank-name">{p.name}</span>
          <span class="snk-rank-score">{p.score} pts</span>
          <span class="snk-rank-break">🏅 {p.bestBreak}</span>
        </div>
      {/each}
    </div>
  {/if}
</WinOverlay>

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
<RulesViewer gameId="snooker" open={rulesOpen} on:close={() => (rulesOpen = false)} />

<style>
  .snk-choice-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }
  .snk-choice-hint {
    font-size: 11px;
    font-weight: 400;
    opacity: 0.7;
  }
  .setup,
  .game {
    width: var(--content-w, 92%);
    max-width: var(--content-max, 480px);
    padding-top: 10px;
  }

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
    color: rgba(var(--color-gold-rgb), 0.85);
    margin: 6px 0 4px;
    font-style: italic;
  }

  .sep {
    height: 1px;
    background: rgba(var(--color-text-rgb), 0.1);
    margin: 16px 0;
  }

  .ns-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  /* Toggle mode (simple/expert) */
  .toggle-group {
    display: flex;
    gap: 8px;
    background: rgba(0, 0, 0, 0.25);
    border-radius: 50px;
    padding: 4px;
    margin-bottom: 10px;
  }
  .toggle-btn {
    flex: 1;
    border: none;
    background: transparent;
    color: rgba(var(--color-text-rgb), 0.6);
    padding: 10px 12px;
    border-radius: 50px;
    cursor: pointer;
    font-family: inherit;
    font-size: 13px;
    font-weight: bold;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .toggle-btn.active {
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    color: var(--color-pool);
  }

  .recap-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
  }
  .recap-row {
    background: rgba(0, 0, 0, 0.2);
    border-radius: 10px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
  }
  .recap-emoji {
    font-size: 18px;
    width: 26px;
    text-align: center;
  }
  .recap-name {
    flex: 1;
    text-align: left;
    color: white;
  }

  /* ── 2 joueurs : cartes style Chicago ── */
  .snk-scores-2p {
    display: flex;
    gap: 12px;
    margin-bottom: 10px;
  }

  .snk-card-2p {
    flex: 1;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 16px;
    padding: 14px 10px 12px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    transition:
      border-color 0.3s,
      box-shadow 0.3s;
  }

  .snk-card-2p.snk-card-active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.25);
  }

  .snk-card-emoji {
    font-size: 22px;
  }

  .snk-card-name {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.6);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .snk-card-2p.snk-card-active .snk-card-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .snk-card-score {
    font-size: 42px;
    font-weight: bold;
    color: white;
    line-height: 1;
  }

  .snk-card-2p.snk-card-active .snk-card-score {
    color: var(--color-gold);
    text-shadow: 0 0 20px rgba(var(--color-gold-rgb), 0.5);
  }

  .snk-card-break {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.45);
    margin-top: 2px;
  }

  /* ===== Scoreboard ===== */
  .snk-scoreboard {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 10px;
  }

  @media (min-width: 700px) {
    .snk-scoreboard {
      display: grid;
      grid-template-columns: repeat(var(--tab-cols, 1), 1fr);
      gap: 6px;
    }
  }

  .snk-score-card {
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

  .snk-score-card.active {
    border-color: var(--color-gold);
    box-shadow: 0 0 12px rgba(var(--color-gold-rgb), 0.2);
  }

  .snk-score-emoji {
    font-size: 16px;
    width: 22px;
    text-align: center;
  }

  .snk-score-name {
    flex: 1;
    color: rgba(var(--color-text-rgb), 0.85);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .snk-score-card.active .snk-score-name {
    color: var(--color-gold);
    font-weight: bold;
  }

  .snk-score-pts {
    font-weight: bold;
    color: white;
    font-size: 18px;
  }

  .snk-score-card.active .snk-score-pts {
    color: var(--color-gold);
  }

  .snk-best-break {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.5);
  }

  /* ===== Bandeau actif ===== */
  .snk-active-info {
    background: rgba(var(--color-gold-rgb), 0.08);
    border: 1px solid rgba(var(--color-gold-rgb), 0.35);
    border-radius: 14px;
    padding: 10px 14px;
    margin-bottom: 12px;
    text-align: center;
  }

  .snk-active-name {
    font-size: 16px;
    font-weight: bold;
    color: var(--color-gold);
  }

  .snk-break-now {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.85);
    margin-top: 2px;
  }

  .snk-phase-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.55);
    margin-top: 4px;
  }

  .snk-max-remaining {
    color: rgba(var(--color-gold-rgb), 0.75);
  }

  /* ===== Action zone ===== */
  .snk-action-zone {
    background: rgba(0, 0, 0, 0.25);
    border-radius: 16px;
    padding: 14px;
    margin-bottom: 12px;
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
  }

  .snk-red-wrap {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
  }

  .snk-colors-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .snk-ball-btn {
    background: rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 14px;
    padding: 8px 4px;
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

  .snk-ball-btn img {
    width: 42px;
    height: 42px;
    object-fit: contain;
  }

  .snk-ball-btn span {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.7);
    font-weight: bold;
  }

  .snk-ball-btn:active:not(:disabled) {
    transform: scale(0.97);
  }

  .snk-ball-btn:not(:disabled):hover {
    border-color: rgba(var(--color-gold-rgb), 0.6);
    box-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.15);
  }

  .snk-ball-btn.selected {
    border-color: var(--color-gold);
    background: rgba(var(--color-gold-rgb), 0.12);
  }

  .snk-btn-inactive {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .snk-btn-next {
    border-color: var(--color-gold);
    box-shadow: 0 0 12px rgba(var(--color-gold-rgb), 0.3);
  }

  .btn-multired {
    width: 100%;
    padding: 12px;
    background: rgba(var(--color-text-rgb), 0.08);
    border: 1px solid rgba(var(--color-text-rgb), 0.2);
    border-radius: 12px;
    color: white;
    font-family: inherit;
    font-size: 14px;
    cursor: pointer;
    transition: background 0.15s;
  }
  .btn-multired:hover:not(:disabled) {
    background: rgba(var(--color-text-rgb), 0.15);
  }
  .btn-multired:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .snk-freeball-btn {
    margin-top: 10px;
  }

  /* ===== Multi-shot overlay ===== */
  .snk-multi-section {
    margin-bottom: 14px;
  }
  .snk-multi-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.55);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 6px;
  }
  .snk-multi-red-stepper {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
  }
  .snk-multi-red-value {
    font-size: 28px;
    font-weight: bold;
    color: var(--color-gold);
    min-width: 40px;
    text-align: center;
  }
  .snk-multi-total {
    text-align: center;
    font-size: 16px;
    margin: 12px 0;
    color: rgba(var(--color-text-rgb), 0.85);
  }
  .snk-multi-total strong {
    color: var(--color-gold);
    font-size: 22px;
  }

  /* ===== Faute overlay : toggle rouge empochée ===== */
  .snk-option-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    cursor: pointer;
    padding: 6px 0;
  }

  .snk-option-row .option-label {
    font-size: 14px;
    font-weight: bold;
    color: rgba(var(--color-text-rgb), 0.85);
  }

  .snk-toggle-track {
    width: 46px;
    height: 26px;
    border-radius: 13px;
    background: rgba(var(--color-text-rgb), 0.15);
    border: 1px solid rgba(var(--color-text-rgb), 0.25);
    position: relative;
    flex-shrink: 0;
    cursor: pointer;
    transition:
      background 0.2s,
      border-color 0.2s;
  }

  .snk-toggle-track.on {
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    border-color: var(--color-gold);
  }

  .snk-toggle-thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
    transition: transform 0.2s;
  }

  .snk-toggle-track.on .snk-toggle-thumb {
    transform: translateX(20px);
  }

  /* ===== Faute overlay ===== */
  .snk-fault-stepper {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 16px;
    margin: 8px 0 14px;
  }
  .snk-fault-value {
    font-size: 36px;
    font-weight: bold;
    color: var(--color-gold);
    min-width: 50px;
    text-align: center;
  }

  /* btn-round-sm pour stepper */
  :global(.btn-round-sm) {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    border: none;
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    color: var(--color-pool);
    font-size: 18px;
    font-weight: bold;
    cursor: pointer;
    box-shadow: 0 3px 0 var(--color-gold-dark);
    transition:
      transform 0.1s,
      box-shadow 0.1s,
      opacity 0.15s;
    line-height: 1;
  }
  :global(.btn-round-sm:active:not(:disabled)) {
    transform: translateY(2px);
    box-shadow: none;
  }
  :global(.btn-round-sm:disabled) {
    opacity: 0.35;
    cursor: not-allowed;
  }

  /* ===== Bottombar ===== */
  .game-bottombar {
    display: flex;
    gap: 10px;
  }

  .btn-fault {
    flex: 1;
    padding: 14px;
    background: linear-gradient(145deg, #f44336, #c62828);
    color: white;
    border: none;
    border-radius: 50px;
    font-family: inherit;
    font-size: 15px;
    font-weight: bold;
    cursor: pointer;
    box-shadow: 0 4px 0 #8b0000;
    transition:
      transform 0.1s,
      box-shadow 0.1s;
  }
  .btn-fault:active {
    transform: translateY(2px);
    box-shadow: none;
  }

  .btn-next {
    flex: 1;
    padding: 14px;
    background: linear-gradient(145deg, #2196f3, #1565c0);
    color: white;
    border: none;
    border-radius: 50px;
    font-family: inherit;
    font-size: 15px;
    font-weight: bold;
    cursor: pointer;
    box-shadow: 0 4px 0 #0d47a1;
    transition:
      transform 0.1s,
      box-shadow 0.1s;
  }
  .btn-next:active {
    transform: translateY(2px);
    box-shadow: none;
  }

  /* ===== Final ranking ===== */
  .snk-final-ranking {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 16px;
  }
  .snk-ranking-row {
    background: rgba(0, 0, 0, 0.25);
    border-radius: 10px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
  }
  .snk-ranking-row.winner {
    background: rgba(var(--color-gold-rgb), 0.15);
    border: 1px solid var(--color-gold);
  }
  .snk-rank-name {
    flex: 1;
    text-align: left;
    color: white;
  }
  .snk-rank-score {
    font-weight: bold;
    color: var(--color-gold);
  }
  .snk-rank-break {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.6);
  }
</style>
