<!--
  Page complète du jeu Chicago.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
  - 'setup' → écran de saisie des 2 noms, et la règle des fautes
              (bille empochée sur faute : remise en jeu ou perdue)
  - 'game'  → plateau avec triangle de billes + score
  - 'win'   → overlay de victoire (ou égalité), avec bouton Annuler
              pour revenir en jeu si le coup décisif était une erreur.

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
  import PlayerPicker from '#lib/components/PlayerPicker.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { showToast } from '#lib/stores/toast.js';
  import {
    CHICAGO_TARGET_SCORE,
    CHICAGO_TRIANGLE,
    createInitialState,
    nextStarter,
    pocketBall,
    foulLost,
    isOut,
    endTurn,
    undo,
    currentBreakOf,
    bestBreakOf
  } from '#lib/games/chicago.js';

  // ── Session (phase, fin de partie, match) ─────────────
  const session = createGameSession({
    gameId: 'chicago',
    startNext: startGame,
    onUndo: () => {
      game = undo(game);
      winOutcome = null;
    },
    persist: {
      snapshot: () => ({ game, pick1, pick2, breakOrder, foulRule, picksMap, previousStarter }),
      restore: (d) => {
        ({ game, pick1, pick2, breakOrder, picksMap, previousStarter } = d);
        foulRule = d.foulRule ?? 'respot';
        winOutcome = null;
      },
      players: () => game.players.map((p) => p.name)
    }
  });

  $effect(() => {
    void session.phase;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // ── État du setup ─────────────────────────────────────
  let pick1 = $state({ name: '', profileId: null });
  let pick2 = $state({ name: '', profileId: null });
  /** Bille empochée sur faute : 'respot' (remise en jeu) ou 'lost' (perdue). */
  let foulRule = $state('respot');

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
    if (session.resume()) return;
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
    game = createInitialState(n1, n2, starter, foulRule);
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
    if (!endIfOver(outcome) && outcome.kind === 'continue') {
      showToast(get(t)('chicago.toast.points', { values: { n, name: playerName } }));
    }
  }

  /** Partie finie (victoire ou égalité) : on la termine. Renvoie true si c'est le cas. */
  function endIfOver(outcome) {
    if (outcome.kind === 'win' || outcome.kind === 'draw') {
      winOutcome = outcome;
      const winners =
        outcome.kind === 'draw' ? game.players.map((p) => p.name) : [outcome.winner.name];
      session.finish({
        history: {
          players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners,
          scores: Object.fromEntries(game.players.map((p) => [p.name, p.score])),
          extras: Object.fromEntries(
            game.players.map((p) => [p.name, { breakMax: bestBreakOf(p) }])
          )
        },
        match: {
          winners,
          allScores: game.players.map((p) => ({ name: p.name, score: p.score }))
        }
      });
      return true;
    }
    return false;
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

  const progressPct = (p) => Math.min(100, Math.round((p.score / CHICAGO_TARGET_SCORE) * 100));

  // Contenu de l'écran de victoire (ou d'égalité)
  const isDraw = $derived(winOutcome?.kind === 'draw');
  const winName = $derived(isDraw ? $t('chicago.drawName') : (winOutcome?.winner?.name ?? ''));
  const winSub = $derived(
    isDraw
      ? $t('chicago.drawSub', { values: { score: winOutcome.score } })
      : $t('chicago.winSub', {
          values: {
            score: winOutcome?.winner?.score ?? 0,
            breakMax: bestBreakOf(winOutcome?.winner ?? {})
          }
        })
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

      <MatchSetup bind:matchMode bind:totalGames={matchTotalGames} bind:breakOrder />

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
  trophy={isDraw ? '🤝' : '🏆'}
  name={winName}
  sub={winSub}
  canUndo={game?.history?.length > 0}
/>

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

  /* ===== Barre du bas ===== */

  .btn-next {
    width: 100%;
    padding: 15px;
    font-size: 16px;
  }
</style>
