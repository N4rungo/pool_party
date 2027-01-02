<!--
  Page complète du Killer.

  Phases (portées par la session, voir #lib/session/gameSession.svelte.js) :
   - 'setup1' → nb joueurs + mode jokers
   - 'setup2' → noms (page unique)
   - 'setup3' → recap avec vies modifiables individuellement (HeartsPicker)
   - 'game'   → scoreboard + actions (Tir réussi/raté/Noire/Joker)
   - 'win'    → victoire (SessionOverlays, comme les récaps de match)

  Overlays :
   - jokerOpen      : choix du joker (en mode choice) ou tirage (random)
   - targetOpen     : sélection de la cible pour le joker 🎯
-->
<script>
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import GameLayout from '#lib/components/GameLayout.svelte';
  import RulesViewer from '#lib/components/RulesViewer.svelte';
  import Overlay from '#lib/components/Overlay.svelte';
  import PlayerCountHint from '#lib/components/PlayerCountHint.svelte';
  import NumberSelector from '#lib/components/NumberSelector.svelte';
  import PlayerSetupList from '#lib/components/PlayerSetupList.svelte';
  import RecapList from '#lib/components/RecapList.svelte';
  import MatchSetup from '#lib/components/MatchSetup.svelte';
  import SessionOverlays from '#lib/session/SessionOverlays.svelte';
  import { createGameSession } from '#lib/session/gameSession.svelte.js';
  import { nameSetup, profilesByName, resizeSetup } from '#lib/session/setup.js';
  import { createOrderPrompt } from '#lib/session/orderPrompt.svelte.js';
  import NextOrderDialog from '#lib/components/NextOrderDialog.svelte';
  import { showToast } from '#lib/stores/toast.js';
  import { t } from 'svelte-i18n';
  import { get } from 'svelte/store';
  import {
    JOKER_TYPES,
    KILLER_MIN_PLAYERS,
    KILLER_MAX_PLAYERS,
    KILLER_DEFAULT_PLAYERS,
    KILLER_MAX_LIVES,
    KILLER_DEFAULT_LIVES,
    KILLER_MAX_JOKERS,
    createInitialState,
    activeIndex,
    canUseJoker,
    doAction,
    drawAndApplyRandomJoker,
    useJoker,
    applyTarget,
    targetCandidates,
    undo
  } from '#lib/games/killer.js';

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
    '🟫',
    '⚫'
  ];

  // ── Session (phase, fin de partie, match) ──────────────
  const session = createGameSession({
    gameId: 'killer',
    initialPhase: 'setup1',
    startNext: requestNextGame,
    onUndo: () => {
      handActive = false;
      game = undo(game);
      winnerName = null;
    },
    persist: {
      snapshot: () => ({
        game,
        ...orderPrompt.snapshot(),
        picks,
        setupPlayers,
        randomizeOrder,
        jokerMode,
        picksMap,
        handActive,
        targetOpen
      }),
      restore: (d) => {
        orderPrompt.restore(d);
        ({
          game,
          picks,
          setupPlayers,
          randomizeOrder,
          jokerMode,
          picksMap,
          handActive,
          targetOpen
        } = d);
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
    setupPlayers = p.map((name) => ({ name, lives: KILLER_DEFAULT_LIVES }));
    matchMode = true;
    matchTotalGames = pending.totalGames;
    picks = p.map((name) => ({ name, profileId: null }));
    startGame();
  });

  // ── Setup ─────────────────────────────────────────────
  let count = $state(KILLER_DEFAULT_PLAYERS);
  // choix libre par défaut : plus simple pour découvrir le jeu
  let jokerMode = $state('choice');
  let randomizeOrder = $state(true);
  let setupPlayers = $state([]);

  function gotoSetup2() {
    ({ setupPlayers, picks } = resizeSetup(setupPlayers, picks, count, {
      lives: KILLER_DEFAULT_LIVES
    }));
    session.phase = 'setup2';
  }

  function gotoSetup3() {
    setupPlayers = nameSetup(setupPlayers, picks, (i) =>
      get(t)('setup.defaultPlayer', { values: { n: i + 1 } })
    );
    session.phase = 'setup3';
  }

  function updatePlayerLives(i, newLives) {
    setupPlayers = setupPlayers.map((p, idx) => (idx === i ? { ...p, lives: newLives } : p));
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

  // ── État de partie ────────────────────────────────────
  let game = $state.raw(null);
  let winnerName = $state(null);

  /** Ordre entre les parties d'un match, et la question « Ordre de jeu ». */
  const orderPrompt = createOrderPrompt(session);

  // Partie suivante d'un match : à 3 joueurs ou plus avec l'ordre aléatoire,
  // on demande s'il faut garder l'ordre ou le retirer au sort
  function requestNextGame() {
    orderPrompt.nextGame({
      players: $state.snapshot(setupPlayers),
      randomize: randomizeOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      start: startGame
    });
  }

  function startGame(reshuffle = false) {
    picksMap = profilesByName(picks);
    // « Garder l'ordre » : le joueur suivant commence, les autres suivent
    // dans le même ordre ; « Nouvel ordre » : les autres sont retirés au sort
    const players = orderPrompt.arrange($state.snapshot(setupPlayers), {
      randomize: randomizeOrder,
      previous: game?.players.map((p) => p.name) ?? null,
      reshuffle
    });
    game = createInitialState(players, jokerMode);
    winnerName = null;
    handActive = false;
    jokerOpen = false;
    targetOpen = false;
    session.phase = 'game';
    showToast(get(t)('toast.starts', { values: { name: game.players[0].name } }));
  }

  // ── Actions de tir ────────────────────────────────────
  let handActive = $state(false);

  function onAction(type) {
    handActive = false;
    const { newState, outcome } = doAction(game, type);
    game = newState;

    if (outcome.kind === 'win') {
      winnerName = outcome.winner.name;
      session.finish({
        history: {
          players: game.players.map((p) => ({ name: p.name, profileId: picksMap[p.name] ?? null })),
          winners: [outcome.winner.name],
          scores: Object.fromEntries(game.players.map((p) => [p.name, p.lives]))
        },
        match: {
          winners: [outcome.winner.name],
          allScores: game.players.map((p) => ({ name: p.name, score: p.lives }))
        }
      });
      return;
    }

    const _t = get(t);
    switch (outcome.kind) {
      case 'hit':
        showToast(_t('killer.toast.hit', { values: { name: outcome.name } }));
        break;
      case 'miss':
        showToast(
          _t('killer.toast.miss', { values: { name: outcome.name, lives: outcome.livesLeft } })
        );
        break;
      case 'eliminated':
        showToast(_t('killer.toast.eliminated', { values: { name: outcome.name } }));
        break;
      case 'black':
        if (outcome.gained) {
          showToast(
            _t('killer.toast.blackGained', {
              values: { name: outcome.name, lives: outcome.newLives }
            })
          );
        } else {
          showToast(_t('killer.toast.blackMax', { values: { name: outcome.name } }));
        }
        break;
    }
  }

  // ── Jokers ────────────────────────────────────────────
  let jokerOpen = $state(false);
  let targetOpen = $state(false);

  function openJokerMenu() {
    jokerOpen = true;
  }

  function onDrawRandom() {
    const { newState, jokerId } = drawAndApplyRandomJoker(game);
    game = newState;
    jokerOpen = false;
    if (jokerId === null) return;

    handActive = false;
    const j = JOKER_TYPES.find((j) => j.id === jokerId);
    showToast(
      get(t)('killer.toast.joker', {
        values: {
          icon: j.icon,
          name: game.players[game.currentIndex].name,
          label: get(t)('killer.jokers.' + jokerId)
        }
      })
    );
    if (jokerId === 'target') targetOpen = true;
    else if (jokerId === 'hand') handActive = true;
  }

  function onUseJoker(jokerId) {
    jokerOpen = false;
    applyJokerEffect(jokerId);
  }

  function applyJokerEffect(jokerId) {
    handActive = false;
    const { newState, action } = useJoker(game, jokerId);
    game = newState;
    const j = JOKER_TYPES.find((j) => j.id === jokerId);
    showToast(
      get(t)('killer.toast.joker', {
        values: {
          icon: j.icon,
          name: game.players[game.currentIndex].name,
          label: get(t)('killer.jokers.' + jokerId)
        }
      })
    );

    if (action === 'target') {
      targetOpen = true;
    } else if (action === 'hand') {
      handActive = true;
    }
  }

  function onSelectTarget(targetIdx) {
    targetOpen = false;
    game = applyTarget(game, targetIdx);
    showToast(
      get(t)('killer.toast.targetMustPlay', { values: { name: game.players[targetIdx].name } })
    );
  }

  // ── Annuler ───────────────────────────────────────────
  function onUndo() {
    handActive = false;
    game = undo(game);
    showToast(get(t)('toast.actionCancelled'));
  }

  let rulesOpen = $state(false);

  // Helpers réactifs
  const activeIdx = $derived(game ? activeIndex(game) : 0);
  const activePlayer = $derived(game ? game.players[activeIdx] : null);
  const isForcedTurn = $derived(game ? game.forcedTurnFor !== null : false);
  const jokerEnabled = $derived(game ? canUseJoker(game) : false);
  const tabCols = $derived(game ? (game.players.length >= 5 ? 3 : 2) : 2);
</script>

<!-- ============== SETUP 1 ============== -->
{#if session.phase === 'setup1'}
  <div class="setup">
    <h1>
      <img src={asset('assets/bille_8_killer.png')} alt="" class="icon-title" />
      {$t('games.names.killer')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 1, total: 3 } })} — {$t('setup.general')}
    </div>

    <div class="popup-box setup-box">
      <NumberSelector
        bind:value={count}
        min={KILLER_MIN_PLAYERS}
        max={KILLER_MAX_PLAYERS}
        label={$t('setup.playerCount')}
      />
      <PlayerCountHint gameId="killer" {count} />

      <div class="sep"></div>

      <div class="ns-label" style="margin-bottom:10px;">{$t('killer.jokerMode')}</div>
      <div class="toggle-group">
        <button
          class="toggle-btn"
          class:active={jokerMode === 'choice'}
          onclick={() => (jokerMode = 'choice')}
        >
          {$t('killer.jokerChoice')}
        </button>
        <button
          class="toggle-btn"
          class:active={jokerMode === 'random'}
          onclick={() => (jokerMode = 'random')}
        >
          {$t('killer.jokerRandom')}
        </button>
      </div>
      <div class="setup-tip">
        {#if jokerMode === 'choice'}
          {$t('killer.jokerChoiceTip')}
        {:else}
          {$t('killer.jokerRandomTip')}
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
      <img src={asset('assets/bille_8_killer.png')} alt="" class="icon-title" />
      {$t('games.names.killer')}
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
      <img src={asset('assets/bille_8_killer.png')} alt="" class="icon-title" />
      {$t('games.names.killer')}
    </h1>
    <div class="setup-sub">
      {$t('setup.step', { values: { n: 3, total: 3 } })} — {$t('setup.recap')}
    </div>

    <div class="popup-box setup-box">
      <div class="setup-tip" style="margin-bottom:2px;">
        {jokerMode === 'random' ? $t('killer.jokerRandomRecap') : $t('killer.jokerChoiceRecap')}
      </div>
      <div class="setup-tip" style="margin-bottom:8px;">
        {$t('killer.adjustLivesTip')}
      </div>

      <RecapList players={setupPlayers}>
        {#snippet extra(player, i)}
          <div class="hearts-row">
            {#each Array(KILLER_MAX_LIVES) as _, h}
              <button
                class="heart-btn"
                class:filled={h < player.lives}
                onclick={() => updatePlayerLives(i, h + 1)}
                aria-label={$t('killer.livesAria', { values: { count: h + 1 } })}
              >
                {h < player.lives ? '❤️' : '🖤'}
              </button>
            {/each}
          </div>
        {/snippet}
      </RecapList>

      <MatchSetup bind:randomizeOrder bind:matchMode bind:totalGames={matchTotalGames} />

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
      tipsId="killer"
      title={$t('games.names.killer')}
      icon={asset('assets/bille_8_killer.png')}
      canUndo={game.history.length > 0}
      onhome={() => session.confirmLeave()}
      onundo={onUndo}
      onrules={() => (rulesOpen = true)}
    >
      <!-- Liste des joueurs -->
      <div
        class="killer-players"
        class:two-col={game.players.length >= 5}
        style="--tab-cols: {tabCols}"
      >
        {#each game.players as player, i (i)}
          <div
            class="killer-player-card"
            class:active={i === activeIdx && !player.eliminated}
            aria-current={i === activeIdx && !player.eliminated ? 'true' : undefined}
            class:eliminated={player.eliminated}
          >
            <div class="kp-top">
              <div class="kp-name">
                <span class="kp-emoji">{EMOJIS[i % EMOJIS.length]}</span>
                <span class="kp-name-text">{player.name}</span>
              </div>
              <div class="kp-hearts">
                {#if player.eliminated}
                  💀
                {:else}
                  {#each Array(KILLER_MAX_LIVES) as _, h}
                    <span>{h < player.lives ? '❤️' : '🖤'}</span>
                  {/each}
                {/if}
              </div>
            </div>

            <div class="kp-bottom">
              {#if game.jokerMode === 'choice' && !player.eliminated}
                <div class="kp-joker-badges">
                  {#each JOKER_TYPES as j (j.id)}
                    <span class="kp-joker-badge" class:used={player.jokers[j.id] === 0}>
                      {j.icon}
                    </span>
                  {/each}
                </div>
              {:else if !player.eliminated && game.jokerMode === 'random'}
                <div class="kp-joker-counter" class:maxed={player.jokersUsed >= KILLER_MAX_JOKERS}>
                  {$t('killer.jokerCounter', {
                    values: { used: player.jokersUsed, max: KILLER_MAX_JOKERS }
                  })}
                  {#if player.jokersUsed >= KILLER_MAX_JOKERS}
                    {$t('killer.jokerCounterMaxed')}{/if}
                </div>
              {/if}
              {#if i === activeIdx && isForcedTurn}
                <span class="kp-badge kp-badge-forced">{$t('killer.forcedBadge')}</span>
              {:else if i === activeIdx && !player.eliminated}
                {#if handActive}
                  <span class="kp-badge kp-badge-hand">{$t('killer.handBadge')}</span>
                {:else}
                  <span class="kp-badge kp-badge-active">{$t('killer.activeBadge')}</span>
                {/if}
              {/if}
            </div>
          </div>
        {/each}
      </div>

      {#snippet footer()}
        <div class="killer-action-section">
          <div class="killer-action-title">
            {$t('killer.currentTurn', { values: { name: activePlayer.name } })}
            {#if isForcedTurn}
              <span class="kp-mini-badge kp-mini-badge-forced">{$t('killer.forcedMini')}</span>
            {:else if handActive}
              <span class="kp-mini-badge kp-mini-badge-hand">{$t('killer.handMini')}</span>
            {/if}
          </div>
          <div class="killer-actions">
            <button class="btn-action btn-hit" onclick={() => onAction('hit')}>
              {$t('killer.actionHit')}
            </button>
            <button class="btn-action btn-miss" onclick={() => onAction('miss')}>
              {$t('killer.actionMiss')}
            </button>
            <button class="btn-action btn-black" onclick={() => onAction('black')}>
              <img src={asset('assets/bille_8_killer.png')} alt="" class="icon-img" />
              {$t('killer.actionBlack')}
            </button>
            <button class="btn-action btn-joker" onclick={openJokerMenu} disabled={!jokerEnabled}>
              {$t('killer.actionJoker')}
              {#if isForcedTurn}
                {$t('killer.jokerBlocked')}
              {:else if activePlayer.jokersUsed >= KILLER_MAX_JOKERS}
                {$t('killer.jokerExhaustedLabel')}
              {/if}
            </button>
          </div>
        </div>
      {/snippet}
    </GameLayout>
  </div>
{/if}

<!-- ============== OVERLAY JOKER ============== -->
<Overlay open={jokerOpen} onclose={() => (jokerOpen = false)}>
  {#if game && activePlayer}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('killer.useJoker')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {activePlayer.name}
    </div>
    {#if game.jokerMode === 'random'}
      <button class="joker-choice-btn" onclick={onDrawRandom}>
        <span class="jc-icon">🎲</span>
        <div>
          <div>{$t('killer.drawRandom')}</div>
          <div class="jc-desc">
            {$t('killer.poolLeft', { values: { count: game.pool.length } })}
          </div>
        </div>
      </button>
    {:else}
      {#each JOKER_TYPES as j (j.id)}
        <button
          class="joker-choice-btn"
          disabled={activePlayer.jokers[j.id] === 0}
          onclick={() => onUseJoker(j.id)}
        >
          <span class="jc-icon">{j.icon}</span>
          <div>
            <div>{$t('killer.jokers.' + j.id)}</div>
            <div class="jc-desc">{$t('killer.jokers.' + j.id + 'Desc')}</div>
          </div>
        </button>
      {/each}
    {/if}
  {/if}
</Overlay>

<!-- ============== OVERLAY CIBLE ============== -->
<Overlay open={targetOpen} onclose={() => (targetOpen = false)}>
  {#if game}
    <h2 style="text-align:center;margin-bottom:6px;">{$t('killer.chooseTarget')}</h2>
    <div style="text-align:center;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:14px;">
      {$t('killer.targetHint')}
    </div>
    <div class="target-list">
      {#each targetCandidates(game) as p (p.index)}
        <button class="target-btn" onclick={() => onSelectTarget(p.index)}>
          <span>{EMOJIS[p.index % EMOJIS.length]}</span>
          <span class="target-name">{p.name}</span>
          <span class="target-hearts">
            {#each Array(KILLER_MAX_LIVES) as _, h}
              <span>{h < p.lives ? '❤️' : '🖤'}</span>
            {/each}
          </span>
        </button>
      {/each}
    </div>
  {/if}
</Overlay>

<!-- ============== FIN DE PARTIE / MATCH ============== -->
<NextOrderDialog prompt={orderPrompt} />

<SessionOverlays
  {session}
  trophy="🏆"
  name={winnerName}
  sub={$t('killer.winSub')}
  canUndo={game?.history?.length > 0}
/>

<!-- ============== RULES ============== -->
<RulesViewer gameId="killer" open={rulesOpen} onclose={() => (rulesOpen = false)} />

<style>
  /* Toggle mode jokers */

  /* Hearts picker (recap setup3) */
  .hearts-row {
    display: flex;
    gap: 4px;
  }
  .heart-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 2px;
    font-size: 18px;
    line-height: 1;
    -webkit-tap-highlight-color: transparent;
  }
  .heart-btn.filled {
    transform: scale(1.05);
  }

  /* ===== Cartes joueurs (game) ===== */
  .killer-players {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
  }

  /* Mobile : 2 colonnes dès 5 joueurs — disposition tuile */
  .killer-players.two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .killer-players.two-col .killer-player-card {
    padding: 10px 10px;
  }

  .killer-players.two-col .kp-top {
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 2px;
  }

  .killer-players.two-col .kp-name {
    flex-wrap: nowrap;
    overflow: hidden;
    gap: 4px;
    font-size: 13px;
    width: 100%;
    justify-content: center;
  }

  .killer-players.two-col .kp-name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .killer-players.two-col .kp-hearts {
    font-size: 14px;
    text-align: center;
    width: 100%;
    display: flex;
    justify-content: center;
    flex-wrap: nowrap;
  }

  .killer-players.two-col .kp-bottom {
    width: 100%;
  }

  .killer-players.two-col .kp-joker-badge {
    font-size: 13px;
  }

  .killer-players.two-col .kp-joker-counter {
    font-size: 10px;
  }

  /* Tablette : tuiles 2 ou 3 colonnes */
  @media (min-width: 700px) {
    .killer-players {
      display: grid;
      grid-template-columns: repeat(var(--tab-cols, 2), 1fr);
      gap: 12px;
    }
    .killer-player-card {
      padding: 16px;
    }
    .kp-top {
      flex-direction: column;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .kp-name {
      flex-wrap: nowrap;
      overflow: hidden;
      font-size: 15px;
      justify-content: center;
      width: 100%;
    }
    .kp-name-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .kp-hearts {
      font-size: 20px;
      text-align: center;
      width: 100%;
      display: flex;
      justify-content: center;
      flex-wrap: nowrap;
    }
    .kp-bottom {
      width: 100%;
    }
    .kp-joker-badges {
      justify-content: flex-start;
    }
    .kp-joker-badge {
      font-size: 18px;
    }
    .kp-joker-counter {
      font-size: 12px;
    }
  }

  .killer-player-card {
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(var(--color-text-rgb), 0.07);
    border-radius: 14px;
    padding: 10px 14px;
    transition:
      border-color 0.2s,
      opacity 0.3s,
      box-shadow 0.2s;
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  /* Masque l'emoji quand la tuile est trop étroite (mobile 2-col ou tablette 3-col) */
  @container (max-width: 175px) {
    .kp-emoji {
      display: none;
    }
  }

  .killer-player-card.active {
    border-color: var(--color-gold);
    box-shadow: 0 0 16px rgba(var(--color-gold-rgb), 0.2);
  }

  .killer-player-card.eliminated {
    opacity: 0.4;
  }

  .kp-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
  }

  .kp-name {
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.9);
    font-weight: bold;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .killer-player-card.active .kp-name {
    color: var(--color-gold);
  }

  .kp-badge {
    font-size: 9px;
    padding: 2px 6px;
    border-radius: 8px;
    letter-spacing: 1px;
  }
  .kp-badge-active {
    background: var(--color-gold);
    color: var(--color-pool);
  }
  .kp-badge-forced {
    background: rgba(255, 100, 100, 0.25);
    color: #ffb3b3;
    border: 1px solid #ff8080;
  }
  .kp-badge-hand {
    background: rgba(100, 180, 255, 0.2);
    color: #90caff;
    border: 1px solid #64b4ff;
  }

  .kp-hearts {
    font-size: 13px;
    line-height: 1;
    white-space: nowrap;
  }

  /* ── Ligne 3 : jokers + pastille ── */
  .kp-bottom {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 0;
  }

  .kp-joker-badges {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }
  .kp-joker-badge {
    font-size: 14px;
    opacity: 1;
    transition: opacity 0.2s;
  }
  .kp-joker-badge.used {
    opacity: 0.25;
    filter: grayscale(80%);
  }

  .kp-joker-counter {
    font-size: 11px;
    color: rgba(var(--color-text-rgb), 0.5);
    flex-shrink: 0;
  }
  .kp-joker-counter.maxed {
    color: #ff8080;
  }

  /* Badge dans kp-bottom : poussé à droite, se réduit en premier */
  .kp-bottom .kp-badge {
    margin-left: auto;
    flex-shrink: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  /* ===== Section actions ===== */
  .killer-action-section {
    background: rgba(0, 0, 0, 0.3);
    border: 1px solid rgba(var(--color-text-rgb), 0.08);
    border-radius: 16px;
    padding: 14px;
  }

  .killer-action-title {
    text-align: center;
    font-size: 14px;
    color: rgba(var(--color-text-rgb), 0.85);
    margin-bottom: 10px;
  }

  .kp-mini-badge {
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 6px;
    margin-left: 6px;
    letter-spacing: 1px;
  }
  .kp-mini-badge-forced {
    background: rgba(255, 100, 100, 0.25);
    color: #ffb3b3;
    border: 1px solid #ff8080;
  }
  .kp-mini-badge-hand {
    background: rgba(100, 180, 255, 0.2);
    color: #90caff;
    border: 1px solid #64b4ff;
  }

  .killer-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .btn-action {
    border: none;
    border-radius: 14px;
    padding: 14px 8px;
    font-family: inherit;
    font-size: 14px;
    font-weight: bold;
    cursor: pointer;
    transition:
      transform 0.1s,
      box-shadow 0.1s,
      opacity 0.15s;
    color: white;
  }

  .btn-action:active:not(:disabled) {
    transform: translateY(2px);
  }

  .btn-action:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .btn-hit {
    background: linear-gradient(145deg, #4caf50, #2e7d32);
    box-shadow: 0 4px 0 #1b5e20;
  }
  .btn-miss {
    background: linear-gradient(145deg, #9e9e9e, #616161);
    box-shadow: 0 4px 0 #424242;
  }
  .btn-black {
    background: linear-gradient(145deg, #424242, #212121);
    box-shadow: 0 4px 0 #000;
    color: var(--color-gold);
  }
  .btn-joker {
    background: linear-gradient(145deg, #ab47bc, #7b1fa2);
    box-shadow: 0 4px 0 #4a148c;
  }

  /* ===== Overlay joker ===== */
  .joker-choice-btn {
    width: 100%;
    background: rgba(var(--color-text-rgb), 0.06);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    color: white;
    padding: 12px 14px;
    border-radius: 14px;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    gap: 12px;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .joker-choice-btn:hover:not(:disabled) {
    background: rgba(var(--color-text-rgb), 0.12);
    border-color: rgba(var(--color-gold-rgb), 0.5);
  }
  .joker-choice-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
  .jc-icon {
    font-size: 22px;
  }
  .jc-desc {
    font-size: 12px;
    color: rgba(var(--color-text-rgb), 0.55);
    margin-top: 2px;
  }

  /* ===== Overlay cible ===== */
  .target-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .target-btn {
    width: 100%;
    background: rgba(var(--color-text-rgb), 0.06);
    border: 1px solid rgba(var(--color-text-rgb), 0.15);
    color: white;
    padding: 12px 14px;
    border-radius: 14px;
    font-family: inherit;
    font-size: 14px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 10px;
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .target-btn:hover {
    background: rgba(var(--color-text-rgb), 0.12);
    border-color: rgba(var(--color-gold-rgb), 0.5);
  }
  .target-name {
    flex: 1;
    text-align: left;
  }
  .target-hearts {
    font-size: 12px;
    white-space: nowrap;
  }
</style>
