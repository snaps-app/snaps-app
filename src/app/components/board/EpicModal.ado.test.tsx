import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EpicModal } from './EpicModal';
import type { AdoBoardLink } from '@/services/ado';
import type { Board, Epic } from '@/services/types';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const boards = [{ id: 'A', name: 'Roadmap' }, { id: 'B', name: 'Suporte' }] as Board[];
const adoLinks: AdoBoardLink[] = [
  { id: 'AX', board_id: 'A', area_path: 'Proj\\X', card_work_item_type: 'Product Backlog Item', column_state_map: {} },
  { id: 'AY', board_id: 'A', area_path: 'Proj\\Y', card_work_item_type: 'Product Backlog Item', column_state_map: {} },
  { id: 'BX', board_id: 'B', area_path: 'Proj\\X', card_work_item_type: 'Product Backlog Item', column_state_map: {} },
];
const epics = [
  { id: 'E1', project_id: 'p', name: 'Checkout', color: 'blue', board_id: 'A', ado_board_link_id: 'AX' },
  { id: 'E2', project_id: 'p', name: 'Pagamentos', color: 'red', board_id: 'A', ado_board_link_id: 'AY' },
] as Epic[];

function renderModal(overrides: Partial<Parameters<typeof EpicModal>[0]> = {}) {
  const props: Parameters<typeof EpicModal>[0] = {
    isOpen: true, onClose: vi.fn(), epics, boards, adoLinks, boardId: 'A', adoBoardId: '',
    setBoardId: vi.fn(), setAdoBoardId: vi.fn(), editingEpicId: null, epicNameInput: 'Novo',
    epicColorInput: 'blue', isCreatingEpic: true, isCreatingEpicUtils: false,
    setEpicNameInput: vi.fn(), setEpicColorInput: vi.fn(), handleCreateEpic: vi.fn(),
    handleUpdateEpic: vi.fn(), handleDeleteEpic: vi.fn(), startEditingEpic: vi.fn(),
    startCreatingEpic: vi.fn(), setIsCreatingEpic: vi.fn(), setEditingEpicId: vi.fn(), ...overrides,
  };
  render(<EpicModal {...props} />);
  return props;
}

describe('EpicModal com Azure DevOps (SNA-RD-233c, 235b)', () => {
  it('define o board do Snaps e o board ADO, listando só os vínculos daquele board', async () => {
    const props = renderModal();
    const ado = screen.getByRole('combobox', { name: /ADO board/i });
    expect([...ado.querySelectorAll('option')].map(o => o.textContent))
      .toEqual(['Select an ADO board', 'Proj\\X', 'Proj\\Y']);
    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: /Snaps board/i }), 'B');
    expect(props.setBoardId).toHaveBeenCalledWith('B');
  });

  it('apagar épico com filhos pede a decisão e envia a opção escolhida', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const handleDeleteEpic = vi.fn()
      .mockRejectedValueOnce({ response: { data: { detail: { children_count: 4 } } } })
      .mockResolvedValueOnce(undefined);
    renderModal({ isCreatingEpic: false, editingEpicId: 'E1', epicNameInput: 'Checkout', handleDeleteEpic });
    const user = userEvent.setup();
    await user.click(screen.getByTitle('Delete Epic'));
    const dialog = await screen.findByRole('dialog', { name: /children/i });
    expect(dialog).toHaveTextContent('Checkout has 4 children.');
    expect([...dialog.querySelectorAll('option')].map(o => o.textContent))
      .toEqual(['Select another epic', 'Pagamentos']);
    await user.click(screen.getByRole('button', { name: 'Leave without epic' }));
    expect(handleDeleteEpic).toHaveBeenLastCalledWith('E1', 'detach', undefined);
  });
});
