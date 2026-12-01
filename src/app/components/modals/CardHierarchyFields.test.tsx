import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardHierarchyFields } from './CardHierarchyFields';
import { CardModalHeader } from './CardModalHeader';
import { BoardCard } from '@/app/components/shared/board-card';
import { hierarquiaDoCard } from '@/app/components/board/hierarchy';
import type { AdoBoardLink } from '@/services/ado';
import type { Card, Epic } from '@/services/types';

afterEach(cleanup);

const link = (id: string, board_id: string): AdoBoardLink => ({
  id, board_id, area_path: `Proj\\${id}`, card_work_item_type: 'Product Backlog Item', column_state_map: {},
});
const epics = [
  { id: 'EA', project_id: 'p', name: 'A', color: 'blue', board_id: 'A', ado_board_link_id: 'X' },
  { id: 'EB', project_id: 'p', name: 'B', color: 'red', board_id: 'B', ado_board_link_id: null },
] as Epic[];
const features = [{ id: 'F1', epic_id: 'EA', name: 'Login' }, { id: 'F2', epic_id: 'EB', name: 'Outra' }];

function renderFields(props: { epicId?: string; links?: AdoBoardLink[]; feature?: boolean; board?: boolean;
  currentBoard?: string; setAdoBoardId?: (id: string) => void }) {
  const hierarchy = hierarquiaDoCard({
    epicId: props.epicId, epics, links: props.links ?? [link('X', 'A'), link('Y', 'A')],
    currentBoard: props.currentBoard ?? 'A',
  });
  return render(<CardHierarchyFields workTypes={{ feature: props.feature ?? true, board: props.board ?? true }}
    hierarchy={hierarchy} epicId={props.epicId} features={features} featureId="" setFeatureId={vi.fn()}
    setAdoBoardId={props.setAdoBoardId ?? vi.fn()} />);
}

describe('CardHierarchyFields (SNA-RD-233)', () => {
  it('Feature lista só as features do épico do card', () => {
    renderFields({ epicId: 'EA' });
    const select = screen.getByRole('combobox', { name: /feature/i });
    expect([...select.querySelectorAll('option')].map(o => o.textContent)).toEqual(['No Feature', 'Login']);
  });

  it('card com épico mostra o board ADO do épico somente leitura', () => {
    renderFields({ epicId: 'EA' });
    const board = screen.getByRole('combobox', { name: /board/i });
    expect(board).toBeDisabled();
    expect(board).toHaveValue('X');
    expect(screen.getByText('Defined by the epic.')).toBeVisible();
  });

  it('card sem épico escolhe entre os vínculos do seu board e avisa enquanto não escolhe', async () => {
    const escolher = vi.fn();
    renderFields({ setAdoBoardId: escolher });
    const board = screen.getByRole('combobox', { name: /board/i });
    expect([...board.querySelectorAll('option')].map(o => o.textContent))
      .toEqual(['No Azure DevOps board', 'Proj\\X', 'Proj\\Y']);
    expect(screen.getByRole('status')).toHaveTextContent(/will not sync/i);
    await userEvent.setup().selectOptions(board, 'Y');
    expect(escolher).toHaveBeenCalledWith('Y');
  });

  it('vínculo único vem pré-selecionado', () => {
    renderFields({ links: [link('Z', 'B')], currentBoard: 'B' });
    expect(screen.getByRole('combobox', { name: /board/i })).toHaveValue('Z');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('épico de outro board mostra o motivo', () => {
    renderFields({ epicId: 'EB' });
    expect(screen.getByRole('alert')).toHaveTextContent(/another Snaps board/i);
  });

  it('sem os work types, nem Feature nem Board aparecem', () => {
    renderFields({ epicId: 'EA', feature: false, board: false });
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('tipos de card próprios (SNA-RD-233b)', () => {
  const spike = [{ key: 'spike', label: 'Spike', color: 'teal' }];

  it('aparecem no seletor de tipo do modal; tipo removido fica só para leitura', () => {
    const { rerender } = render(<CardModalHeader title="t" setTitle={vi.fn()} status="todo" setStatus={vi.fn()}
      priority="Medium" setPriority={vi.fn()} cardType="spike" setCardType={vi.fn()} customTypes={spike}
      safeColumns={[{ id: 'todo', title: 'To Do' }]} onClose={vi.fn()} />);
    expect(screen.getByRole('option', { name: 'Spike' })).toBeInTheDocument();
    rerender(<CardModalHeader title="t" setTitle={vi.fn()} status="todo" setStatus={vi.fn()}
      priority="Medium" setPriority={vi.fn()} cardType="spike" setCardType={vi.fn()} customTypes={[]}
      safeColumns={[{ id: 'todo', title: 'To Do' }]} onClose={vi.fn()} />);
    expect(screen.getByRole('option', { name: 'spike (removed)' })).toBeDisabled();
  });

  it('aparecem no badge do board-card com a cor do token --snaps-accent-*', () => {
    const card = { id: 'c', board_id: 'A', title: 'Investigar', description: '', status: 'todo',
      priority: 'Medium', card_type: 'spike' } as Card;
    render(<BoardCard card={card} customTypes={spike} />);
    const badge = screen.getByText('Spike');
    expect(badge.closest('[data-type-color]')?.getAttribute('data-type-color')).toContain('--snaps-accent-teal');
  });
});
