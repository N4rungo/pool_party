<!--
  Page des jeux de rotation : 9-Ball et 10-Ball (config dans rotationGames.js).

  Phases (portées par la session, voir $lib/session/gameSession.svelte.js) :
   - 'setup' → joueurs, mode équipe optionnel (3+ joueurs), ordre de casse, mode match
   - 'game'  → ordre de jeu (mode individuel) ou cartes équipes (mode équipe)
   - 'win'   → overlay de victoire

  2 joueurs  : toujours individuel, 2 boutons dorés
  3+ joueurs : toggle mode équipe (défaut OFF)
    OFF → chacun pour soi, 1 bouton → overlay de sélection
    ON  → équipes A/B, 2 boutons colorés + rappel de passage de main

  Logique individuelle : $lib/games/nineball.js  (game.players / game.breakerIndex)
  Logique équipes      : $lib/games/pool.js       (game.teams / game.breakerTeamIndex)
-->
<script>
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import GameLayout from '$lib/components/GameLayout.svelte';
  import Overlay from '$lib/components/Overlay.svelte';
  import RulesViewer from '$lib/components/RulesViewer.svelte';
  import NumberSelector from '$lib/components/NumberSelector.svelte';
  import MatchSetup from '$lib/components/MatchSetup.svelte';
  import PlayerPicker from '$lib/components/PlayerPicker.svelte';
  import ShuffleIcon from '$lib/components/ShuffleIcon.svelte';
  import SessionOverlays from '$lib/session/SessionOverlays.svelte';
  import { createGameSession } from '$lib/session/gameSession.svelte.js';
  import { showToast } from '$lib/stores/toast.js';
  import {
    createInitialState as createIndividualState,
    declareWinner as declareIndividualWinner,
    undo as undoIndividual
  } from '$lib/games/nineball.js';
  import {
    createInitialState as createTeamState,
    declareWinner as declareTeamWinner,
    undo as undoTeam
  } from '$lib/games/pool.js';

  /** @type {{ config: { id: string, ball: number, reminders: { key: string, highlight?: boolean }[] } }} */
  let { config } = $props();

  const PLAYER_EMOJIS = ['🟡', '🔵', '🔴', '⚪', '🟠', '🟣'];
  /** Clé i18n propre au jeu : `nineball.breakBadge`, `tenball.breakBadge`… */
  const k = (key) => `${config.id}.${key}`;
  const ballIcon = $derived(`${base}/assets/bille_${config.ball}.png`);

  // ── Session (phase, fin de partie, match) ──────────────
  // La config ne change pas pendant la vie de la page.
  // svelte-ignore state_referenced_locally
  const session = createGameSession({
    gameId: config.id,
    undoToast: 'toast.winCancelled',
    startNext: () =>
      teamMode ? startTeamGame(game.breakerTeamIndex) : startIndividualGame(game.breakerIndex),
    startFresh: () => (teamMode ? startTeamGame() : startIndividualGame()),
    onUndo: () => {
      if (teamMode) {
        game = undoTeam(game);
        winTeamIndex = null;
      } else {
        game = undoIndividual(game);
        winnerIndex = null;
      }
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── Setup ──────────────────────────────────────────────
  let playerCount = $state(2);
  let picks = $state([
    { name: '', profileId: null },
    { name: '', profileId: null }
  ]);
  let playerTeams = $state([0, 1]);
  let teamMode = $state(false);
  let randomOrder = $state(true);
  let breakOrder = $state('alternate');
  let matchMode = $state(false);
  let matchTotalGames = $state(3);

  /** Ajuste les emplacements de joueurs quand le nombre change. */
  function setPlayerCount(n) {
    if (n > playerCount) {
      for (let i = playerCount; i < n; i++) {
        picks.push({ name: '', profileId: null });
        playerTeams.push(i % 2);
      }
    } else {
      picks = picks.slice(0, n);
      playerTeams = playerTeams.slice(0, n);
    }
    // Pas de mode équipe à 2 joueurs
    if (n === 2) teamMode = false;
    playerCount = n;
  }

  const selectedIds = $derived(picks.map((p) => p.profileId).filter(Boolean));
  const selectedNames = $derived(picks.map((p) => p.name.trim().toLowerCase()).filter(Boolean));

  // ── Gestion des équipes ────────────────────────────────
  function toggleTeam(i) {
    playerTeams[i] = 1 - playerTeams[i];
  }

  function randomizeTeams() {
    const n = picks.length;
    const indices = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const half = Math.round(n / 2);
    const newTeams = new Array(n).fill(1);
    indices.slice(0, half).forEach((i) => (newTeams[i] = 0));
    playerTeams = newTeams;
  }

  function buildTeams(players) {
    const _t = get(t);
    const team = (idx) =>
      players
        .filter((p, i) => playerTeams[i] === idx && p.name.trim())
        .map((p) => ({ name: p.name.trim(), profileId: p.profileId }));
    const tA = team(0);
    const tB = team(1);
    return [
      { label: tA.length === 1 ? tA[0].name : _t('pool.teamA'), players: tA },
      { label: tB.length === 1 ? tB[0].name : _t('pool.teamB'), players: tB }
    ];
  }

  // ── État de partie ─────────────────────────────────────
  let game = $state.raw(null);
  let gamePlayers = $state.raw(null); // mode individuel
  let gameTeams = $state.raw(null); // mode équipe
  let gameBreakOrder = null;
  let picksMap = {};
  // Victoire individuelle
  let winnerIndex = $state(null);
  let winnerPickOpen = $state(false);
  // Victoire équipe
  let winTeamIndex = $state(null);

  let rulesOpen = $state(false);

  // ── Lancement ──────────────────────────────────────────
  function handleLaunch() {
    const _t = get(t);
    const defaultName = (i) => _t('setup.defaultPlayer', { values: { n: i + 1 } });
    gameBreakOrder = breakOrder;

    if (teamMode) {
      // ── Mode équipe ──
      let current = $state.snapshot(picks);
      if (!current.every((p) => p.name.trim())) {
        // Les joueurs sans nom complètent l'équipe la moins nombreuse
        let countA = current.filter((p, i) => p.name.trim() && playerTeams[i] === 0).length;
        let countB = current.filter((p, i) => p.name.trim() && playerTeams[i] === 1).length;
        const newTeams = [...playerTeams];
        current = current.map((p, i) => {
          if (p.name.trim()) return p;
          if (countA <= countB) {
            newTeams[i] = 0;
            countA++;
          } else {
            newTeams[i] = 1;
            countB++;
          }
          return { ...p, name: defaultName(i) };
        });
        picks = current;
        playerTeams = newTeams;
      } else if (!playerTeams.includes(0) || !playerTeams.includes(1)) {
        showToast(_t('pool.toast.onePlayerPerTeam'));
        return;
      }
      gameTeams = buildTeams(current);
      picksMap = Object.fromEntries(current.map((p) => [p.name.trim(), p.profileId]));
      session.beginMatch(
        matchMode,
        gameTeams.map((tm) => tm.label),
        matchTotalGames
      );
      startTeamGame(randomOrder ? null : 0);
    } else {
      // ── Mode individuel ──
      const finalPicks = $state
        .snapshot(picks)
        .map((p, i) => (p.name.trim() ? p : { ...p, name: defaultName(i) }));
      if (randomOrder) {
        for (let i = finalPicks.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [finalPicks[i], finalPicks[j]] = [finalPicks[j], finalPicks[i]];
        }
      }
      gamePlayers = finalPicks;
      picksMap = Object.fromEntries(finalPicks.map((p) => [p.name, p.profileId]));
      session.beginMatch(
        matchMode,
        finalPicks.map((p) => p.name),
        matchTotalGames
      );
      startIndividualGame();
    }
  }

  function startIndividualGame(initialBreakerIndex = null) {
    game = createIndividualState(gamePlayers, gameBreakOrder, initialBreakerIndex);
    winnerIndex = null;
    winnerPickOpen = false;
    session.phase = 'game';
    showToast(get(t)(k('toast.break'), { values: { name: game.players[game.breakerIndex].name } }));
  }

  function startTeamGame(initialBreakerIndex = null) {
    game = createTeamState(gameTeams, gameBreakOrder, initialBreakerIndex);
    winTeamIndex = null;
    session.phase = 'game';
    showToast(
      get(t)('pool.toast.break', { values: { team: game.teams[game.breakerTeamIndex].label } })
    );
  }

  // ── Ordre de jeu affiché (mode individuel) ─────────────
  const playOrder = $derived(
    !teamMode && game
      ? Array.from({ length: game.players.length }, (_, i) => {
          const pi = (game.breakerIndex + i) % game.players.length;
          return { ...game.players[pi], isBreaker: i === 0, playerIndex: pi };
        })
      : []
  );

  // ── Déclarer un vainqueur ──────────────────────────────
  function onDeclareWinner(idx) {
    if (teamMode) {
      const { newState } = declareTeamWinner(game, idx);
      game = newState;
      winTeamIndex = idx;

      const allPlayers = [...game.teams[0].players, ...game.teams[1].players];
      session.finish({
        history: {
          players: allPlayers.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners: game.teams[idx].players.map((p) => p.name),
          scores: Object.fromEntries(allPlayers.map((p) => [p.name, null]))
        },
        match: {
          winners: [game.teams[idx].label],
          allScores: game.teams.map((tm) => ({ name: tm.label, score: null }))
        }
      });
    } else {
      const { newState, outcome } = declareIndividualWinner(game, idx);
      game = newState;
      winnerIndex = idx;
      winnerPickOpen = false;

      session.finish({
        history: {
          players: gamePlayers.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners: [outcome.winner.name],
          scores: Object.fromEntries(gamePlayers.map((p) => [p.name, null]))
        },
        match: {
          winners: [outcome.winner.name],
          allScores: gamePlayers.map((p) => ({ name: p.name, score: null }))
        }
      });
    }
  }

  // ── Dérivés victoire ───────────────────────────────────
  const winnerPlayer = $derived(
    !teamMode && winnerIndex !== null && game ? game.players[winnerIndex] : null
  );
  const winnerTeam = $derived(
    teamMode && winTeamIndex !== null && game ? game.teams[winTeamIndex] : null
  );
  const winName = $derived(teamMode ? (winnerTeam?.label ?? '') : (winnerPlayer?.name ?? ''));
  const winSub = $derived(
    teamMode
      ? winnerTeam && winnerTeam.players.length > 1
        ? winnerTeam.players.map((p) => p.name).join(' & ')
        : $t('pool.winSub')
      : $t(k('winSub'))
  );
  const winOpen = $derived(
    session.phase === 'win' && (teamMode ? winTeamIndex !== null : winnerIndex !== null)
  );
  const canUndoWin = $derived(game?.history?.length > 0);
</script>

{#snippet reminders()}
  {#each config.reminders as r (r.key)}
    <div class="reminder-item" class:reminder-call={r.highlight}>{@html $t(k(r.key))}</div>
  {/each}
{/snippet}

<!-- ===== PHASE SETUP ===== -->
{#if session.phase === 'setup'}
  <div class="setup">
    <h1>
      <img src={ballIcon} alt="" class="icon-title" />
      {config.ball} Ball
    </h1>
    <div class="setup-sub">{$t('setup.configuration')}</div>

    <div class="popup-box setup-box">
      <div class="number-row">
        <NumberSelector
          bind:value={() => playerCount, setPlayerCount}
          min={2}
          max={6}
          step={1}
          label={$t('setup.playerCount')}
        />
        {#if teamMode && playerCount > 2}
          <button
            class="btn-shuffle btn-shuffle-inline"
            onclick={randomizeTeams}
            title={$t('pool.randomize')}
          >
            <ShuffleIcon size={18} />
          </button>
        {/if}
      </div>

      <div class="players-list">
        {#each picks as pick, i (i)}
          <div class="player-row">
            <div class="picker-wrap">
              <PlayerPicker
                bind:value={picks[i]}
                index={i}
                exclude={selectedIds.filter((id) => id !== pick.profileId)}
                excludeNames={selectedNames.filter((n) => n !== pick.name.trim().toLowerCase())}
              />
            </div>
            {#if teamMode && picks[i].name}
              <button
                class="team-toggle"
                class:team-a={playerTeams[i] === 0}
                class:team-b={playerTeams[i] === 1}
                onclick={() => toggleTeam(i)}
                title={$t('pool.toggleTeam')}
              >
                {playerTeams[i] === 0 ? 'A' : 'B'}
              </button>
            {/if}
          </div>
        {/each}
      </div>

      <!-- Mode équipe (3+ joueurs seulement) -->
      {#if playerCount > 2}
        <div class="team-mode-row">
          <span class="team-mode-label">{$t('setup.teamMode')}</span>
          <div
            class="toggle-track"
            class:on={teamMode}
            onclick={() => (teamMode = !teamMode)}
            role="switch"
            aria-checked={teamMode}
            tabindex="0"
            onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (teamMode = !teamMode)}
          >
            <div class="toggle-thumb"></div>
          </div>
        </div>
      {/if}

      <MatchSetup
        bind:randomizeOrder={randomOrder}
        bind:matchMode
        bind:totalGames={matchTotalGames}
        bind:breakOrder
      />

      <button class="btn-main btn-gold" onclick={handleLaunch}>
        {matchMode ? $t('setup.launchMatch') : $t('setup.launchGame')}
      </button>
      <button class="btn-main btn-gray" onclick={() => goto(base || '/')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ===== PHASE GAME ===== -->
{#if session.phase === 'game' && game}
  <div class="game">
    <GameLayout
      title="{config.ball} BALL"
      icon={ballIcon}
      canUndo={false}
      on:home={() => session.confirmLeave()}
      on:rules={() => (rulesOpen = true)}
    >
      {#if teamMode}
        <!-- ── Mode équipe : cartes ── -->
        <div class="teams-container">
          {#each game.teams as team, i (i)}
            <div
              class="team-card"
              class:team-card-a={i === 0}
              class:team-card-b={i === 1}
              class:team-card-breaker={game.breakerTeamIndex === i}
            >
              {#if game.breakerTeamIndex === i}
                <div class="break-badge">{$t('pool.breakBadge')}</div>
              {/if}
              <div class="team-label" class:team-label-a={i === 0} class:team-label-b={i === 1}>
                {team.label}
              </div>
              {#if team.players.length > 1}
                <div class="team-players">{team.players.map((p) => p.name).join(', ')}</div>
              {/if}
            </div>
          {/each}
        </div>

        <div class="reminders">
          {#if game.teams.some((tm) => tm.players.length > 1)}
            <div class="reminder-item">
              {@html $t('pool.reminderTeam')}
              <ul class="reminder-list">
                <li>{$t('pool.reminderTeamRule1')}</li>
                <li>{$t('pool.reminderTeamRule2')}</li>
              </ul>
            </div>
          {/if}
          {@render reminders()}
        </div>
      {:else}
        <!-- ── Mode individuel ── -->
        {#if game.players.length === 2}
          <!-- 2 joueurs : cartes côte à côte (style Pool) -->
          <div class="teams-container">
            {#each game.players as player, i (i)}
              <div
                class="team-card"
                class:team-card-a={i === 0}
                class:team-card-b={i === 1}
                class:team-card-breaker={game.breakerIndex === i}
              >
                {#if game.breakerIndex === i}
                  <div class="break-badge">{$t(k('breakBadge'))}</div>
                {/if}
                <div class="team-label" class:team-label-a={i === 0} class:team-label-b={i === 1}>
                  {player.name}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <!-- 3+ joueurs : ordre de jeu (liste) -->
          <div class="play-order">
            {#each playOrder as player, i (player.playerIndex)}
              <div class="order-row" class:is-breaker={i === 0}>
                <span class="player-emoji">
                  {PLAYER_EMOJIS[player.playerIndex % PLAYER_EMOJIS.length]}
                </span>
                <span class="order-name">{player.name}</span>
                {#if i === 0}
                  <span class="break-badge-inline">{$t(k('breakBadge'))}</span>
                {/if}
              </div>
            {/each}
          </div>
        {/if}

        <div class="reminders">
          {@render reminders()}
        </div>
      {/if}

      <!-- Boutons victoire dans le footer -->
      <svelte:fragment slot="footer">
        {#if teamMode}
          <!-- 2 boutons colorés équipe -->
          <div class="victory-buttons">
            <button class="btn-victory btn-victory-a" onclick={() => onDeclareWinner(0)}>
              🏆 {game.teams[0].label}
            </button>
            <button class="btn-victory btn-victory-b" onclick={() => onDeclareWinner(1)}>
              🏆 {game.teams[1].label}
            </button>
          </div>
        {:else if game.players.length === 2}
          <!-- 2 joueurs : boutons colorés (style Pool) -->
          <div class="victory-buttons">
            <button class="btn-victory btn-victory-a" onclick={() => onDeclareWinner(0)}>
              🏆 {game.players[0].name}
            </button>
            <button class="btn-victory btn-victory-b" onclick={() => onDeclareWinner(1)}>
              🏆 {game.players[1].name}
            </button>
          </div>
        {:else}
          <!-- 3+ joueurs individuels : bouton overlay -->
          <button
            class="btn-victory btn-victory-gold btn-declare"
            onclick={() => (winnerPickOpen = true)}
          >
            {$t(k('declareWinner'))}
          </button>
        {/if}
      </svelte:fragment>
    </GameLayout>
  </div>
{/if}

<!-- ===== OVERLAY SÉLECTION VAINQUEUR (mode individuel 3+) ===== -->
<Overlay open={winnerPickOpen && !teamMode} on:close={() => (winnerPickOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:14px;">{$t(k('chooseWinner'))}</h2>
    <div class="pick-list">
      {#each game.players as player, i (i)}
        <button class="pick-btn" onclick={() => onDeclareWinner(i)}>
          <span class="pick-emoji">{PLAYER_EMOJIS[i % PLAYER_EMOJIS.length]}</span>
          <span class="pick-name">{player.name}</span>
        </button>
      {/each}
    </div>
  {/if}
</Overlay>

<!-- ===== VICTOIRE, RÉCAP DE MATCH, RÉCAP FINAL ===== -->
<SessionOverlays {session} name={winName} sub={winSub} canUndo={canUndoWin} {winOpen} />

<!-- ===== OVERLAY RÈGLES ===== -->
<RulesViewer gameId={config.id} open={rulesOpen} on:close={() => (rulesOpen = false)} />

<style>
  .setup,
  .game {
    width: var(--content-w, 92%);
    max-width: var(--content-max, 480px);
    padding-top: 10px;
  }

  /* ── Setup ── */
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

  .players-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 16px 0;
    text-align: left;
  }

  .player-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .picker-wrap {
    flex: 1;
    min-width: 0;
  }

  /* Toggle équipe par joueur */
  .team-toggle {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 12px;
    border: 2px solid transparent;
    font-size: 15px;
    font-weight: bold;
    font-family: inherit;
    cursor: pointer;
    transition:
      background 0.15s,
      border-color 0.15s;
    -webkit-tap-highlight-color: transparent;
  }

  .team-toggle.team-a {
    background: rgba(33, 150, 243, 0.2);
    border-color: rgba(33, 150, 243, 0.55);
    color: #64b5f6;
  }

  .team-toggle.team-b {
    background: rgba(229, 57, 53, 0.2);
    border-color: rgba(229, 57, 53, 0.55);
    color: #ef9a9a;
  }

  /* Toggle mode équipe */
  .team-mode-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0 10px;
  }

  .team-mode-label {
    font-size: 14px;
    font-weight: bold;
    color: rgba(var(--color-text-rgb), 0.85);
  }

  .toggle-track {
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

  .toggle-track.on {
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    border-color: var(--color-gold);
  }

  .toggle-thumb {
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

  .toggle-track.on .toggle-thumb {
    transform: translateX(20px);
  }

  /* Aperçu équipes */
  /* ── Bouton shuffle ── */
  .number-row {
    position: relative;
    display: flex;
    justify-content: center;
  }

  .btn-shuffle-inline {
    position: absolute;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
  }

  .btn-shuffle {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 12px;
    border: 2px solid rgba(var(--color-text-rgb), 0.2);
    background: rgba(var(--color-text-rgb), 0.08);
    color: rgba(var(--color-text-rgb), 0.6);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition:
      background 0.15s,
      border-color 0.15s;
    -webkit-tap-highlight-color: transparent;
  }

  .btn-shuffle:active {
    background: rgba(var(--color-text-rgb), 0.15);
    border-color: rgba(var(--color-text-rgb), 0.35);
    color: white;
  }

  /* ── Écran de jeu : mode équipe ── */
  .teams-container {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    margin-top: 8px;
  }

  .team-card {
    flex: 1;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 18px;
    padding: 22px 10px 14px;
    text-align: center;
    position: relative;
    transition:
      border-color 0.3s,
      box-shadow 0.3s;
    min-height: 90px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
  }

  .team-card-breaker.team-card-a {
    border-color: rgba(33, 150, 243, 0.65);
    box-shadow: 0 0 18px rgba(33, 150, 243, 0.18);
  }

  .team-card-breaker.team-card-b {
    border-color: rgba(229, 57, 53, 0.65);
    box-shadow: 0 0 18px rgba(229, 57, 53, 0.18);
  }

  .break-badge {
    position: absolute;
    top: -11px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 11px;
    font-weight: bold;
    background: var(--color-pool);
    padding: 2px 8px;
    border-radius: 10px;
    white-space: nowrap;
  }

  .team-card-breaker.team-card-a .break-badge {
    color: #64b5f6;
    border: 1px solid rgba(33, 150, 243, 0.4);
  }
  .team-card-breaker.team-card-b .break-badge {
    color: #ef9a9a;
    border: 1px solid rgba(229, 57, 53, 0.4);
  }

  .team-label {
    font-size: 20px;
    font-weight: bold;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .team-label-a {
    color: #64b5f6;
  }
  .team-label-b {
    color: #ef9a9a;
  }

  .team-players {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.4);
    word-break: break-word;
    line-height: 1.4;
  }

  /* ── Écran de jeu : mode individuel ── */
  .play-order {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
    margin-bottom: 16px;
  }

  .order-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgba(0, 0, 0, 0.25);
    border: 2px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 14px;
    padding: 12px 14px;
    color: rgba(var(--color-text-rgb), 0.65);
    font-size: 15px;
    transition:
      border-color 0.3s,
      box-shadow 0.3s;
  }

  .order-row.is-breaker {
    border-color: rgba(var(--color-gold-rgb), 0.6);
    color: var(--color-gold);
    font-weight: bold;
    box-shadow: 0 0 14px rgba(var(--color-gold-rgb), 0.15);
  }

  .player-emoji {
    font-size: 16px;
    width: 22px;
    text-align: center;
    flex-shrink: 0;
  }

  .order-name {
    flex: 1;
  }

  .break-badge-inline {
    font-size: 11px;
    font-weight: bold;
    background: rgba(var(--color-gold-rgb), 0.15);
    border: 1px solid rgba(var(--color-gold-rgb), 0.4);
    color: var(--color-gold);
    border-radius: 6px;
    padding: 2px 8px;
    white-space: nowrap;
  }

  /* ── Rappels ── */
  .reminders {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.1);
    border-radius: 14px;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 10px;
  }

  .reminder-item {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.65);
    text-align: left;
    line-height: 1.5;
  }

  .reminder-item :global(strong) {
    color: rgba(var(--color-text-rgb), 0.9);
  }

  .reminder-list {
    margin: 4px 0 0 4px;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .reminder-list li {
    font-size: 13px;
    color: rgba(var(--color-text-rgb), 0.55);
  }

  /* Le rappel "annonce" est mis en avant */
  .reminder-call {
    color: rgba(var(--color-text-rgb), 0.8);
    background: rgba(var(--color-gold-rgb), 0.07);
    border: 1px solid rgba(var(--color-gold-rgb), 0.2);
    border-radius: 8px;
    padding: 6px 10px;
    margin: -2px -4px;
  }

  .reminder-call :global(strong) {
    color: var(--color-gold);
  }

  /* ── Boutons victoire ── */
  .victory-buttons {
    display: flex;
    gap: 10px;
  }

  .btn-victory {
    flex: 1;
    padding: 15px 8px;
    border: none;
    border-radius: 50px;
    font-family: inherit;
    font-size: 14px;
    font-weight: bold;
    cursor: pointer;
    transition:
      transform 0.1s,
      box-shadow 0.1s;
    -webkit-tap-highlight-color: transparent;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .btn-victory:active {
    transform: translateY(2px);
    box-shadow: none;
  }

  .btn-victory-gold {
    background: linear-gradient(145deg, var(--color-gold-light), var(--color-gold));
    color: var(--color-pool);
    box-shadow: 0 4px 0 var(--color-gold-dark);
  }

  .btn-victory-a {
    background: linear-gradient(145deg, #2196f3, #1565c0);
    color: white;
    box-shadow: 0 4px 0 #0d47a1;
  }

  .btn-victory-b {
    background: linear-gradient(145deg, #e53935, #b71c1c);
    color: white;
    box-shadow: 0 4px 0 #7f0000;
  }

  .btn-declare {
    width: 100%;
    font-size: 15px;
  }

  /* ── Picker vainqueur (liste simple) ── */
  .pick-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
  }

  .pick-btn {
    width: 100%;
    background: rgba(var(--color-text-rgb), 0.08);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    color: white;
    padding: 12px 14px;
    border-radius: 12px;
    font-family: inherit;
    font-size: 15px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 10px;
    transition:
      background 0.15s,
      border-color 0.15s;
    -webkit-tap-highlight-color: transparent;
  }

  .pick-btn:hover {
    background: rgba(var(--color-text-rgb), 0.15);
    border-color: rgba(var(--color-gold-rgb), 0.5);
  }

  .pick-emoji {
    font-size: 18px;
    flex-shrink: 0;
  }

  .pick-name {
    flex: 1;
    text-align: left;
  }
</style>
