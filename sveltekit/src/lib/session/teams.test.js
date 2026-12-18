import { describe, it, expect } from 'vitest';
import {
  emptyPick,
  resizeSlots,
  toggleTeam,
  shuffledTeams,
  fillUnnamed,
  hasEmptyTeam,
  buildTeams
} from './teams.js';

const pick = (name, profileId = null) => ({ name, profileId });
const LABELS = { a: 'Équipe A', b: 'Équipe B' };

describe('resizeSlots', () => {
  it('ajoute des emplacements vides, en alternant les équipes selon la position', () => {
    const r = resizeSlots([pick('A'), pick('B')], [0, 1], 5);
    expect(r.picks).toEqual([pick('A'), pick('B'), emptyPick(), emptyPick(), emptyPick()]);
    expect(r.teams).toEqual([0, 1, 0, 1, 0]);
  });

  it('retire ceux en trop à la fin', () => {
    const r = resizeSlots([pick('A'), pick('B'), pick('C')], [1, 1, 0], 2);
    expect(r).toEqual({ picks: [pick('A'), pick('B')], teams: [1, 1] });
  });

  it('ne mute pas les tableaux reçus', () => {
    const picks = [pick('A')];
    const teams = [0];
    resizeSlots(picks, teams, 3);
    expect(picks).toHaveLength(1);
    expect(teams).toEqual([0]);
  });
});

describe('toggleTeam', () => {
  it('change uniquement le joueur visé', () => {
    expect(toggleTeam([0, 1, 0], 2)).toEqual([0, 1, 1]);
  });
});

describe('shuffledTeams', () => {
  it('moitié arrondie au-dessus en A, selon le tirage', () => {
    const seq = [0.9, 0.1, 0.5, 0.3];
    let k = 0;
    const teams = shuffledTeams(5, () => seq[k++ % seq.length]);
    expect(teams.filter((x) => x === 0)).toHaveLength(3);
    expect(teams.filter((x) => x === 1)).toHaveLength(2);
  });

  it('identique pour un même tirage', () => {
    const rnd = () => 0.42;
    expect(shuffledTeams(6, rnd)).toEqual(shuffledTeams(6, rnd));
  });
});

describe('fillUnnamed', () => {
  const name = (i) => `Joueur ${i + 1}`;

  it('nomme les vides et les place dans l’équipe la moins nombreuse', () => {
    const r = fillUnnamed([pick('A'), pick(''), pick('C'), pick('')], [0, 0, 0, 0], name);
    expect(r.picks.map((p) => p.name)).toEqual(['A', 'Joueur 2', 'C', 'Joueur 4']);
    expect(r.teams).toEqual([0, 1, 0, 1]);
  });

  it('à égalité, le vide va en A', () => {
    const r = fillUnnamed([pick(''), pick('')], [1, 1], name);
    expect(r.teams).toEqual([0, 1]);
  });

  it('les joueurs nommés gardent leur équipe et leur profil', () => {
    const r = fillUnnamed([pick('A', 'p1'), pick('B')], [1, 1], name);
    expect(r).toEqual({ picks: [pick('A', 'p1'), pick('B')], teams: [1, 1] });
  });
});

describe('hasEmptyTeam', () => {
  it.each([
    [[0, 1], false],
    [[0, 0, 1], false],
    [[0, 0], true],
    [[1, 1, 1], true]
  ])('%j → %s', (teams, expected) => {
    expect(hasEmptyTeam(teams)).toBe(expected);
  });
});

describe('buildTeams', () => {
  it('une équipe d’un joueur prend son nom, sinon le libellé', () => {
    const teams = buildTeams([pick('Alice', 'p1'), pick('Bob'), pick(' Carl ')], [0, 1, 0], LABELS);
    expect(teams).toEqual([
      {
        label: 'Équipe A',
        players: [
          { name: 'Alice', profileId: 'p1' },
          { name: 'Carl', profileId: null }
        ]
      },
      { label: 'Bob', players: [{ name: 'Bob', profileId: null }] }
    ]);
  });

  it('ignore les emplacements sans nom', () => {
    const [a] = buildTeams([pick('Alice'), pick('')], [0, 0], LABELS);
    expect(a.label).toBe('Alice');
  });
});
