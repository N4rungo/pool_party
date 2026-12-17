<!--
  SessionOverlays — overlays de fin de partie communs à tous les jeux :
  écran de victoire, récap de match après chaque partie, récap final du match.
  Toutes les actions passent par la session (voir gameSession.svelte.js).

  Props :
    - session : objet renvoyé par createGameSession()
    - trophy, name, sub : contenu de l'écran de victoire
    - canUndo : la victoire peut-elle être annulée ?
    - winOpen : écran de victoire visible (par défaut : phase 'win')
    - children : contenu en plus sous le nom du vainqueur (classement…)
-->
<script>
  import WinOverlay from '$lib/components/WinOverlay.svelte';
  import MatchRecapOverlay from '$lib/components/MatchRecapOverlay.svelte';
  import MatchSummaryOverlay from '$lib/components/MatchSummaryOverlay.svelte';

  let {
    session,
    trophy = '🏆',
    name = '',
    sub = '',
    canUndo = false,
    winOpen = undefined,
    children = undefined
  } = $props();

  const open = $derived(winOpen ?? session.phase === 'win');
</script>

<WinOverlay
  {open}
  {trophy}
  {name}
  {sub}
  {canUndo}
  on:undo={() => session.undoFinish()}
  on:replay={() => session.replay()}
  on:newGame={() => session.newGame()}
>
  {@render children?.()}
</WinOverlay>

{#if session.showMatchRecap}
  <MatchRecapOverlay
    gameNumber={session.recapGameNumber}
    totalGames={session.match.totalGames}
    winners={session.recapWinners}
    matchScores={session.match.matchScores}
    isLastGame={session.isLastGame}
    {canUndo}
    onUndo={() => session.undoFinish()}
    onNext={() => session.matchNext()}
    onViewFinal={() => session.matchViewFinal()}
    onAbandon={() => session.matchAbandon()}
  />
{/if}

{#if session.showMatchSummary}
  <MatchSummaryOverlay
    matchScores={session.match.matchScores}
    results={session.match.results}
    totalGames={session.match.totalGames}
    abandoned={session.matchAbandoned}
    onPlayAgain={() => session.matchPlayAgain()}
    onNewGame={() => session.matchQuit()}
  />
{/if}
