<!--
  Page complète du jeu Chicago.

  Phases (portées par la session, voir $lib/session/gameSession.svelte.js) :
  - 'setup' → écran de saisie des 2 noms
  - 'game'  → plateau avec triangle de billes + score
  - 'win'   → overlay de victoire (ou égalité), avec bouton Annuler
              pour revenir en jeu si le coup décisif était une erreur.

  Toute la logique métier vit dans $lib/games/chicago.js (testable, pure).
  Ce composant n'est que de l'orchestration UI + état réactif local.
-->
<script>
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import GameLayout from '$lib/components/GameLayout.svelte';
  import RulesViewer from '$lib/components/RulesViewer.svelte';
  import BallButton from '$lib/components/BallButton.svelte';
  import MatchSetup from '$lib/components/MatchSetup.svelte';
  import PlayerPicker from '$lib/components/PlayerPicker.svelte';
  import SessionOverlays from '$lib/session/SessionOverlays.svelte';
  import { createGameSession } from '$lib/session/gameSession.svelte.js';
  import { showToast } from '$lib/stores/toast.js';
  import {
    CHICAGO_TARGET_SCORE,
    CHICAGO_TRIANGLE,
    createInitialState,
    nextStarter,
    pocketBall,
    endTurn,
    undo
  } from '$lib/games/chicago.js';

  // ── Session (phase, fin de partie, match) ─────────────
  const session = createGameSession({
    gameId: 'chicago',
    startNext: startGame,
    onUndo: () => {
      game = undo(game);
      winOutcome = null;
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── État du setup ─────────────────────────────────────
  let pick1 = $state({ name: '', profileId: null });
  let pick2 = $state({ name: '', profileId: null });

  // ── Mode match ────────────────────────────────────────
  let matchMode = $state(false);
  let matchTotalGames = $state(3);
  /** @type {'alternate'|'winner'} */
  let breakOrder = $state('alternate');
  let picksMap = {};
  /** Qui a cassé la partie précédente du match (0/1), null si inconnu. */
  let previousStarter = null;

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    const pending = session.pendingMatch();
    if (!pending) return;
    const p = pending.players;
    pick1 = { name: p[0] ?? '', profileId: null };
    pick2 = { name: p[1] ?? '', profileId: null };
    matchMode = true;
    matchTotalGames = pending.totalGames;
    startGame();
  });

  // ── État de la partie (créé par startGame) ────────────
  let game = $state.raw(null);
  let winOutcome = $state.raw(null); // { kind: 'win', winner } | { kind: 'draw', score }
  let rulesOpen = $state(false);

  /** Noms des deux joueurs, « Joueur N » si non saisi. */
  function playerNames() {
    const _t = get(t);
    return [
      pick1.name.trim() || _t('setup.defaultPlayer', { values: { n: 1 } }),
      pick2.name.trim() || _t('setup.defaultPlayer', { values: { n: 2 } })
    ];
  }

  // ── Démarrage ─────────────────────────────────────────
  // Hors match, et à la 1re partie d'un match : tirage au sort.
  // Ensuite : alternance ou gagnant qui casse (option du mode match).
  function startGame() {
    const [n1, n2] = playerNames();
    picksMap = { [n1]: pick1.profileId, [n2]: pick2.profileId };
    const { match } = session;
    const inMatch = match.isActive && match.results.length > 0;
    const starter = inMatch
      ? nextStarter({
          breakOrder,
          previousStarter,
          lastWinners: match.results[match.results.length - 1].winners,
          names: [n1, n2]
        })
      : null;
    game = createInitialState(n1, n2, starter);
    previousStarter = game.currentIndex;
    winOutcome = null;
    session.phase = 'game';
    showToast(
      get(t)('chicago.toast.starts', { values: { name: game.players[game.currentIndex].name } })
    );
  }

  function handleLaunch() {
    session.beginMatch(matchMode, playerNames(), matchTotalGames);
    startGame();
  }

  // ── Empocher une bille ────────────────────────────────
  function onPocketBall(n) {
    const playerName = game.players[game.currentIndex].name;
    const { newState, outcome } = pocketBall(game, n);
    game = newState;

    if (outcome.kind === 'win' || outcome.kind === 'draw') {
      winOutcome = outcome;
      const winners =
        outcome.kind === 'draw' ? game.players.map((p) => p.name) : [outcome.winner.name];
      session.finish({
        history: {
          players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners,
          scores: Object.fromEntries(game.players.map((p) => [p.name, p.score]))
        },
        match: {
          winners,
          allScores: game.players.map((p) => ({ name: p.name, score: p.score }))
        }
      });
    } else if (outcome.kind === 'continue') {
      showToast(get(t)('chicago.toast.points', { values: { n, name: playerName } }));
    }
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

  const progressPct = (p) => Math.min(100, Math.round((p.score / CHICAGO_TARGET_SCORE) * 100));

  // Contenu de l'écran de victoire (ou d'égalité)
  const isDraw = $derived(winOutcome?.kind === 'draw');
  const winName = $derived(isDraw ? $t('chicago.drawName') : (winOutcome?.winner?.name ?? ''));
  const winSub = $derived(
    isDraw ? $t('chicago.drawSub', { values: { score: winOutcome.score } }) : $t('chicago.winSub')
  );
</script>

<!-- ===== PHASE SETUP ===== -->
{#if session.phase === 'setup'}
  <div class="setup">
    <h1>
      <img src="{base}/assets/3_billes_americain.png" alt="" class="icon-title" />
      Chicago
    </h1>
    <div class="setup-sub">{$t('setup.configuration')}</div>

    <div class="popup-box setup-box">
      <PlayerPicker
        bind:value={pick1}
        index={0}
        exclude={pick2.profileId ? [pick2.profileId] : []}
        excludeNames={pick2.name.trim() ? [pick2.name.trim().toLowerCase()] : []}
      />
      <PlayerPicker
        bind:value={pick2}
        index={1}
        exclude={pick1.profileId ? [pick1.profileId] : []}
        excludeNames={pick1.name.trim() ? [pick1.name.trim().toLowerCase()] : []}
      />

      <MatchSetup bind:matchMode bind:totalGames={matchTotalGames} bind:breakOrder />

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
      title="CHICAGO"
      icon="{base}/assets/3_billes_americain.png"
      canUndo={game.history.length > 0}
      on:home={() => session.confirmLeave()}
      on:undo={onUndo}
      on:rules={() => (rulesOpen = true)}
    >
      <!-- Cartes de score -->
      <div class="chicago-scores">
        {#each game.players as player, i (i)}
          <div class="chicago-score-card" class:active-card={game.currentIndex === i}>
            <div class="chicago-player-name" class:chicago-active={game.currentIndex === i}>
              {player.name}
            </div>
            <div class="chicago-score" class:chicago-active={game.currentIndex === i}>
              {player.score}
            </div>
            <div class="chicago-progress-bar">
              <div class="chicago-progress-fill" style="width: {progressPct(player)}%"></div>
            </div>
            <div class="chicago-target">/ {CHICAGO_TARGET_SCORE}</div>
          </div>
        {/each}
      </div>

      <!-- Triangle de billes : utilise le composant BallButton partagé -->
      <div class="chicago-triangle-wrap">
        <div class="chicago-triangle">
          {#each CHICAGO_TRIANGLE as row, r (r)}
            <div class="chicago-row">
              {#each row as n (n)}
                <BallButton
                  src={`${base}/assets/bille_${n}.png`}
                  alt={$t('common.ballN', { values: { n } })}
                  pocketed={game.pocketedBalls.has(n)}
                  on:click={() => onPocketBall(n)}
                />
              {/each}
            </div>
          {/each}
        </div>
      </div>

      <svelte:fragment slot="footer">
        <div class="game-bottombar">
          <button class="btn-next" onclick={onEndTurn}>{$t('setup.next')}</button>
        </div>
      </svelte:fragment>
    </GameLayout>
  </div>
{/if}

<!-- ===== VICTOIRE / ÉGALITÉ, RÉCAP DE MATCH, RÉCAP FINAL ===== -->
<SessionOverlays
  {session}
  trophy={isDraw ? '🤝' : '🏆'}
  name={winName}
  sub={winSub}
  canUndo={game?.history?.length > 0}
/>

<!-- ===== OVERLAY RÈGLES ===== -->
<RulesViewer gameId="chicago" open={rulesOpen} on:close={() => (rulesOpen = false)} />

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

  /* ===== Barre du bas ===== */
  .game-bottombar {
    display: flex;
    gap: 10px;
  }

  .btn-next {
    flex: 1;
    width: 100%;
    padding: 15px;
    background: linear-gradient(145deg, #2196f3, #1565c0);
    color: white;
    border: none;
    border-radius: 50px;
    font-family: inherit;
    font-size: 16px;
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
</style>
