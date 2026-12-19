// Garde-fous sur le registre des jeux : chaque jeu doit avoir sa route et ses règles.
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAMES, CATEGORIES, TABLE_TYPES } from './games.js';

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
});
