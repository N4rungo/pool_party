<!--
  Page complète du Cutthroat.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
   - 'setup1'        → nb joueurs
   - 'setup2'        → noms (page unique, ordre du débutant à l'expert)
   - 'setup3'        → recap avec distribution des billes
   - 'game'          → liste joueurs avec billes cliquables + bouton Faute
   - 'win'           → victoire (SessionOverlays, comme les récaps de match)

  Overlays modaux superposés à 'game' :
   - faultSelectOpen : choisir le fautif
   - faultResultOpen : récap des billes remises en jeu
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { dynamicAsset } from '#lib/paths.js';
  import { onMount } from 'svelte';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import Overlay from '#lib/components/Overlay.svelte';
  import BallButton from '#lib/components/BallButton.svelte';
  import NumberSelector from '#lib/components/NumberSelector.svelte';
  import PlayerSetupList from '#lib/components/PlayerSetupList.svelte';
  import MatchSetup from '#lib/components/MatchSetup.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { nameSetup, profilesByName, resizeSetup } from '#lib/session/setup.js';
  import { showToast } from '#lib/stores/toast.js';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import {
    CT_MIN_PLAYERS,
    CT_MAX_PLAYERS,
    CT_DEFAULT_PLAYERS,
    computeDistribution,
    cornerBalls,
    createInitialState,
    pocketBall,
    faultCandidates,
    applyFault,
    isFaultDisabled,
    undo
  } from '#lib/games/cutthroat.js';

  const EMOJIS = [
    '🟡',
    '🔵',
    '🔴',
    '⚪',
    '🟠',
    '🟣',
    '🟤',
    '🟢',
    '🟦',
    '🟥',
    '🟨',
    '🟩',
    '🟧',
    '🟪',
    '🟫'
  ];

  // ── Session (phase, fin de partie, match) ──────────────
  const session = createGameSession({
    gameId: 'cutthroat',
    initialPhase: 'setup1',
    startNext: startGame,
    onUndo: () => {
      game = undo(game);
      winnerName = null;
    },
    persist: {
      snapshot: () => ({ game, picks, setupPlayers, picksMap }),
      restore: (d) => {
        ({ game, picks, setupPlayers, picksMap } = d);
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
    const p = pending.players;
    count = p.length;
    setupPlayers = p.map((name) => ({ name }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = p.map((name) => ({ name, profileId: null }));
    startGame();
  });

  // ── Setup ─────────────────────────────────────────────
  let count = $state(CT_DEFAULT_PLAYERS);
  let setupPlayers = $state([]);

  // Distribution prévisionnelle pour le récap (étape 3)
  const previewDistribution = $derived(computeDistribution(count));
  const previewCorners = $derived(cornerBalls(previewDistribution));

  function gotoSetup2() {
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    setupPlayers = nameSetup(setupPlayers, picks, (i) =>
      get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    );
    session.phase = 'setup3';
  }

  function launch() {
    session.beginMatch(
      matchMode,
      setupPlayers.map((p) => p.name),
      matchTotalGames
    );
    startGame();
  }

  // ── État de partie ────────────────────────────────────
  let game = $state.raw(null);
  let winnerName = $state(null);

  function startGame() {
    picksMap = profilesByName(picks);
    game = createInitialState(setupPlayers);
    winnerName = null;
    session.phase = 'game';
    showToast(get(t)('toast.starts', { values: { name: game.players[0].name } }));
  }

  // ── Empocher une bille ────────────────────────────────
  function onPocketBall(n) {
    const { newState, outcome } = pocketBall(game, n);
    game = newState;
    if (outcome.kind === 'win') {
      winnerName = outcome.winner.name;
      session.finish({
        history: {
          players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners: [outcome.winner.name],
          scores: {}
        },
        // Classement du match : billes encore sur la table
        match: {
          winners: [outcome.winner.name],
          allScores: game.players.map((p, i) => ({
            name: p.name,
            score: game.distribution.groups[i].filter((b) => game.balls[b] !== 'out').length
          }))
        }
      });
    } else if (outcome.kind === 'continue') {
      // Vérifier si on vient d'éliminer quelqu'un (toast d'info)
      // (sinon le bruit de toast à chaque bille est inutile)
      showToast(get(t)('cutthroat.toast.ball', { values: { n } }));
    }
  }

  // ── Faute ─────────────────────────────────────────────
  let faultSelectOpen = $state(false);
  let faultPickOpen = $state(false);
  let faultResultOpen = $state(false);
  let faultPick = $state(null);
  let faultResult = $state(null);

  const faultDisabled = $derived(game ? isFaultDisabled(game) : false);

  function openFaultMenu() {
    if (faultDisabled) return;
    faultSelectOpen = true;
  }

  function selectFaulter(faulterIdx) {
    faultSelectOpen = false;
    const candidates = faultCandidates(game, faulterIdx);

    // Si aucun adversaire n'a le choix (0 ou 1 bille empochée chacun),
    // rien à faire choisir : on applique directement.
    if (candidates.every((c) => c.pocketed.length <= 1)) {
      finalizeFault(
        faulterIdx,
        candidates.map((c) => ({ playerIdx: c.playerIdx, ball: c.pocketed[0] }))
      );
      return;
    }

    faultPick = {
      faulterIdx,
      faulterName: game.players[faulterIdx].name,
      candidates,
      selections: Object.fromEntries(
        candidates.filter((c) => c.pocketed.length === 1).map((c) => [c.playerIdx, c.pocketed[0]])
      )
    };
    faultPickOpen = true;
  }

  function pickFaultBall(playerIdx, ball) {
    faultPick = {
      ...faultPick,
      selections: { ...faultPick.selections, [playerIdx]: ball }
    };
  }

  const faultPickComplete = $derived(
    faultPick ? faultPick.candidates.every((c) => faultPick.selections[c.playerIdx] != null) : false
  );

  function confirmFaultPick() {
    const selections = faultPick.candidates.map((c) => ({
      playerIdx: c.playerIdx,
      ball: faultPick.selections[c.playerIdx]
    }));
    const faulterIdx = faultPick.faulterIdx;
    faultPickOpen = false;
    faultPick = null;
    finalizeFault(faulterIdx, selections);
  }

  function closeFaultPick() {
    faultPickOpen = false;
    faultPick = null;
  }

  function finalizeFault(faulterIdx, selections) {
    const { newState, returns } = applyFault(game, selections);
    game = newState;
    faultResult = {
      faulterIdx,
      faulterName: game.players[faulterIdx].name,
      returns
    };
    faultResultOpen = true;
  }

  function closeFaultResult() {
    faultResultOpen = false;
    faultResult = null;
  }

  // ── Annuler ───────────────────────────────────────────
  function onUndo() {
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  // ── Overlay règles ────────────────────────────────────
  let rulesOpen = $state(false);

  // ── Layout adaptatif ──────────────────────────────────
  let innerWidth = $state(480);
  /** Largeur de la liste des joueurs (= d'une carte en une colonne). */
  let listWidth = $state(0);
  // PROTOTYPE (à retirer) : ?ctui=zoom | pad
  let ctui = $state('');
  onMount(() => {
    innerWidth = window.innerWidth;
    ctui = new URLSearchParams(location.search).get('ctui') ?? '';
  });

  const perPlayer = $derived(game?.distribution?.perPlayer ?? 0);
  // Rappel des coins du triangle, tant qu'aucune bille n'est empochée
  const gameCorners = $derived(
    game && !Object.values(game.balls).includes('out') ? cornerBalls(game.distribution) : []
  );
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 2);
  const tablet = $derived(innerWidth >= 700);

  // ── Taille des billes (téléphone) ─────────────────────
  // 2 ou 3 joueurs (5 à 7 billes) : les billes ont leur propre ligne, on les
  // fait aussi grosses que la largeur le permet. Si elles deviennent trop
  // petites sur une seule ligne, on les répartit sur deux lignes équilibrées
  // (7 → 4 + 3) plutôt que d'en laisser une seule en dessous.
  const BALL_MAX = 48;
  const BALL_MIN_ONE_ROW = 40;
  const BALL_GAP = 8;
  const CARD_PADDING = 28;
  const ballLayout = $derived.by(() => {
    if (tablet) {
      const size = perPlayer >= 5 ? 54 : perPlayer >= 3 ? 50 : perPlayer === 2 ? 44 : 64;
      return { size, cols: 0 };
    }
    if (perPlayer <= 3) return { size: perPlayer === 3 ? 40 : perPlayer === 2 ? 34 : 38, cols: 0 };
    const inner = (listWidth || Math.min(innerWidth, 480) - 32) - CARD_PADDING;
    const fit = (/** @type {number} */ cols) =>
      Math.min(BALL_MAX, Math.floor((inner - (cols - 1) * BALL_GAP) / cols));
    let cols = perPlayer;
    let size = fit(cols);
    if (size < BALL_MIN_ONE_ROW) {
      cols = Math.ceil(perPlayer / 2);
      size = fit(cols);
    }
    return { size, cols };
  });
  const ballSize = $derived(ballLayout.size);

  /** Plage de numéros d'un joueur (les billes de chacun se suivent) : « 1–5 ». */
  const rangeOf = (/** @type {number[]} */ g) =>
    g.length > 1 ? `${g[0]}–${g[g.length - 1]}` : `${g[0]}`;
  // Badge seulement quand le nom a la place : une colonne, au moins 3 billes
  const showRange = $derived(!tablet && perPlayer >= 3);

  // ── PROTOTYPE zoom : billes d'un joueur en grand ──────
  /** @type {number | null} */
  let zoomIdx = $state(null);
  function pocketFromZoom(/** @type {number} */ b) {
    zoomIdx = null;
    onPocketBall(b);
  }

  // ── PROTOTYPE pavé : les 15 billes, chacune avec son propriétaire ──
  const COLORS = [
    '#fdd835', '#1e88e5', '#e53935', '#eeeeee', '#fb8c00', '#8e24aa', '#6d4c41', '#43a047',
    '#1565c0', '#c62828', '#f9a825', '#2e7d32', '#ef6c00', '#6a1b9a', '#4e342e'
  ];
  const owners = $derived.by(() => {
    /** @type {Record<number, number>} */
    const o = {};
    game?.distribution.groups.forEach((g, i) => g.forEach((b) => (o[b] = i)));
    return o;
  });
</script>

<!-- ============== SETUP 1 : nb joueurs ============== -->
{#if session.phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src={asset('assets/bille_1_target.png')} alt="" class="icon-title" />
      Cutthroat
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={CT_MIN_PLAYERS}
        max={CT_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />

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
      <img src={asset('assets/bille_1_target.png')} alt="" class="icon-title" />
      Cutthroat
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 2, total: 3 } })} — {$t('setup.playerNames')}
    </div>

    <div class="popup-box setup-box">
      <div class="setup-tip" style="margin-bottom:10px;">
        {$t('cutthroat.skillTip')}
      </div>

      <PlayerSetupList bind:picks count={setupPlayers.length} />

      <button class="btn-main btn-gold" onclick={gotoSetup3}>{$t('setup.next')}</button>
      <button class="btn-main btn-gray" onclick={() => (session.phase = 'setup1')}>
        {$t('setup.back')}
      </button>
    </div>
  </div>
{/if}

<!-- ============== SETUP 3 : recap distribution ============== -->
{#if session.phase === 'setup3'}
  <div class="setup">
    <h1>
      <img src={asset('assets/bille_1_target.png')} alt="" class="icon-title" />
      Cutthroat
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="ct-corners-section">
        <div class="ct-triangle-title">{$t('cutthroat.triangleTitle')}</div>
        <div class="ct-section-label" style="text-align:center;">
          {$t('cutthroat.triangleCorners')}
        </div>
        <div class="ct-corners">
          {#each previewCorners as b}
            <img
              src={dynamicAsset(`assets/bille_${b}.png`)}
              alt={$t('common.ballN', { values: { n: b } })}
              class="ball-corner"
            />
          {/each}
        </div>
      </div>

      <div class="ct-section-label" style="margin-top:14px;">{$t('cutthroat.ballsPerPlayer')}</div>
      <div class="recap-list">
        {#each setupPlayers as player, i (i)}
          <div class="recap-row">
            <span class="recap-emoji">{EMOJIS[i % EMOJIS.length]}</span>
            <span class="recap-name">
              {player.name || $t('setup.defaultPlayer', { values: { n: i + 1 } })}
            </span>
            <div class="ct-balls-row-recap">
              {#each previewDistribution.groups[i] as b}
                <img
                  src={dynamicAsset(`assets/bille_${b}.png`)}
                  class="ball-player"
                  alt={String(b)}
                />
              {/each}
            </div>
          </div>
        {/each}
      </div>

      <MatchSetup bind:matchMode bind:totalGames={matchTotalGames} />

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
      tipsId="cutthroat"
      title="CUTTHROAT"
      icon={asset('assets/bille_1_target.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      {#if ctui === 'pad'}
        <!-- PROTOTYPE pavé : les 15 billes par numéro, avec leur propriétaire -->
        <div class="ct-pad">
          {#each Array.from({ length: 15 }, (_, k) => k + 1) as b (b)}
            {@const o = owners[b]}
            {#if o === undefined}
              <div class="ct-pad-cell off">
                <span class="ct-pad-off">{b}</span>
                <span class="ct-pad-name">{$t('cutthroat.padOut')}</span>
              </div>
            {:else}
              <div
                class="ct-pad-cell"
                class:gone={game.players[o].eliminated}
                style="--owner: {COLORS[o % COLORS.length]}"
              >
                <BallButton
                  src={dynamicAsset(`assets/bille_${b}.png`)}
                  alt={$t('common.ballN', { values: { n: b } })}
                  size={52}
                  pocketed={game.balls[b] === 'out'}
                  onclick={() => onPocketBall(b)}
                />
                <span class="ct-pad-name">{game.players[o].name}</span>
              </div>
            {/if}
          {/each}
        </div>
        <div class="ct-pad-players">
          {#each game.players as player, i (i)}
            {@const left = game.distribution.groups[i].filter((b) => game.balls[b] !== 'out')}
            <span
              class="ct-pad-chip"
              class:eliminated={player.eliminated}
              style="--owner: {COLORS[i % COLORS.length]}"
            >
              {player.name} · {left.length}
            </span>
          {/each}
        </div>
      {:else}
        <!-- Liste des joueurs avec leurs billes -->
        <div
          class="ct-players"
          class:compact={perPlayer <= 3}
          class:two-col={perPlayer <= 2}
          style="--tab-cols: {tabCols}"
          bind:clientWidth={listWidth}
        >
          {#each game.players as player, i (i)}
            {@const group = game.distribution.groups[i]}
            <div class="ct-player-card" class:eliminated={player.eliminated}>
              <!-- PROTOTYPE zoom : toucher le nom affiche les billes en grand -->
              <svelte:element
                this={ctui === 'zoom' ? 'button' : 'div'}
                class="ct-player-name"
                class:zoomable={ctui === 'zoom'}
                role={ctui === 'zoom' ? 'button' : undefined}
                onclick={ctui === 'zoom' ? () => (zoomIdx = i) : undefined}
              >
                <span class="ct-player-emoji">{EMOJIS[i % EMOJIS.length]}</span>
                <span class="ct-name-col">
                  <span class="ct-name-text">{player.name}</span>
                  {#if showRange && perPlayer === 3}
                    <span class="ct-range">{rangeOf(group)}</span>
                  {/if}
                </span>
                {#if player.eliminated}
                  <span class="ct-badge-eliminated">{$t('cutthroat.eliminated')}</span>
                {/if}
                {#if showRange && perPlayer > 3}
                  <span class="ct-range end">{rangeOf(group)}</span>
                {/if}
                {#if ctui === 'zoom'}<span class="ct-zoom-hint">🔍</span>{/if}
              </svelte:element>
              <div
                class="ct-balls-row"
                class:grid={ballLayout.cols > 0}
                style={ballLayout.cols
                  ? `grid-template-columns: repeat(${ballLayout.cols}, ${ballSize}px)`
                  : ''}
              >
                {#each group as b}
                  {#if game.balls[b] !== undefined}
                    <BallButton
                      src={dynamicAsset(`assets/bille_${b}.png`)}
                      alt={$t('common.ballN', { values: { n: b } })}
                      size={ballSize}
                      pocketed={game.balls[b] === 'out'}
                      onclick={() => onPocketBall(b)}
                    />
                  {/if}
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}

      {#snippet footer()}
        {#if gameCorners.length}
          <div class="ct-corners-reminder">
            <span>🔺 {$t('cutthroat.cornersReminder')}</span>
            <div class="ct-corners-balls">
              {#each gameCorners as b (b)}
                <img
                  src={dynamicAsset(`assets/bille_${b}.png`)}
                  alt={$t('common.ballN', { values: { n: b } })}
                  class="ball-reminder"
                />
              {/each}
            </div>
          </div>
        {/if}
        <div class="game-bottombar">
          <button
            class="btn-fault"
            disabled={faultDisabled}
            title={faultDisabled ? $t('cutthroat.faultDisabledHint') : ''}
            onclick={openFaultMenu}
          >
            {$t('cutthroat.faultBtn')}
          </button>
        </div>
        {#if faultDisabled}
          <div class="fault-disabled-hint">{$t('cutthroat.faultDisabledHint')}</div>
        {/if}
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ============== OVERLAYS ============== -->
<!-- Sélection du fautif -->
<!-- PROTOTYPE zoom -->
<Overlay open={zoomIdx !== null} onclose={() => (zoomIdx = null)}>
  {#if game && zoomIdx !== null}
    <h2 class="ct-zoom-title">
      {EMOJIS[zoomIdx % EMOJIS.length]}
      {game.players[zoomIdx].name}
    </h2>
    <div class="ct-zoom-balls">
      {#each game.distribution.groups[zoomIdx] as b}
        <BallButton
          src={dynamicAsset(`assets/bille_${b}.png`)}
          alt={$t('common.ballN', { values: { n: b } })}
          size={76}
          pocketed={game.balls[b] === 'out'}
          onclick={() => pocketFromZoom(b)}
        />
      {/each}
    </div>
  {/if}
</Overlay>

<Overlay open={faultSelectOpen} onclose={() => (faultSelectOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:14px;">{$t('cutthroat.faultWho')}</h2>
    <div class="ct-fault-list">
      {#each game.players as player, i (i)}
        {#if !player.eliminated}
          <button class="ct-fault-btn" onclick={() => selectFaulter(i)}>
            {EMOJIS[i % EMOJIS.length]}
            {player.name}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</Overlay>

<!-- Choix des billes à remettre en jeu -->
<Overlay open={faultPickOpen} onclose={closeFaultPick}>
  {#if faultPick}
    <h2 style="text-align:center;margin-bottom:6px;">
      {$t('cutthroat.faultOf', { values: { name: faultPick.faulterName } })}
    </h2>
    <div style="font-size:13px;color:rgba(255,255,255,0.55);text-align:center;margin-bottom:14px;">
      {$t('cutthroat.faultPickHint')}
    </div>
    <div class="recap-list">
      {#each faultPick.candidates as c (c.playerIdx)}
        <div class="recap-row ct-fault-pick-row">
          <span class="recap-name">
            <span class="recap-emoji">{EMOJIS[c.playerIdx % EMOJIS.length]}</span>
            {game.players[c.playerIdx].name}
          </span>
          <div class="ct-balls-row">
            {#each c.pocketed as b (b)}
              <BallButton
                src={dynamicAsset(`assets/bille_${b}.png`)}
                alt={$t('common.ballN', { values: { n: b } })}
                size={36}
                selected={faultPick.selections[c.playerIdx] === b}
                onclick={() => pickFaultBall(c.playerIdx, b)}
              />
            {/each}
          </div>
        </div>
      {/each}
    </div>
    <button class="btn-main btn-gold" disabled={!faultPickComplete} onclick={confirmFaultPick}>
      {$t('cutthroat.faultConfirm')}
    </button>
  {/if}
</Overlay>

<!-- Résultat de la faute -->
<Overlay open={faultResultOpen} onclose={closeFaultResult}>
  {#if faultResult}
    <h2 style="text-align:center;margin-bottom:6px;">
      {$t('cutthroat.faultOf', { values: { name: faultResult.faulterName } })}
    </h2>
    <div style="font-size:13px;color:rgba(255,255,255,0.55);text-align:center;margin-bottom:14px;">
      {$t('cutthroat.faultReturns')}
    </div>
    {#if faultResult.returns.length}
      <div class="recap-list">
        {#each faultResult.returns as r (r.ball)}
          <div class="recap-row">
            <span class="recap-emoji">{EMOJIS[r.playerIdx % EMOJIS.length]}</span>
            <span class="recap-name">{game.players[r.playerIdx].name}</span>
            <span style="font-size:13px;color:rgba(255,255,255,0.5);">
              {$t('cutthroat.faultPutsBack')}
            </span>
            <img
              src={dynamicAsset(`assets/bille_${r.ball}.png`)}
              class="ball-mini"
              alt={String(r.ball)}
            />
          </div>
        {/each}
      </div>
    {:else}
      <div style="text-align:center;color:rgba(255,255,255,0.5);font-size:14px;padding:14px 0;">
        {$t('cutthroat.faultNone')}
      </div>
    {/if}
    <button class="btn-main btn-gold" onclick={closeFaultResult}>OK</button>
  {/if}
</Overlay>

<!-- ============== FIN DE PARTIE / MATCH ============== -->
<SessionOverlays
  {session}
  trophy="🏆"
  name={winnerName}
  sub={$t('cutthroat.winSub')}
  canUndo={game?.history?.length > 0}
/>

<!-- ============== RULES ============== -->
<RulesViewer gameId="cutthroat" open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  /* ===== Layout général ===== */

  /* ===== Setup ===== */

  /* ===== Setup3 : récap ===== */
  .ct-triangle-title {
    font-size: 22px;
    color: var(--color-gold);
    text-shadow: 0 0 10px rgba(var(--color-gold-rgb), 0.4);
    text-align: center;
    margin-bottom: 4px;
  }

  .ct-section-label {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 8px;
    text-align: left;
  }

  .ct-corners-section {
    text-align: center;
  }

  /* Rappel des coins : un cadre, le libellé au-dessus, les billes en grand */
  .ct-corners-reminder {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
    padding: 8px 12px 10px;
    border-radius: 14px;
    background: rgba(0, 0, 0, 0.2);
    font-size: 15px;
    color: rgba(var(--color-text-rgb), 0.75);
  }
  .ct-corners-balls {
    display: flex;
    gap: 14px;
  }
  .ball-reminder {
    width: 48px;
    height: 48px;
    object-fit: contain;
  }

  /* Nom + badge de numéros */
  .ct-name-col {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-width: 0;
  }
  .ct-name-col .ct-name-text {
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ct-range {
    flex-shrink: 0;
    padding: 0 8px;
    border-radius: 10px;
    background: rgba(var(--color-gold-rgb), 0.18);
    color: var(--color-gold);
    font-weight: 800;
    font-size: 13px;
    line-height: 20px;
  }
  .ct-range.end {
    margin-left: auto;
    font-size: 15px;
  }

  /* Billes réparties sur des lignes équilibrées */
  .ct-balls-row.grid {
    display: grid;
    gap: 8px;
    justify-content: start;
  }

  /* PROTOTYPE zoom */
  .ct-player-name.zoomable {
    width: 100%;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    padding: 0;
    cursor: pointer;
    text-align: left;
  }
  .ct-zoom-hint {
    margin-left: 6px;
    font-size: 13px;
    opacity: 0.6;
  }
  .ct-zoom-title {
    text-align: center;
    margin-bottom: 14px;
  }
  .ct-zoom-balls {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }

  /* PROTOTYPE pavé */
  .ct-pad {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
  }
  .ct-pad-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 2px 4px;
    border-radius: 12px;
    background: rgba(0, 0, 0, 0.25);
    border-bottom: 4px solid var(--owner);
    min-width: 0;
  }
  .ct-pad-cell.gone {
    opacity: 0.35;
  }
  .ct-pad-cell.off {
    opacity: 0.35;
    justify-content: center;
    border-bottom-color: transparent;
  }
  .ct-pad-off {
    font-size: 20px;
    font-weight: 800;
    line-height: 52px;
  }
  .ct-pad-name {
    max-width: 100%;
    font-size: 11px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ct-pad-players {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 14px 0 90px;
  }
  .ct-pad-chip {
    padding: 3px 10px;
    border-radius: 12px;
    background: rgba(0, 0, 0, 0.25);
    border-left: 4px solid var(--owner);
    font-size: 13px;
  }
  .ct-pad-chip.eliminated {
    opacity: 0.4;
    text-decoration: line-through;
  }


  .ct-corners {
    display: flex;
    justify-content: center;
    gap: 8px;
  }

  .recap-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 12px 0;
  }

  .recap-row {
    background: rgba(0, 0, 0, 0.2);
    border-radius: 12px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
  }

  .recap-emoji {
    font-size: 18px;
    width: 24px;
    flex-shrink: 0;
    text-align: center;
  }

  .recap-name {
    flex: 1;
    color: #fff;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ball-mini {
    width: 22px;
    height: 22px;
    object-fit: contain;
  }

  /* ===== Récap setup3 — billes plus visibles ===== */
  /* Billes des coins du triangle : grosses, bien visibles */
  .ball-corner {
    width: 48px;
    height: 48px;
    object-fit: contain;
  }

  .ball-player {
    width: 28px;
    height: 28px;
    object-fit: contain;
  }

  .ct-balls-row-recap {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    flex-shrink: 0;
    justify-content: flex-end;
  }

  /* ===== Game : cartes joueurs ===== */
  .ct-players {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 14px;
    /* Espace sous les cartes pour que le footer sticky ne masque pas
       la dernière carte quand la liste dépasse la hauteur du viewport. */
    padding-bottom: 80px;
  }

  /* 4-5 joueurs (3 billes) : 1 col, nom + billes sur la même ligne */
  .ct-players.compact .ct-player-card {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
  }
  .ct-players.compact .ct-player-name {
    flex: 1;
    font-size: 14px;
    margin-bottom: 0;
    min-width: 0;
  }
  .ct-players.compact .ct-balls-row {
    flex-shrink: 0;
  }

  /* 6-15 joueurs (1-2 billes) : 2 colonnes, tout sur une ligne */
  .ct-players.two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .ct-players.two-col .ct-player-card {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
  }
  .ct-players.two-col .ct-player-name {
    flex: 1;
    font-size: 13px;
    margin-bottom: 0;
    min-width: 0;
  }
  .ct-players.two-col .ct-name-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: block;
  }
  .ct-players.two-col .ct-badge-eliminated {
    display: none; /* opacity suffit en 2-col */
  }
  .ct-players.two-col .ct-balls-row {
    flex-shrink: 0;
    gap: 3px;
  }

  /* ── Tablette : tuiles 2 ou 3 colonnes ── */
  @media (min-width: 700px) {
    .ct-players {
      display: grid !important;
      grid-template-columns: repeat(var(--tab-cols, 2), 1fr);
      gap: 12px;
    }
    .ct-players .ct-player-card {
      display: block !important;
      padding: 14px 14px !important;
    }
    .ct-players .ct-player-name {
      flex: unset !important;
      font-size: 14px !important;
      margin-bottom: 8px !important;
      min-width: unset !important;
    }
    .ct-players .ct-balls-row {
      flex-shrink: unset !important;
      flex-wrap: nowrap !important;
      justify-content: center;
      gap: 6px !important;
    }
    .ct-players .ct-badge-eliminated {
      display: inline !important;
    }
  }

  .ct-player-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 10px 14px;
    transition:
      opacity 0.3s,
      border-color 0.2s;
    /* Permet aux @container queries enfants de réagir à la largeur de la carte */
    container-type: inline-size;
  }

  /* Quand la carte est trop étroite, l'emoji cède la place au nom
     plutôt que de forcer la troncature du texte. */
  @container (max-width: 165px) {
    .ct-player-emoji {
      display: none;
    }
  }

  .ct-player-card.eliminated {
    opacity: 0.4;
  }

  .ct-player-name {
    font-size: 15px;
    color: rgba(var(--color-text-rgb), 0.9);
    font-weight: bold;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ct-player-emoji {
    flex-shrink: 0;
  }

  .ct-name-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    flex: 1;
  }

  .ct-badge-eliminated {
    flex-shrink: 0;
    font-size: 11px;
    background: rgba(255, 100, 100, 0.2);
    color: #ff8080;
    padding: 2px 8px;
    border-radius: 8px;
    letter-spacing: 1px;
  }

  .ct-balls-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  /* ===== Bouton Faute ===== */
  .game-bottombar {
    gap: 0;
  }

  .btn-fault {
    width: 100%;
  }
  .btn-fault:disabled {
    background: rgba(var(--color-text-rgb), 0.15);
    color: rgba(var(--color-text-rgb), 0.4);
    box-shadow: none;
    cursor: not-allowed;
  }

  .fault-disabled-hint {
    margin-top: 8px;
    text-align: center;
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.45);
  }

  /* ===== Overlay sélection fautif ===== */
  .ct-fault-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
  }

  .ct-fault-btn {
    width: 100%;
    background: rgba(var(--color-text-rgb), 0.08);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    color: white;
    padding: 12px 14px;
    border-radius: 12px;
    font-family: inherit;
    font-size: 15px;
    cursor: pointer;
    text-align: left;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .ct-fault-btn:hover {
    background: rgba(var(--color-text-rgb), 0.15);
    border-color: rgba(var(--color-gold-rgb), 0.5);
  }

  /* ===== Overlay choix des billes à remettre en jeu ===== */
  .ct-fault-pick-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .ct-fault-pick-row .ct-balls-row {
    width: 100%;
  }
  .btn-main:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
