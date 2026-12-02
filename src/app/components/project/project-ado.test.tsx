import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectAdoPanel } from './project-ado';
import { ProjectWorkTypesPanel } from './project-work-types';
import * as ado from '@/services/ado';
import { getBoard, getProjectBoards } from '@/services/boards';

vi.mock('@/services/ado', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services/ado')>()),
  getAdoConfig: vi.fn(), getAdoStatus: vi.fn(), getAdoLinks: vi.fn(), getAdoAreas: vi.fn(),
  runAdoSync: vi.fn(), getWorkTypes: vi.fn(), saveWorkTypes: vi.fn(), getAdoStates: vi.fn(), saveAdoLink: vi.fn(),
}));
vi.mock('@/services/boards', () => ({ getProjectBoards: vi.fn(), getBoard: vi.fn() }));

const config: ado.AdoConfig = {
  organization: 'demo', ado_project: 'Example', process_template: 'scrum',
  sync_status: 'idle', last_sync_at: null,
};
const status: ado.AdoSyncStatus = {
  sync_status: 'idle', last_sync_at: null, sync_failed_count: 0, items: [], log: [],
};
const workTypes: ado.WorkTypesStatus = {
  feature: false, board: false, card_types: [], default_card_types: ado.DEFAULT_CARD_TYPES,
  usage: { feature: 0, board: 0, card_types: {} },
};

beforeEach(() => {
  vi.mocked(ado.getAdoConfig).mockResolvedValue(config);
  vi.mocked(ado.getAdoStatus).mockResolvedValue(status);
  vi.mocked(ado.getAdoLinks).mockResolvedValue([]);
  vi.mocked(ado.getAdoAreas).mockResolvedValue({ area_paths: [], teams: [] });
  vi.mocked(getProjectBoards).mockResolvedValue([]);
  vi.mocked(ado.runAdoSync).mockResolvedValue({ status: 202 } as Awaited<ReturnType<typeof ado.runAdoSync>>);
  vi.mocked(ado.getWorkTypes).mockResolvedValue(workTypes);
  vi.mocked(ado.getAdoStates).mockResolvedValue(['New', 'Active', 'Resolved', 'Closed']);
  vi.mocked(ado.saveAdoLink).mockResolvedValue({ status: 201 } as Awaited<ReturnType<typeof ado.saveAdoLink>>);
  vi.mocked(ado.saveWorkTypes).mockImplementation(async (_, changes) => ({ ...workTypes, ...changes }));
});
afterEach(cleanup);

describe('Azure DevOps project settings', () => {
  it('loads a saved connection with an empty PAT, then requests only the ADO sync', async () => {
    const user = userEvent.setup();
    render(<ProjectAdoPanel projectId="p1" canManage />);
    expect(await screen.findByText('Connected · Scrum')).toBeVisible();
    expect(screen.getByLabelText(/personal access token/i)).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Sync Now' }));
    expect(ado.runAdoSync).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('Syncing')).toBeVisible();
  });

  it('shows pending and failed items to viewers without mutation controls', async () => {
    vi.mocked(ado.getAdoStatus).mockResolvedValue({
      ...status, sync_status: 'error', sync_failed_count: 1, items: [
        { id: 'p', entity_type: 'card', snaps_id: null, board_id: null, ado_url: null,
          operation: 'create', state: 'needs_board', category: null },
        { id: 'f', entity_type: 'card', snaps_id: 'c1', board_id: 'b1',
          ado_url: 'https://dev.azure.com/demo/Example/_workitems/edit/10',
          operation: 'update', state: 'failed', category: 'permission' },
      ],
    });
    render(<ProjectAdoPanel projectId="p1" canManage={false} />);
    expect(await screen.findByText(/Needs board/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Snaps card' })).toHaveAttribute('href', '/project/p1/board/b1?card=c1');
    expect(screen.getByRole('link', { name: 'Work item' })).toHaveAttribute('href',
      'https://dev.azure.com/demo/Example/_workitems/edit/10');
    expect(screen.queryByRole('button', { name: /sync now|disconnect|test connection|save/i })).toBeNull();
  });

  it('adds the Spike card type using the project work types endpoint', async () => {
    const user = userEvent.setup();
    render(<ProjectWorkTypesPanel projectId="p1" canManage />);
    await user.type(await screen.findByLabelText('Type name'), 'Spike');
    await user.click(screen.getByRole('button', { name: 'Add card type' }));
    await waitFor(() => expect(ado.saveWorkTypes).toHaveBeenCalledWith('p1', {
      feature: false, board: false, card_types: [{ key: 'spike', label: 'Spike', color: 'teal' }],
    }));
    expect(within(screen.getByRole('list')).getByText('Spike')).toBeVisible();
  });

  it('vínculo N:N: tipo sugerido pelo processo, estados do ADO e coluna sem estado bloqueia (SNA-RD-234)', async () => {
    vi.mocked(ado.getAdoConfig).mockResolvedValue({ ...config, process_template: 'agile' });
    vi.mocked(getProjectBoards).mockResolvedValue([{ id: 'b1', name: 'Roadmap' }] as Awaited<ReturnType<typeof getProjectBoards>>);
    vi.mocked(getBoard).mockResolvedValue({ id: 'b1', name: 'Roadmap', columns: [
      { id: 'todo', title: 'To Do' }, { id: 'done', title: 'Done' }] } as Awaited<ReturnType<typeof getBoard>>);
    vi.mocked(ado.getAdoAreas).mockResolvedValue({ area_paths: ['Proj\X'], teams: ['X'] });
    const user = userEvent.setup();
    render(<ProjectAdoPanel projectId="p1" canManage />);
    await screen.findByRole('option', { name: 'Roadmap' });
    await user.selectOptions(screen.getByRole('combobox', { name: /snaps board/i }), 'b1');
    await user.selectOptions(screen.getByRole('combobox', { name: /ado area path/i }), 'Proj\X');
    expect(screen.getByRole('combobox', { name: /card work item type/i })).toHaveValue('User Story');
    await waitFor(() => expect(ado.getAdoStates).toHaveBeenCalledWith('p1', 'User Story'));
    const todo = await screen.findByRole('combobox', { name: /To Do → Azure DevOps state/i });
    await user.selectOptions(todo, 'New');
    expect(screen.getByText('Map an Azure DevOps state for Done.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add board link' })).toBeDisabled();
    await user.selectOptions(screen.getByRole('combobox', { name: /Done → Azure DevOps state/i }), 'Closed');
    await user.click(screen.getByRole('button', { name: 'Add board link' }));
    expect(ado.saveAdoLink).toHaveBeenCalledWith('p1', expect.objectContaining({
      board_id: 'b1', area_path: 'Proj\X', card_work_item_type: 'User Story',
      column_state_map: { todo: 'New', done: 'Closed' },
    }), undefined);
  });
});
