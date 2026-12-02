import { describe, expect, it } from 'vitest';
import { boardAdoDoCard, filtrarPorHierarquia, hierarquiaDoCard } from './hierarchy';
import type { AdoBoardLink } from '@/services/ado';
import type { Card, Epic } from '@/services/types';

const link = (id: string, board_id: string): AdoBoardLink => ({
  id, board_id, area_path: `Proj\\${id}`, card_work_item_type: 'Product Backlog Item', column_state_map: {},
});
const epic = (id: string, board_id: string, ado_board_link_id: string | null): Epic =>
  ({ id, project_id: 'p', name: id, color: 'blue', board_id, ado_board_link_id } as Epic);
const card = (id: string, extra: Partial<Card> = {}): Card =>
  ({ id, board_id: 'A', title: id, description: '', status: 'todo', priority: 'Medium', ...extra } as Card);

const X = link('X', 'A');
const Y = link('Y', 'A');
const epics = [epic('E', 'A', 'X'), epic('EB', 'B', null)];

describe('boardAdoDoCard (SNA-RD-234: o épico define o destino)', () => {
  it('card com épico herda o board ADO do épico, mesmo com outro no card', () => {
    expect(boardAdoDoCard({ epic_id: 'E', ado_board_link_id: 'Y' }, epics, [X, Y])).toBe('X');
  });
  it('card sem épico usa o escolhido, ou o vínculo único, ou nenhum', () => {
    expect(boardAdoDoCard({ epic_id: null, ado_board_link_id: 'Y' } as Card, epics, [X, Y])).toBe('Y');
    expect(boardAdoDoCard({ epic_id: null, ado_board_link_id: null } as Card, epics, [X])).toBe('X');
    expect(boardAdoDoCard({ epic_id: null, ado_board_link_id: null } as Card, epics, [X, Y])).toBeNull();
  });
});

describe('filtrarPorHierarquia (SNA-RD-233: filtros no board)', () => {
  const cards = [
    card('c1', { epic_id: 'E', feature_id: 'F1', card_type: 'feature' }),
    card('c2', { epic_id: 'E', feature_id: 'F2', card_type: 'spike' }),
    card('c3', { ado_board_link_id: 'Y', card_type: 'spike' }),
    card('c4', { card_type: 'bug' }),
  ];
  const base = { feature: '', adoBoard: '', cardType: '', epics, boardLinks: [X, Y] };

  it('Feature e Board combinados mostram só os cards que atendem aos dois', () => {
    const ids = filtrarPorHierarquia(cards, {
      ...base, workTypes: { feature: true, board: true }, feature: 'F2', adoBoard: 'X',
    }).map(c => c.id);
    expect(ids).toEqual(['c2']);
  });

  it('Board resolve card com épico pelo épico e card sem épico pelo próprio vínculo', () => {
    const porY = filtrarPorHierarquia(cards, { ...base, workTypes: { feature: false, board: true }, adoBoard: 'Y' });
    expect(porY.map(c => c.id)).toEqual(['c3']);
  });

  it('sem o work type, o filtro de Feature e o de Board não se aplicam', () => {
    const todos = filtrarPorHierarquia(cards, {
      ...base, workTypes: { feature: false, board: false }, feature: 'F1', adoBoard: 'X',
    });
    expect(todos).toHaveLength(4);
  });

  it('filtro de tipo aceita tipo próprio', () => {
    expect(filtrarPorHierarquia(cards, { ...base, cardType: 'spike' }).map(c => c.id)).toEqual(['c2', 'c3']);
  });
});

describe('hierarquiaDoCard (SNA-RD-233: modal do card)', () => {
  it('card com épico: campo travado no board ADO do épico', () => {
    const h = hierarquiaDoCard({ epicId: 'E', epics, links: [X, Y], currentBoard: 'A', adoBoardId: 'Y' });
    expect(h).toMatchObject({ lockedByEpic: true, resolvedLink: 'X', wrongEpic: false, needsBoard: false });
  });
  it('card sem épico num board com vínculo único: vem pré-selecionado', () => {
    const h = hierarquiaDoCard({ epics, links: [link('Z', 'B')], currentBoard: 'B' });
    expect(h).toMatchObject({ lockedByEpic: false, resolvedLink: 'Z', needsBoard: false });
  });
  it('card sem épico, vários vínculos e nenhum escolhido: avisa que não sincroniza', () => {
    const h = hierarquiaDoCard({ epics, links: [X, Y], currentBoard: 'A' });
    expect(h.boardLinks.map(l => l.id)).toEqual(['X', 'Y']);
    expect(h).toMatchObject({ resolvedLink: '', needsBoard: true });
  });
  it('épico de outro board é recusado', () => {
    expect(hierarquiaDoCard({ epicId: 'EB', epics, links: [X], currentBoard: 'A' }).wrongEpic).toBe(true);
  });
});
