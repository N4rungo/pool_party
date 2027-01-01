// Garde-fous sur le registre des jeux : chaque jeu doit avoir sa route et ses règles.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAMES, CATEGORIES, TABLE_TYPES, PLAYER_LIMIT, recommendedMax } from './games.js';
import { FIVE_BALL_MAX_PLAYERS } from './games/fiveball.js';
import { STRAIGHTPOOL_MAX_PLAYERS } from './games/straightpool.js';
import { CAROM_MAX_PLAYERS } from './games/carom.js';
import { CASIN_MAX_PLAYERS } from './games/casin.js';
import { SNOOKER_MAX_PLAYERS } from './games/snooker.js';
import { KILLER_MAX_PLAYERS } from './games/killer.js';
import { CHICAGO_MAX_PLAYERS } from './games/chicago.js';
import { CT_MAX_PLAYERS, CT_TOTAL_BALLS } from './games/cutthroat.js';
import { WINNER_GAMES } from './pages/winnerGames.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

describe('registre des jeux', () => {
  it('ids uniques', () => {
    const ids = GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(GAMES.map((g) => [g.id, g]))(
    '%s : catégorie, tables, joueurs, route, icône, règles',
    (id, g) => {
      expect(CATEGORIES.map((c) => c.id)).toContain(g.category);
      for (const t of g.tableTypes) expect(TABLE_TYPES.map((x) => x.id)).toContain(t);
      expect(g.minPlayers).toBeGreaterThanOrEqual(1);
      expect(g.maxPlayers).toBeGreaterThanOrEqual(g.minPlayers);
      expect(existsSync(`${root}src/routes/(games)/${id}/+page.svelte`)).toBe(true);
      expect(existsSync(`${root}static/${g.icon}`)).toBe(true);
      expect(existsSync(`${root}static/rules/fr/${id}.md`)).toBe(true);
      expect(existsSync(`${root}static/rules/en/${id}.md`)).toBe(true);
    }
  );

  it('maximum recommandé (filtre) ≤ limite technique (choix du nombre)', () => {
    const limits = {
      fiveball: FIVE_BALL_MAX_PLAYERS,
      straightpool: STRAIGHTPOOL_MAX_PLAYERS,
      carom: CAROM_MAX_PLAYERS,
      casin: CASIN_MAX_PLAYERS,
      snooker: SNOOKER_MAX_PLAYERS,
      killer: KILLER_MAX_PLAYERS,
      cutthroat: CT_MAX_PLAYERS,
      chicago: CHICAGO_MAX_PLAYERS,
      ...Object.fromEntries(Object.values(WINNER_GAMES).map((c) => [c.id, c.maxPlayers]))
    };
    for (const [id, limit] of Object.entries(limits)) {
      expect(recommendedMax(id), id).toBeLessThanOrEqual(limit);
      expect(limit, id).toBeLessThanOrEqual(PLAYER_LIMIT);
    }
    // 15, comme les billes d'un triangle : c'est aussi la limite du Cutthroat
    // (au moins une bille par joueur)
    expect(PLAYER_LIMIT).toBe(15);
    expect(CT_MAX_PLAYERS).toBe(CT_TOTAL_BALLS);
    expect(CT_MAX_PLAYERS).toBe(PLAYER_LIMIT);
    expect(FIVE_BALL_MAX_PLAYERS).toBe(PLAYER_LIMIT);
    expect(recommendedMax('inconnu')).toBe(Infinity);
  });
});
