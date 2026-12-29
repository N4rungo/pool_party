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

  Partie continuée (places suivantes) : l'écran de victoire sert aussi à
  chaque arrivée (phase 'place'), avec trophy / name / sub de cette arrivée.
-->
<script>
  import WinOverlay from '#lib/components/WinOverlay.svelte';
  import MatchRecapOverlay from '#lib/components/MatchRecapOverlay.svelte';
  import MatchSummaryOverlay from '#lib/components/MatchSummaryOverlay.svelte';

  let {
    session,
    trophy = '🏆',
    name = '',
    sub = '',
    canUndo = false,
    winOpen = undefined,
    children = undefined
  } = $props();

  const open = $derived(winOpen ?? (session.phase === 'win' || session.phase === 'place'));
  const isPlace = $derived(session.phase === 'place');
</script>

<WinOverlay
  {open}
  {trophy}
  {name}
  {sub}
  {canUndo}
  continuePlace={session.continuePlace}
  onundo={() => (isPlace ? session.undoPlace() : session.undoFinish())}
  onreplay={() => session.replay()}
  onnewgame={() => session.newGame()}
  oncontinue={() => session.continueGame()}
  onback={isPlace && session.inMatch ? () => session.backToRecap() : undefined}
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
    results={session.match.results}
    {canUndo}
    continuePlace={session.continuePlace}
    onContinue={() => session.continueGame()}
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
