<!--
  Page complète du Snooker.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
   - 'setup1' → nb joueurs + mode (simple / expert)
   - 'setup2' → noms
   - 'setup3' → recap
   - 'game'   → 3 phases internes (red / color / endgame)
   - 'win'    → victoire avec classement final (SessionOverlays, comme les récaps de match)

  Overlays modaux superposés à 'game' :
   - multiShotOpen   : empocher plusieurs rouges en un coup
   - faultOpen       : sélecteur de valeur de faute
   - expertChoiceOpen: choix prendre points / faire rejouer depuis la
                       position d'origine ou la nouvelle position (mode expert)
   - freeBallAskOpen : proposer la free ball (mode expert, après faute)
   - tieOpen         : égalité en fin de frame → remettre la noire / match nul
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
  import { onMount } from 'svelte';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import Overlay from '#lib/components/Overlay.svelte';
  import PlayerCountHint from '#lib/components/PlayerCountHint.svelte';
  import NumberSelector from '#lib/components/NumberSelector.svelte';
  import PlayerSetupList from '#lib/components/PlayerSetupList.svelte';
  import MatchSetup from '#lib/components/MatchSetup.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { nameSetup, profilesByName, resizeSetup, teamOrder } from '#lib/session/setup.js';
  import { drawGemPair, gemLabels, isTeamLabel } from '#lib/session/teamNames.js';
  import {
    buildTeams,
    fillUnnamed,
    hasEmptyTeam,
    shuffledTeams,
    toggleTeam as toggledTeam
  } from '#lib/session/teams.js';
  import Switch from '#lib/components/Switch.svelte';
  import ShuffleIcon from '#lib/components/ShuffleIcon.svelte';
  import { createOrderPrompt } from '#lib/session/orderPrompt.svelte.js';
  import NextOrderDialog from '#lib/components/NextOrderDialog.svelte';
  import { showToast } from '#lib/stores/toast.js';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import {
    SNOOKER_BALLS,
    SNOOKER_COLORS_ORDER,
    SNOOKER_MIN_PLAYERS,
    SNOOKER_MAX_PLAYERS,
    SNOOKER_DEFAULT_PLAYERS,
    SNOOKER_MIN_FAULT,
    createInitialState,
    createTeamState,
    teamScore,
    currentTeam,
    pocketBall,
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
  } from '#lib/games/snooker.js';

  const EMOJIS = ['🟡', '🔵', '🔴', '⚪'];

  // ── Session (phase, fin de partie, match) ──────────────
  const session = createGameSession({
    gameId: 'snooker',
    initialPhase: 'setup1',
    startNext: requestNextGame,
    onUndo: () => {
      game = undo(game);
      winnerName = null;
      isDraw = false;
      winnerScore = 0;
      winnerBreak = 0;
      winTeam = null;
      finalRanking = [];
    },
    persist: {
      // Décisions en attente incluses : égalité de fin de frame, choix après
      // une faute (mode expert), bille libre.
      snapshot: () => ({
        game,
        ...orderPrompt.snapshot(),
        picks,
        setupPlayers,
        randomizeOrder,
        breakOrder,
        mode,
        shortMode,
        picksMap,
        tieOpen,
        tiePlayers,
        tieScore,
        expertChoiceOpen,
        pendingFaultValue,
        pendingRedsPocketed,
        freeBallAskOpen,
        teamMode,
        playerTeams,
        teamSetup,
        firstTeam
      }),
      restore: (d) => {
        orderPrompt.restore(d);
        ({
          game,
          picks,
          setupPlayers,
          randomizeOrder,
          breakOrder,
          mode,
          shortMode,
          picksMap,
          tieOpen,
          tiePlayers,
          tieScore,
          expertChoiceOpen,
          pendingFaultValue,
          pendingRedsPocketed,
          freeBallAskOpen
        } = d);
        count = setupPlayers.length;
        teamMode = d.teamMode ?? false;
        playerTeams = d.playerTeams ?? setupPlayers.map((_, i) => i % 2);
        teamSetup = d.teamSetup ?? null;
        firstTeam = d.firstTeam ?? 0;
        winnerName = null;
        winTeam = null;
        isDraw = false;
        finalRanking = [];
      },
      players: () => game.players.map((p) => p.name)
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── Mode match ────────────────────────────────────────
  let matchMode = $state(false);
  let matchTotalGames = $state(3);
  let picks = $state([]);
  let picksMap = {};

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    if (session.resume()) return;
    const pending = session.pendingMatch();
    if (!pending) return;
    // match en équipes : la composition n'est plus connue, retour aux réglages
    const _t = get(t);
    if (pending.players.some((n) => isTeamLabel(_t, n))) return;
    const p = pending.players;
    count = p.length;
    setupPlayers = p.map((name) => ({ name }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = p.map((name) => ({ name, profileId: null }));
    startGame();
  });

  // Setup
  let count = $state(SNOOKER_DEFAULT_PLAYERS);
  let mode = $state('simple');
  let shortMode = $state(false);
  let randomizeOrder = $state(true);
  let breakOrder = $state('alternate');
  let setupPlayers = $state([]);

  // ── Mode équipe (3 joueurs ou plus) ───────────────────
  let teamMode = $state(false);
  /** Équipe de chaque joueur saisi : 0 = A, 1 = B. */
  let playerTeams = $state([0, 1]);
  const teamsOn = $derived(teamMode && count >= 3);
  // même longueur que les joueurs ; les nouveaux alternent A, B
  $effect.pre(() => {
    if (playerTeams.length !== count) {
      playerTeams = Array.from({ length: count }, (_, i) => playerTeams[i] ?? i % 2);
    }
  });
  const toggleTeam = (i) => (playerTeams = toggledTeam(playerTeams, i));
  const randomizeTeams = () => (playerTeams = shuffledTeams(count, Math.random, playerTeams));
  /** Duo de pierres précieuses des équipes, tiré en arrivant au récapitulatif. */
  let gemPair = $state(0);
  /**
   * Équipes de la partie lancée, dans l'ordre saisi : { label, players }.
   * null hors mode équipe.
   * @type {{ label: string, players: string[] }[]|null}
   */
  let teamSetup = null;
  /** Équipe qui a cassé la 1re partie du match : la casse alterne à partir d'elle. */
  let firstTeam = 0;
  /** Équipes affichées au récapitulatif (3e écran). */
  const recapTeams = $derived(
    teamsOn ? buildTeams(picks, playerTeams, gemLabels($t, gemPair)) : null
  );

  function gotoSetup2() {
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    if (teamsOn) {
      const _t = get(t);
      const filled = fillUnnamed(picks, playerTeams, (i) =>
        _t('setup.defaultPlayer', { values: { n: i + 1 } })
      );
      if (hasEmptyTeam(filled.teams)) {
        showToast(_t('teams.onePlayerPerTeam'));
        return;
      }
      ({ picks, teams: playerTeams } = filled);
      gemPair = drawGemPair();
    }
    setupPlayers = nameSetup(setupPlayers, picks, (i) =>
      get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    );
    session.phase = 'setup3';
  }

  function launch() {
    orderPrompt.reset();
    teamSetup = teamsOn
      ? buildTeams(picks, playerTeams, gemLabels(get(t), gemPair)).map((tm) => ({
          label: tm.label,
          players: tm.players.map((p) => p.name)
        }))
      : null;
    session.beginMatch(
      matchMode,
      teamSetup ? teamSetup.map((tm) => tm.label) : setupPlayers.map((p) => p.name),
      matchTotalGames
    );
    startGame();
  }

  // ── Partie ─────────────────────────────────────────────
  let game = $state.raw(null);
  let winnerName = $state(null);
  let winnerScore = $state(0);
  let winnerBreak = $state(0);
  let finalRanking = $state.raw([]); // raw : on retrouve ses joueurs dans game.players (indexOf)
  let isDraw = $state(false);
  let drawScore = $state(0);
  /** Équipe gagnante (null : pas en équipes, ou égalité). */
  let winTeam = $state(null);
  /** Joueurs de l'équipe gagnante, « Alice & Chloé ». */
  let winMembers = $state('');

  /** Ordre entre les parties d'un match, et la question « Ordre de jeu ». */
  const orderPrompt = createOrderPrompt(session);

  // Partie suivante d'un match : à 3 joueurs ou plus avec l'ordre aléatoire,
  // on demande s'il faut garder l'ordre ou le retirer au sort
  function requestNextGame() {
    if (teamSetup) {
      return orderPrompt.next({
        asks: randomizeOrder && teamSetup.some((tm) => tm.players.length > 1),
        breaker: () => teamSetup[nextTeamOrder().starterTeam].label,
        team: true,
        start: startGame
      });
    }
    orderPrompt.nextGame({
      players: $state.snapshot(setupPlayers),
      randomize: randomizeOrder,
      breakOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      start: startGame
    });
  }

  // En équipes : la casse alterne entre les équipes (ou va à l'équipe
  // gagnante) ; « Nouvel ordre » retire au sort l'ordre dans chaque équipe.
  function nextTeamOrder(reshuffle = false) {
    const previous = game?.teams
      ? game.teams.map((tm) => tm.members.map((i) => game.players[i].name))
      : null;
    return teamOrder(teamSetup, {
      match: session.match,
      randomize: randomizeOrder,
      breakOrder,
      previous,
      firstTeam,
      reshuffle
    });
  }

  function startTeamGame(reshuffle) {
    const { match } = session;
    if (!match.isActive || match.results.length === 0) {
      orderPrompt.reset();
    }
    const next = nextTeamOrder(reshuffle);
    if (!match.isActive || match.results.length === 0) firstTeam = next.starterTeam;
    game = createTeamState(next.teams, mode, shortMode, { starterTeam: next.starterTeam });
  }

  function startGame(reshuffle = false) {
    picksMap = profilesByName(picks);
    if (teamSetup) {
      startTeamGame(reshuffle);
      return started();
    }
    const players = orderPrompt.arrange($state.snapshot(setupPlayers), {
      randomize: randomizeOrder,
      breakOrder,
      // ordre de la partie qui vient de se terminer (match)
      previous: game?.players.map((p) => p.name) ?? null,
      reshuffle
    });
    game = createInitialState(players, mode, shortMode);
    started();
  }

  function started() {
    winnerName = null;
    winTeam = null;
    winMembers = '';
    finalRanking = [];
    isDraw = false;
    tieOpen = false;
    session.phase = 'game';
    showToast(get(t)('toast.starts', { values: { name: game.players[game.currentIndex].name } }));
  }

  // ── Empocher une bille ────────────────────────────────
  function onPocketBall(ballId) {
    const { newState, outcome } = pocketBall(game, ballId);
    game = newState;
    if (outcome.kind !== 'continue') {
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
    } else if (outcome.kind === 'teamWin') {
      finishTeamWin(outcome.winner);
    } else {
      finishWin(outcome.winner);
    }
  }

  const membersOf = (ti) => game.teams[ti].members.map((i) => game.players[i]);

  /** Frame gagnée par l'équipe `ti`. */
  function finishTeamWin(ti) {
    isDraw = false;
    winTeam = ti;
    winnerName = game.teams[ti].label;
    winnerScore = teamScore(game, ti);
    winMembers = membersOf(ti)
      .map((p) => p.name)
      .join(' & ');
    finishFrame(membersOf(ti).map((p) => p.name));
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
    finishFrame(tiePlayers.map((i) => game.players[i].name));
  }

  function finishFrame(winners) {
    const teams = game.teams;
    // en équipes : les joueurs de l'équipe gagnante d'abord, puis les autres
    const first = winTeam ?? 0;
    finalRanking = teams ? [...membersOf(first), ...membersOf(1 - first)] : rankedPlayers(game);
    session.finish({
      history: {
        players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
        winners,
        scores: Object.fromEntries(game.players.map((p) => [p.name, p.score])),
        extras: Object.fromEntries(game.players.map((p) => [p.name, { breakMax: p.bestBreak }])),
        ...(teams && { teams: teams.map((_, ti) => membersOf(ti).map((p) => p.name)) })
      },
      match: teams
        ? {
            winners: winTeam === null ? teams.map((tm) => tm.label) : [teams[winTeam].label],
            allScores: teams.map((tm, ti) => ({ name: tm.label, score: teamScore(game, ti) }))
          }
        : { winners, allScores: game.players.map((p) => ({ name: p.name, score: p.score })) }
    });
  }

  // ── Égalité en fin de frame ───────────────────────────
  let tieOpen = $state(false);
  let tiePlayers = $state([]);
  let tieScore = $state(0);

  function onRespotBlack() {
    tieOpen = false;
    game = respotBlack(game, tiePlayers);
    showToast(
      get(t)('snooker.toast.respot', { values: { name: game.players[game.currentIndex].name } })
    );
  }

  function onUndoFromTie() {
    tieOpen = false;
    game = undo(game);
    showToast(get(t)('toast.finalShotCancelled'));
  }

  // ── Multi-shot overlay ────────────────────────────────
  let multiShotOpen = $state(false);
  let multiShot = $state(null);

  function openMultiShot() {
    multiShot = { reds: Math.min(2, game.redsRemaining) };
    multiShotOpen = true;
  }

  function multiShotChangeReds(delta) {
    const next = Math.min(game.redsRemaining, Math.max(2, multiShot.reds + delta));
    multiShot = { reds: next };
  }

  function confirmMultiShot() {
    const { newState, points } = applyMultiShot(game, multiShot);
    game = newState;
    multiShotOpen = false;
    showToast(get(t)('snooker.toast.multiShot', { values: { reds: multiShot.reds, points } }));
  }

  // ── Faute ──────────────────────────────────────────────
  let faultOpen = $state(false);
  let faultValue = $state(SNOOKER_MIN_FAULT);
  let faultRedPotted = $state(false);
  let faultRedsPocketed = $state(0);
  let pendingFaultValue = $state(0);
  let pendingRedsPocketed = $state(0);

  let expertChoiceOpen = $state(false);
  let freeBallAskOpen = $state(false);

  function openFault() {
    faultValue = getMinFault(game);
    faultRedPotted = false;
    faultRedsPocketed = 0;
    faultOpen = true;
  }

  function changeFaultValue(delta) {
    const min = getMinFault(game);
    faultValue = Math.max(min, Math.min(7, faultValue + delta));
  }

  function toggleFaultRedPotted() {
    faultRedPotted = !faultRedPotted;
    faultRedsPocketed = faultRedPotted ? 1 : 0;
  }

  function changeFaultRedsPocketed(delta) {
    faultRedsPocketed = Math.max(1, Math.min(game.redsRemaining, faultRedsPocketed + delta));
  }

  function confirmFault() {
    faultOpen = false;
    if (game.respotPlayers) {
      // Faute sur la noire remise en jeu : fin de la frame
      const { newState, outcome } = applyFaultRespot(game, faultValue);
      game = newState;
      showToast(get(t)('snooker.toast.fault', { values: { value: faultValue } }));
      handleFrameEnd(outcome);
    } else if (game.mode === 'simple') {
      const { newState } = applyFaultSimple(game, faultValue, faultRedsPocketed);
      game = newState;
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
      game,
      pendingFaultValue,
      choice,
      pendingRedsPocketed
    );
    game = newState;
    if (choice !== 'take') {
      const key =
        choice === 'replayNew' ? 'snooker.toast.faultReplayNew' : 'snooker.toast.faultReplay';
      showToast(
        get(t)(key, {
          values: { value: pendingFaultValue, name: game.players[game.currentIndex].name }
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
    game = setFreeBall(game, useFreeBall);
    if (useFreeBall) {
      showToast(
        get(t)('snooker.toast.freeball', {
          values: { name: game.players[game.currentIndex].name }
        })
      );
    }
  }

  function onPlayFreeBall() {
    game = playFreeBall(game);
    showToast(get(t)('snooker.toast.freeballPlayed'));
  }

  // ── Suivant volontaire / Annuler ──────────────────────
  function onEndTurn() {
    game = endTurn(game);
    showToast(get(t)('toast.yourTurn', { values: { name: game.players[game.currentIndex].name } }));
  }

  function onUndo() {
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  let rulesOpen = $state(false);

  // Helpers réactifs
  const activePlayer = $derived(game ? game.players[game.currentIndex] : null);
  const phaseInfo = $derived(game ? phaseLabel(game) : null);
  const phaseLabelText = $derived(
    phaseInfo
      ? $t(phaseInfo.key, {
          values: phaseInfo.ball
            ? { ball: $t('snooker.balls.' + phaseInfo.ball), points: phaseInfo.points }
            : {}
        })
      : ''
  );
  const winSubText = $derived(
    isDraw
      ? $t('snooker.drawSub', { values: { score: drawScore } })
      : winMembers
        ? $t('teams.winSub', { values: { players: winMembers, score: winnerScore } })
        : $t('snooker.winSub', { values: { score: winnerScore, breakMax: winnerBreak } })
  );
  // en équipes, l'égalité et la noire remise en jeu opposent les équipes
  const tieNames = $derived(
    game?.teams
      ? game.teams.map((tm) => tm.label).join(' & ')
      : tiePlayers.map((i) => game?.players[i]?.name).join(' & ')
  );
  const respotNames = $derived(
    !game?.respotPlayers
      ? ''
      : game.teams
        ? game.teams.map((tm) => tm.label).join(' & ')
        : game.respotPlayers.map((i) => game.players[i].name).join(' & ')
  );
  const activeTeam = $derived(game?.teams ? game.teams[currentTeam(game)] : null);
  const maxRemainingPoints = $derived(game ? maxPointsRemaining(game) : 0);
  const showMaxRemaining = $derived(
    game &&
      (game.phase === 'endgame' || (game.totalReds - game.redsRemaining) * 2 >= game.totalReds)
  );
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 1);
</script>

<!-- ============== SETUP 1 ============== -->
{#if session.phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src={asset('assets/3_billes_snooker.png')} alt="" class="icon-title" />
      {$t('games.names.snooker')}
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
      <PlayerCountHint gameId="snooker" {count} />
      {#if count >= 3}
        <div class="snk-team-switch">
          <Switch
            checked={teamMode}
            label={$t('setup.teamMode')}
            onchange={(v) => (teamMode = v)}
          />
        </div>
        {#if teamMode}
          <div class="setup-tip">{$t('snooker.teamTip')}</div>
        {/if}
      {/if}

      <div class="sep"></div>

      <div class="ns-label" style="margin-bottom:10px;">{$t('snooker.gameMode')}</div>
      <div class="toggle-group">
        <button
          class="toggle-btn"
          class:active={mode === 'simple'}
          onclick={() => (mode = 'simple')}
        >
          {$t('snooker.modeSimple')}
        </button>
        <button
          class="toggle-btn"
          class:active={mode === 'expert'}
          onclick={() => (mode = 'expert')}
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
      <img src={asset('assets/3_billes_snooker.png')} alt="" class="icon-title" />
      {$t('games.names.snooker')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 2, total: 3 } })} — {$t('setup.playerNames')}
    </div>

    <div class="popup-box setup-box">
      {#if teamsOn}
        <div class="snk-shuffle-row">
          <button
            class="snk-shuffle-teams"
            onclick={randomizeTeams}
            title={$t('teams.randomize')}
            aria-label={$t('teams.randomize')}
          >
            <ShuffleIcon size={18} />
          </button>
        </div>
      {/if}
      <PlayerSetupList
        bind:picks
        count={setupPlayers.length}
        teams={teamsOn ? playerTeams : null}
        ontoggle={toggleTeam}
        toggleTitle={$t('teams.toggle')}
      />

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
      <img src={asset('assets/3_billes_snooker.png')} alt="" class="icon-title" />
      {$t('games.names.snooker')}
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
        {#if recapTeams}
          {#each recapTeams as tm, ti (ti)}
            <div class="recap-row">
              <span class="recap-emoji">{ti === 0 ? '🔵' : '🔴'}</span>
              <span class="recap-name">
                <b>{tm.label}</b>
                {#if tm.players.length > 1}: {tm.players.map((p) => p.name).join(' & ')}{/if}
              </span>
            </div>
          {/each}
        {:else}
          {#each setupPlayers as p, i (i)}
            <div class="recap-row">
              <span class="recap-emoji">{EMOJIS[i % EMOJIS.length]}</span>
              <span class="recap-name">{p.name}</span>
            </div>
          {/each}
        {/if}
      </div>

      <MatchSetup
        bind:extraToggle={shortMode}
        extraToggleLabel={$t('snooker.shortMode')}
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
      tipsId="snooker"
      title={$t('games.names.snooker')}
      icon={asset('assets/3_billes_snooker.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Scoreboard : une carte par équipe (joueurs détaillés), ou par joueur -->
      {#if game.teams}
        <div class="snk-scores-2p">
          {#each game.teams as tm, ti (ti)}
            {@const active = currentTeam(game) === ti}
            <div
              class="snk-card-2p snk-team-card"
              class:team-a={ti === 0}
              class:team-b={ti === 1}
              class:snk-card-active={active}
            >
              <span class="snk-team-label">{tm.label}</span>
              <span class="snk-card-score">{teamScore(game, ti)}</span>
              <div class="snk-members">
                {#each tm.members as pi (pi)}
                  {@const p = game.players[pi]}
                  <div
                    class="snk-member"
                    class:now={game.currentIndex === pi}
                    aria-current={game.currentIndex === pi ? 'true' : undefined}
                  >
                    <span class="snk-member-name">{p.name}</span>
                    <small>
                      {$t('teams.memberLine', { values: { n: p.score, b: p.bestBreak } })}
                    </small>
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {:else if game.players.length === 2}
        <div class="snk-scores-2p">
          {#each game.players as player, i (i)}
            <div class="snk-card-2p" class:snk-card-active={i === game.currentIndex}>
              <span class="snk-card-emoji">{EMOJIS[i % EMOJIS.length]}</span>
              <span class="snk-card-name">{player.name}</span>
              <span class="snk-card-score">{player.score}</span>
              <span class="snk-card-break">🏅 {player.bestBreak}</span>
            </div>
          {/each}
        </div>
      {:else}
        <div class="snk-scoreboard" style="--tab-cols: {tabCols}">
          {#each game.players as player, i (i)}
            <div
              class="snk-score-card"
              class:active={i === game.currentIndex}
              aria-current={i === game.currentIndex ? 'true' : undefined}
            >
              <span class="snk-score-emoji">{EMOJIS[i % EMOJIS.length]}</span>
              <span class="snk-score-name">{player.name}</span>
              <span class="snk-score-pts">{player.score}</span>
              <span class="snk-best-break" title={$t('snooker.bestBreakTitle')}>
                🏅 {player.bestBreak}
              </span>
            </div>
          {/each}
        </div>
      {/if}

      {#snippet footer()}
        <!-- Bandeau actif et billes : collés en bas, toujours visibles
             même quand la liste des joueurs dépasse l'écran -->
        <!-- Bandeau actif -->
        <div class="snk-active-info">
          <div class="snk-active-name">
            {$t('snooker.currentTurn', { values: { name: activePlayer.name } })}
            {#if activeTeam}
              <span class="snk-active-team" class:team-b={currentTeam(game) === 1}>
                · {activeTeam.label}
              </span>
            {/if}
          </div>
          <div class="snk-break-now">
            {#if game.mustReplay}
              {$t('snooker.replaying')}
            {:else}
              {$t('snooker.currentBreak', { values: { n: activePlayer.currentBreak } })}
            {/if}
          </div>
          <div class="snk-phase-label">
            {#if game.phase !== 'endgame'}
              {$t('snooker.redsLeft', { values: { n: game.redsRemaining } })}
            {/if}
            {phaseLabelText}
          </div>
          {#if game.respotPlayers}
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
          {#if game.phase === 'red'}
            <div class="snk-red-wrap">
              <button class="snk-ball-btn" onclick={() => onPocketBall('red')}>
                <img src={dynamicAsset(SNOOKER_BALLS.red.icon)} alt={$t('snooker.balls.red')} />
                <span>1 pt</span>
              </button>
              <button
                class="btn-multired"
                onclick={openMultiShot}
                disabled={game.redsRemaining < 2}
              >
                {$t('snooker.multiShot')}
              </button>
            </div>
          {:else if game.phase === 'color'}
            <div class="snk-colors-grid">
              {#each SNOOKER_COLORS_ORDER as colorId (colorId)}
                {@const b = SNOOKER_BALLS[colorId]}
                <button class="snk-ball-btn" onclick={() => onPocketBall(colorId)}>
                  <img src={dynamicAsset(b.icon)} alt={$t('snooker.balls.' + b.id)} />
                  <span>{b.points} pts</span>
                </button>
              {/each}
            </div>
          {:else if game.phase === 'endgame'}
            <div class="snk-colors-grid">
              {#each SNOOKER_COLORS_ORDER as colorId, idx (colorId)}
                {@const b = SNOOKER_BALLS[colorId]}
                {@const isNext = idx === game.endgameColorIdx}
                <button
                  class="snk-ball-btn"
                  class:snk-btn-inactive={!isNext}
                  class:snk-btn-next={isNext}
                  disabled={!isNext}
                  onclick={() => onPocketBall(colorId)}
                >
                  <img src={dynamicAsset(b.icon)} alt={$t('snooker.balls.' + b.id)} />
                  <span>{b.points} pts</span>
                </button>
              {/each}
            </div>
          {/if}

          {#if game.freeBallActive && game.mode === 'expert'}
            <button class="btn-main btn-gold snk-freeball-btn" onclick={onPlayFreeBall}>
              🎱 Free Ball
            </button>
          {/if}
        </div>

        <div class="game-bottombar">
          <button class="btn-fault" onclick={openFault}>{$t('snooker.faultTitle')}</button>
          <button class="btn-next" onclick={onEndTurn}>{$t('setup.next')}</button>
        </div>
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ============== OVERLAY MULTI-SHOT ============== -->
<Overlay open={multiShotOpen} onclose={() => (multiShotOpen = false)}>
  {#if multiShot}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.multiShotTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {$t('snooker.multiShotHint')}
    </div>

    <div class="snk-multi-section">
      <div class="snk-multi-red-stepper">
        <button
          class="btn-round-sm"
          onclick={() => multiShotChangeReds(-1)}
          disabled={multiShot.reds <= 2}
        >
          −
        </button>
        <span class="snk-multi-red-value">{multiShot.reds}</span>
        <button
          class="btn-round-sm"
          onclick={() => multiShotChangeReds(+1)}
          disabled={multiShot.reds >= game.redsRemaining}
        >
          +
        </button>
      </div>
    </div>

    <button class="btn-main btn-gold" onclick={confirmMultiShot}>{$t('setup.validate')}</button>
    <button class="btn-main btn-gray" onclick={() => (multiShotOpen = false)}>
      {$t('common.cancel')}
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY FAUTE ============== -->
<Overlay open={faultOpen} onclose={() => (faultOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.faultTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {$t('snooker.faultHint', { values: { min: getMinFault(game) } })}
    </div>
    <div class="snk-fault-stepper">
      <button
        class="btn-round-sm"
        onclick={() => changeFaultValue(-1)}
        disabled={faultValue <= getMinFault(game)}
      >
        −
      </button>
      <span class="snk-fault-value">{faultValue}</span>
      <button class="btn-round-sm" onclick={() => changeFaultValue(+1)} disabled={faultValue >= 7}>
        +
      </button>
    </div>

    {#if game.redsRemaining > 0}
      <div class="snk-option-row">
        <span class="option-label">{$t('snooker.redsPocketedFault')}</span>
        <div
          class="snk-toggle-track"
          class:on={faultRedPotted}
          onclick={toggleFaultRedPotted}
          role="switch"
          aria-checked={faultRedPotted}
          tabindex="0"
          onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && toggleFaultRedPotted()}
        >
          <div class="snk-toggle-thumb"></div>
        </div>
      </div>

      {#if faultRedPotted}
        <div class="snk-multi-section">
          <div class="snk-multi-red-stepper">
            <button
              class="btn-round-sm"
              onclick={() => changeFaultRedsPocketed(-1)}
              disabled={faultRedsPocketed <= 1}
            >
              −
            </button>
            <span class="snk-multi-red-value">{faultRedsPocketed}</span>
            <button
              class="btn-round-sm"
              onclick={() => changeFaultRedsPocketed(+1)}
              disabled={faultRedsPocketed >= game.redsRemaining}
            >
              +
            </button>
          </div>
        </div>
      {/if}
    {/if}

    <button class="btn-main btn-gold" onclick={confirmFault}>{$t('setup.validate')}</button>
    <button class="btn-main btn-gray" onclick={() => (faultOpen = false)}>
      {$t('common.cancel')}
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY EXPERT — choix après faute ============== -->
<Overlay open={expertChoiceOpen} onclose={() => (expertChoiceOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.expertChoiceTitle')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);margin-bottom:14px;">
      {$t('snooker.expertChoiceHint', { values: { value: pendingFaultValue } })}
    </div>
    <button class="btn-main btn-gold" onclick={() => expertChoice('take')}>
      {$t('snooker.takePoints')}
    </button>
    <button class="btn-main btn-gray snk-choice-btn" onclick={() => expertChoice('replayOrigin')}>
      {$t('snooker.replayOrigin')}
      <span class="snk-choice-hint">{$t('snooker.replayOriginHint')}</span>
    </button>
    <button class="btn-main btn-gray snk-choice-btn" onclick={() => expertChoice('replayNew')}>
      {$t('snooker.replayNew')}
      <span class="snk-choice-hint">{$t('snooker.replayNewHint')}</span>
    </button>
  {/if}
</Overlay>

<!-- ============== OVERLAY FREE BALL ============== -->
<Overlay open={freeBallAskOpen} onclose={() => (freeBallAskOpen = false)} dismissOnBackdrop={false}>
  <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.freeBallTitle')}</h2>
  <div
    style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);
              line-height:1.6;margin-bottom:14px;"
  >
    {$t('snooker.freeBallHint')}
  </div>
  <button class="btn-main btn-gold" onclick={() => freeBallChoice(true)}>
    {$t('snooker.useFreeBall')}
  </button>
  <button class="btn-main btn-gray" onclick={() => freeBallChoice(false)}>
    {$t('snooker.noFreeBall')}
  </button>
</Overlay>

<!-- ============== OVERLAY ÉGALITÉ ============== -->
<Overlay open={tieOpen} dismissOnBackdrop={false} showClose={false}>
  <h2 style="text-align:center;margin-bottom:6px;">{$t('snooker.tieTitle')}</h2>
  <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.65);margin-bottom:14px;">
    {$t('snooker.tieHint', { values: { names: tieNames, score: tieScore } })}
  </div>
  <button class="btn-main btn-gold snk-choice-btn" onclick={onRespotBlack}>
    {$t('snooker.respotBlack')}
    <span class="snk-choice-hint">{$t('snooker.respotBlackHint')}</span>
  </button>
  <button class="btn-main btn-gray" onclick={finishDraw}>
    {$t('snooker.declareDraw')}
  </button>
  <button class="btn-main btn-gray" onclick={onUndoFromTie}>
    {$t('win.undo')}
  </button>
</Overlay>

<!-- ============== FIN DE PARTIE / MATCH ============== -->
<NextOrderDialog prompt={orderPrompt} />

<SessionOverlays
  {session}
  trophy={isDraw ? '🤝' : '🏆'}
  name={winnerName}
  sub={winSubText}
  canUndo={game?.history?.length > 0}
>
  {#if finalRanking.length > 0}
    <div class="snk-final-ranking">
      {#each finalRanking as p, i (p.name)}
        {@const isTop =
          p.team !== undefined
            ? p.team === winTeam
            : i === 0 || (isDraw && p.score === finalRanking[0].score)}
        <div class="snk-ranking-row" class:winner={isTop}>
          <span>
            {#if p.team !== undefined}
              {p.team === 0 ? '🔵' : '🔴'}
            {:else}
              {isTop ? (isDraw ? '🤝' : '🏆') : EMOJIS[game.players.indexOf(p) % EMOJIS.length]}
            {/if}
          </span>
          <span class="snk-rank-name">{p.name}</span>
          <span class="snk-rank-score">{p.score} pts</span>
          <span class="snk-rank-break">🏅 {p.bestBreak}</span>
        </div>
      {/each}
    </div>
  {/if}
</SessionOverlays>

<!-- ============== RULES ============== -->
<RulesViewer gameId="snooker" open={rulesOpen} onclose={() => (rulesOpen = false)} />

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

  /* Toggle mode (simple/expert) */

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

  /* ── Équipes : carte par équipe, joueurs détaillés (comme au Chicago) ── */
  .snk-team-card.team-a {
    --team-rgb: 100, 181, 246;
  }
  .snk-team-card.team-b {
    --team-rgb: 239, 154, 154;
  }
  .snk-team-card:not(.snk-card-active) {
    border-color: rgba(var(--team-rgb), 0.4);
  }
  .snk-team-card {
    min-width: 0;
    align-items: stretch;
    padding: 10px 8px 8px;
  }
  .snk-team-label {
    font-size: 12px;
    font-weight: bold;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: rgb(var(--team-rgb));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .snk-members {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 13px;
    text-align: left;
  }
  .snk-member {
    display: flex;
    justify-content: space-between;
    gap: 4px;
    padding: 3px 6px;
    border-radius: 8px;
    color: rgba(var(--color-text-rgb), 0.7);
  }
  .snk-member.now {
    background: rgba(255, 215, 0, 0.15);
    color: var(--color-gold);
    font-weight: bold;
  }
  .snk-member-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .snk-member small {
    opacity: 0.75;
    white-space: nowrap;
  }
  .snk-active-team {
    font-size: 13px;
    color: rgb(100, 181, 246);
  }
  .snk-active-team.team-b {
    color: rgb(239, 154, 154);
  }

  /* Réglages : mode équipe et équipes au hasard */
  .snk-team-switch {
    margin-top: 14px;
    text-align: left;
  }
  .snk-shuffle-row {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }
  .snk-shuffle-teams {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    border: 2px solid rgba(var(--color-text-rgb), 0.2);
    background: rgba(var(--color-text-rgb), 0.08);
    color: rgba(var(--color-text-rgb), 0.6);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-tap-highlight-color: transparent;
  }
  .snk-shuffle-teams:active {
    background: rgba(var(--color-text-rgb), 0.15);
    color: white;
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
