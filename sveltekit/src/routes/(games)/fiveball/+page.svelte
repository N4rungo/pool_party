<!--
  Page complète du 5-Ball.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
   - 'setup1'   → nb joueurs + score commun
   - 'setup2'   → saisie des noms (page unique)
   - 'setup3'   → recap avec score modifiable par joueur
   - 'game'     → plateau de billes en T + scoreboard
   - 'win'      → overlay victoire

  Stress test des composants partagés de la phase 3.4 :
   - NumberSelector  : nb joueurs + score commun + score individuel
   - PlayerSetupList: saisie des noms
   - RecapList       : recap avec un NumberSelector (snippet extra)
   - SessionOverlays : fin de partie et match
   - BallButton      : billes du plateau
   - Toast           : feedbacks
   - GameHeader      : header du jeu
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import BallButton from '#lib/components/BallButton.svelte';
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
  } from '#lib/games/fiveball.js';

  // ── Session (phase, fin de partie, match) ──────────────
  const session = createGameSession({
    gameId: 'fiveball',
    initialPhase: 'setup1',
    startNext: requestNextGame,
    onUndo: () => {
      game = undo(game);
      winnerName = null;
    },
    // le joueur arrivé sort du jeu ; le suivant joue avec l'autre bille
    onContinue: () => {
      game = finishPlayer(game, game.currentIndex, {
        selected: [],
        isFirstTurn: false,
        turnNumber: game.turnNumber + 1
      });
      winnerName = null;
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
        picksMap,
        cueOf
      }),
      restore: (d) => {
        orderPrompt.restore(d);
        ({ game, picks, setupPlayers, randomizeOrder, breakOrder, picksMap } = d);
        cueOf = d.cueOf ?? null;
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

  // ── Setup ─────────────────────────────────────────────
  let matchMode = $state(false);
  let matchTotalGames = $state(3);
  let picks = $state([]);
  let picksMap = {};

  let count = $state(FIVE_BALL_DEFAULT_PLAYERS);
  let defaultTarget = $state(FIVE_BALL_DEFAULT_TARGET);
  let randomizeOrder = $state(true);
  let breakOrder = $state('alternate');
  let setupPlayers = $state([]);

  // Match resté en cours (page rechargée) : on relance une partie
  onMount(() => {
    if (session.resume()) return;
    const pending = session.pendingMatch();
    if (!pending) return;
    count = pending.players.length;
    setupPlayers = pending.players.map((name) => ({ name, target: FIVE_BALL_DEFAULT_TARGET }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = pending.players.map((name) => ({ name, profileId: null }));
    startGame();
  });

  function gotoSetup2() {
    // On garde ce qui a été saisi si on revient en arrière
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count, { target: defaultTarget }));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    // Nom par défaut pour les noms vides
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

  // ── Partie ────────────────────────────────────────────
  let game = $state.raw(null);
  let winnerName = $state(null);
  let rulesOpen = $state(false);

  // Match à 2 : chaque joueur garde la bille (blanche ou jaune) de la
  // 1re partie, même quand l'autre casse.
  /** @type {Record<string, 'white'|'yellow'> | null} */
  let cueOf = null;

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
    let firstCue = 'white';
    if (order.length === 2 && session.match.isActive) {
      if (session.match.results.length === 0 || !cueOf?.[order[0].name]) {
        cueOf = { [order[0].name]: 'white', [order[1].name]: 'yellow' };
      }
      firstCue = cueOf[order[0].name];
    }
    game = createInitialState(order, firstCue);
    winnerName = null;
    session.phase = 'game';
    showToast(get(t)('fiveball.toast.start', { values: { name: game.players[0].name } }));
  }

  // ── Sélection / validation ────────────────────────────
  function onToggleBall(id) {
    game = toggleBall(game, id);
  }

  let winnerPlace = $state(1);
  /** @type {{ name: string, place?: number, score: string }[]} */
  let winnerRows = $state.raw([]);

  function onValidateTurn() {
    const { newState, outcome } = validateTurn(game);
    game = newState;

    if (outcome.kind === 'win') {
      const a = arrival(game);
      winnerName = outcome.winner.name;
      winnerPlace = a.place;
      // le moins de points restants devant
      winnerRows = ranking(a.preview.players, (x, y) => x.score - y.score).map((p) => ({
        name: p.name,
        place: p.place,
        score: `${p.score} / ${p.target}`
      }));
      const scores = Object.fromEntries(game.players.map((p) => [p.name, p.score]));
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
        // Le score le plus bas gagne (le vainqueur est arrivé à 0) : négatif pour le classement
        match: {
          winners: [outcome.winner.name],
          allScores: game.players.map((p) => ({ name: p.name, score: -p.score }))
        }
      });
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

  function onUndo() {
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  // ── Taille des billes selon la largeur du viewport ───
  let innerWidth = $state(480);
  onMount(() => {
    innerWidth = window.innerWidth;
  });
  const boardBallSize = $derived(innerWidth >= 700 ? 82 : 62);
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 2);

  // ── Aperçu du tour en cours ───────────────────────────
  const hintBalls = $derived(game ? findHintBalls(game) : null);
  const cue = $derived(game ? activeCueBall(game) : null);
  const cueLabel = $derived(cue ? $t('fiveball.balls.' + cue) : '');
  const total = $derived(game ? selectedTotal(game) : 0);
  const activePlayer = $derived(game ? game.players[game.currentIndex] : null);
  const remaining = $derived(activePlayer ? activePlayer.score - total : 0);
  const previewKind = $derived(computePreviewKind(game, total, remaining));

  /** Libellé et couleur du bouton de validation. */
  const validateKind = $derived(
    previewKind === 'muted-zero' || previewKind === 'muted-one' || previewKind === 'muted'
      ? 'pass'
      : previewKind
  );

  function computePreviewKind(s, sum, rem) {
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
{#if session.phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src={asset('assets/5-ball.png')} alt="" class="icon-title" />
      {$t('games.names.fiveball')}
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
      <PlayerCountHint gameId="fiveball" {count} />

      <div class="sep"></div>

      <NumberSelector
        bind:value={defaultTarget}
        min={FIVE_BALL_MIN_TARGET}
        step={FIVE_BALL_TARGET_STEP}
        label={$t('setup.targetScore')}
      />
      <div class="setup-tip">{$t('fiveball.goalTip')}</div>

      <button class="btn-main btn-gold" onclick={gotoSetup2}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" onclick={() => goto(resolve('/(shell)'))}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 2 : noms ============== -->
{#if session.phase === 'setup2'}
  <div class="setup">
    <h1>
      <img src={asset('assets/5-ball.png')} alt="" class="icon-title" />
      {$t('games.names.fiveball')}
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

<!-- ============== SETUP 3 : recap avec score individuel ============== -->
{#if session.phase === 'setup3'}
  <div class="setup">
    <h1>
      <img src={asset('assets/5-ball.png')} alt="" class="icon-title" />
      {$t('games.names.fiveball')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="setup-tip" style="margin-bottom:8px;">
        {$t('fiveball.targetPerPlayer')}
      </div>

      <RecapList players={setupPlayers}>
        {#snippet extra(player, i)}
          <NumberSelector
            value={player.target}
            min={FIVE_BALL_MIN_TARGET}
            step={FIVE_BALL_TARGET_STEP}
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
{#if session.phase === 'game' && game && activePlayer}
  <div class="game">
    <GameLayout
      tipsId="fiveball"
      title={$t('games.names.fiveball')}
      icon={asset('assets/5-ball.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Scoreboard -->
      {#if game.players.length === 2}
        <div class="fb-scores-2p">
          {#each game.players as player, i (i)}
            <div class="fb-card-2p" class:fb-card-active={i === game.currentIndex}>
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
          {#each game.players as player, i (i)}
            <div
              class="fb-player-row"
              class:active={i === game.currentIndex}
              class:finished={!!player.place}
              aria-current={i === game.currentIndex ? 'true' : undefined}
            >
              <span class="fb-player-emoji">
                {player.place ? medal(player.place) : ['🟡', '🔵', '🔴', '⚪', '🟠', '🟣'][i % 6]}
              </span>
              <span class="fb-player-name">{player.name}</span>
              <span class="fb-player-score">
                {player.score}<span class="fb-player-target"> / {player.target}</span>
              </span>
            </div>
          {/each}
        </div>
      {/if}

      {#snippet footer()}
        <!-- Bandeau d'info — toujours visible avec le plateau -->
        <div class="fb-banner">
          <div class="fb-banner-line">
            {$t('fiveball.currentTurn', { values: { name: activePlayer.name } })}
            <span class="fb-banner-cue">
              — {$t('fiveball.cueBall', { values: { ball: cueLabel } })}
            </span>
          </div>
          {#if game.isFirstTurn}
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
                src={dynamicAsset(`assets/${ball.asset}`)}
                alt={`${$t('fiveball.balls.' + ballId)} (${ball.value})`}
                size={boardBallSize}
                disabled={isCue}
                selected={game.selected.includes(ballId)}
                hint={!!hintBalls?.has(ballId)}
                onclick={() => onToggleBall(ballId)}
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

        <!-- Le bouton annonce ce que la validation va faire -->
        <button
          class="btn-main fb-validate"
          class:btn-gold={validateKind === 'ok' || validateKind === 'win'}
          class:btn-gray={validateKind === 'pass'}
          class:fb-validate-fault={validateKind === 'bust' || validateKind === 'engagement'}
          onclick={onValidateTurn}
        >
          {$t(`fiveball.validate.${validateKind}`, { values: { total } })}
        </button>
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
    : $t('fiveball.winSub')}
  canUndo={game?.history?.length > 0}
>
  <PlaceRanking rows={winnerRows} highlight={winnerName} />
</SessionOverlays>

<!-- ============== RULES ============== -->
<RulesViewer gameId="fiveball" open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  /* ===== Layout général ===== */

  /* ===== Setup ===== */

  .setup-tip {
    color: rgba(var(--color-text-rgb), 0.5);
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

  /* arrivé (partie continuée) : ne joue plus */
  .fb-player-row.finished {
    opacity: 0.45;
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

  .fb-validate-fault {
    background: rgba(255, 90, 90, 0.16);
    color: #ff9a9a;
    border: 1px solid rgba(255, 122, 122, 0.45);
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
