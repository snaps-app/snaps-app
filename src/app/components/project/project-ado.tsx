import { useEffect, useState } from 'react';
import { Link2, RefreshCw } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { getBoard, getProjectBoards } from '@/services/boards';
import type { Board } from '@/services/types';
import * as ado from '@/services/ado';

const field = 'mt-1 block w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm';
const emptyConnection = { organization: '', ado_project: '' };
const stateLabels = { failed: 'Failed', needs_board: 'Needs board', needs_epic: 'Needs epic' };

export function ProjectAdoPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const [config, setConfig] = useState<ado.AdoConfig>();
  const [status, setStatus] = useState<ado.AdoSyncStatus>();
  const [form, setForm] = useState<ado.AdoConnection>(emptyConnection);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const connected = Boolean(config);

  useEffect(() => {
    let active = true;
    setConfig(undefined);
    setStatus(undefined);
    setForm(emptyConnection);
    ado.getAdoConfig(projectId).then(value => {
      if (!active) return;
      setConfig(value);
      setForm({ organization: value.organization, ado_project: value.ado_project });
    }).catch(error => {
      if (active && error?.response?.status !== 404) {
        setFailed(true);
        setMessage('Could not load Azure DevOps settings.');
      }
    });
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    if (!connected) return;
    let active = true;
    const refresh = () => ado.getAdoStatus(projectId)
      .then(value => { if (active) setStatus(value); }).catch(() => undefined);
    void refresh();
    const timer = window.setInterval(refresh, 3500);
    return () => { active = false; window.clearInterval(timer); };
  }, [connected, projectId]);

  async function perform(action: () => Promise<string>) {
    setMessage('');
    setFailed(false);
    setBusy(true);
    try {
      setMessage(await action());
    } catch (error) {
      setFailed(true);
      setMessage(ado.adoError(error, 'Azure DevOps request failed.'));
    } finally {
      setBusy(false);
    }
  }

  const phase = status?.sync_status ?? config?.sync_status;
  const date = status?.last_sync_at ?? config?.last_sync_at;
  const complete = form.organization.trim() && form.ado_project.trim() && (connected || form.ado_pat);
  return <section className="mt-8 space-y-5 rounded-2xl border border-white/10 bg-white/[.03] p-6">
    <div className="flex items-center gap-3">
      <div className="rounded-lg bg-white/10 p-2"><Link2 className="h-5 w-5" /></div>
      <div><h3 className="font-semibold">Azure DevOps Integration</h3>
        {config && <p className="text-xs text-slate-300">Connected · {config.process_template === 'scrum' ? 'Scrum' : 'Agile'}</p>}
      </div>
    </div>
    <fieldset className="grid gap-4 sm:grid-cols-2" disabled={!canManage || busy}>
      <label className="text-sm">Organization<input className={field} value={form.organization}
        onChange={e => setForm({ ...form, organization: e.target.value })} /></label>
      <label className="text-sm">Azure DevOps project<input className={field} value={form.ado_project}
        onChange={e => setForm({ ...form, ado_project: e.target.value })} /></label>
      {canManage && <label className="text-sm sm:col-span-2">Personal access token
        <input className={field} type="password" autoComplete="new-password" value={form.ado_pat || ''}
          onChange={e => setForm({ ...form, ado_pat: e.target.value || undefined })} />
        <span className="mt-1 block text-xs text-slate-300">Required scope: Work Items (Read &amp; Write).</span>
      </label>}
    </fieldset>
    {canManage && <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !complete} onClick={() => void perform(async () => {
        const result = await ado.testAdoConfig(projectId, form);
        if (!result.ok) { setFailed(true); return `Connection failed (${result.category || 'unknown'}).`; }
        return 'Connection succeeded.';
      })}>Test connection</Button>
      <Button disabled={busy || !complete} onClick={() => void perform(async () => {
        setConfig(await ado.saveAdoConfig(projectId, form));
        setForm({ ...form, ado_pat: undefined });
        return 'Azure DevOps settings saved.';
      })}>Save Azure DevOps settings</Button>
      {connected && <Button variant="outline" disabled={busy || phase === 'syncing'} onClick={() => void perform(async () => {
        await ado.runAdoSync(projectId);
        setStatus(previous => ({
          sync_status: 'syncing', last_sync_at: previous?.last_sync_at ?? null,
          sync_failed_count: previous?.sync_failed_count ?? 0,
          items: previous?.items ?? [], log: previous?.log ?? [],
        }));
        return 'Sync requested.';
      })}>Sync Now</Button>}
      {connected && <Button variant="outline" disabled={busy} onClick={() => {
        if (window.confirm('Disconnect Azure DevOps from this project?')) void perform(async () => {
          await ado.disconnectAdo(projectId);
          setConfig(undefined); setStatus(undefined); setForm(emptyConnection);
          return 'Azure DevOps disconnected.';
        });
      }}>Disconnect</Button>}
    </div>}
    {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'text-sm text-red-400' : 'text-sm'}>{message}</p>}
    {config && <>
      <div className="space-y-3 text-sm">
        <p className="flex items-center gap-2">
          {phase === 'syncing' && <RefreshCw className="h-4 w-4 animate-spin" />}
          {phase === 'error' ? `Sync error · ${status?.sync_failed_count ?? 0} failed` : phase === 'syncing' ? 'Syncing' : 'Sync OK'}
          {date && <span className="text-slate-300">Last sync {new Date(date).toLocaleString()}</span>}
        </p>
        {status && status.items.length > 0 && <ul className="space-y-2">
          {status.items.map(item => <li key={item.id} className="flex flex-wrap gap-x-3 rounded-md bg-black/20 p-2">
            <span>{stateLabels[item.state]} · {item.entity_type} · {item.operation}{item.category && ` · ${item.category}`}</span>
            {item.entity_type === 'card' && item.snaps_id && item.board_id &&
              <a className="underline" href={`/project/${projectId}/board/${item.board_id}?card=${item.snaps_id}`}>Snaps card</a>}
            {item.ado_url && <a className="underline" href={item.ado_url} target="_blank" rel="noreferrer">Work item</a>}
          </li>)}
        </ul>}
        {status && status.log.length > 0 && <details><summary>Recent operations</summary>
          <ul className="mt-2 space-y-1">{status.log.map(entry => <li key={entry.id}>
            {new Date(entry.created_at).toLocaleString()} · {entry.direction === 'snaps_to_ado' ? 'Snaps → ADO' : 'ADO → Snaps'}
            {' · '}{entry.operation} {entry.entity_type} · {entry.result}
          </li>)}</ul>
        </details>}
      </div>
      <BoardLinks projectId={projectId} process={config.process_template} canManage={canManage} />
    </>}
  </section>;
}

function BoardLinks({ projectId, process, canManage }: {
  projectId: string; process: ado.AdoConfig['process_template']; canManage: boolean;
}) {
  const empty = (): Omit<ado.AdoBoardLink, 'id'> => ({
    board_id: '', area_path: '', ado_team: '',
    card_work_item_type: process === 'agile' ? 'User Story' : 'Product Backlog Item',
    column_state_map: {},
  });
  const [links, setLinks] = useState<ado.AdoBoardLink[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [areas, setAreas] = useState({ area_paths: [] as string[], teams: [] as string[] });
  const [draft, setDraft] = useState(empty);
  const [edit, setEdit] = useState<string>();
  const [columns, setColumns] = useState<Board['columns']>();
  const [states, setStates] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([ado.getAdoLinks(projectId), getProjectBoards(projectId)]).then(([next, options]) => {
      if (active) { setLinks(next); setBoards(options); }
    }).catch(() => { if (active) setMessage('Could not load board links.'); });
    if (canManage) ado.getAdoAreas(projectId).then(value => {
      if (active) setAreas(value);
    }).catch(() => { if (active) setMessage('Could not load Azure DevOps Area Paths.'); });
    return () => { active = false; };
  }, [projectId, canManage]);

  useEffect(() => {
    let active = true;
    setColumns(undefined);
    if (draft.board_id) getBoard(draft.board_id).then(board => {
      if (active) setColumns(board.columns ?? []);
    }).catch(() => { if (active) setMessage('Could not load board columns.'); });
    return () => { active = false; };
  }, [draft.board_id]);

  useEffect(() => {
    let active = true;
    setStates([]);
    if (canManage && draft.card_work_item_type) ado.getAdoStates(projectId, draft.card_work_item_type)
      .then(value => { if (active) setStates(value); })
      .catch(() => { if (active) setStates([]); });
    return () => { active = false; };
  }, [projectId, canManage, draft.card_work_item_type]);

  async function change(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setLinks(await ado.getAdoLinks(projectId));
      setEdit(undefined); setDraft(empty());
    } catch (error) {
      setMessage(ado.adoError(error, 'Could not update board links.'));
    } finally { setBusy(false); }
  }

  const incomplete = columns?.find(column => !draft.column_state_map[column.id]?.trim());
  return <div className="space-y-3 border-t border-white/10 pt-4">
    <h4 className="font-semibold">Board links</h4>
    <ul className="space-y-2 text-sm">{links.map(link => <li key={link.id} className="flex flex-wrap items-center gap-2">
      <span>{boards.find(board => board.id === link.board_id)?.name ?? link.board_id} ↔ {link.area_path}</span>
      {canManage && <>
        <Button variant="outline" size="sm" onClick={() => { setEdit(link.id); setDraft(link); }}>Edit</Button>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void change(() => ado.deleteAdoLink(projectId, link.id))}>Remove</Button>
      </>}
    </li>)}</ul>
    {canManage && <form className="space-y-3 text-sm" onSubmit={event => {
      event.preventDefault();
      if (!incomplete) void change(() => ado.saveAdoLink(projectId, draft, edit));
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Snaps board<select className={field} disabled={Boolean(edit)} value={draft.board_id} onChange={e =>
          setDraft({ ...draft, board_id: e.target.value, column_state_map: {} })}>
          <option value="">Select board</option>
          {boards.map(board => <option key={board.id} value={board.id}>{board.name}</option>)}
        </select></label>
        <label>ADO Area Path<select className={field} value={draft.area_path} onChange={e => setDraft({ ...draft, area_path: e.target.value })}>
          <option value="">Select an area</option>
          {[...new Set([...areas.area_paths, ...(draft.area_path ? [draft.area_path] : [])])].map(area => <option key={area}>{area}</option>)}
        </select></label>
        <label>ADO team<select className={field} value={draft.ado_team || ''} onChange={e => setDraft({ ...draft, ado_team: e.target.value })}>
          <option value="">No team selected</option>{areas.teams.map(team => <option key={team}>{team}</option>)}
        </select></label>
        <label>Card work item type<select className={field} value={draft.card_work_item_type}
          onChange={e => setDraft({ ...draft, card_work_item_type: e.target.value as ado.AdoBoardLink['card_work_item_type'] })}>
          <option>Product Backlog Item</option><option>User Story</option>
        </select></label>
      </div>
      {columns?.map(column => <label className="block" key={column.id}>{column.title} → Azure DevOps state
        {states.length > 0
          ? <select className={field} value={draft.column_state_map[column.id] || ''}
              onChange={e => setDraft({ ...draft, column_state_map: { ...draft.column_state_map, [column.id]: e.target.value } })}>
              <option value="">Select a state</option>
              {states.map(state => <option key={state}>{state}</option>)}
            </select>
          : <input className={field} value={draft.column_state_map[column.id] || ''}
              onChange={e => setDraft({ ...draft, column_state_map: { ...draft.column_state_map, [column.id]: e.target.value } })} />}
      </label>)}
      {incomplete && <p className="text-amber-300">Map an Azure DevOps state for {incomplete.title}.</p>}
      <Button type="submit" disabled={busy || !draft.board_id || !draft.area_path || !columns || Boolean(incomplete)}>
        {edit ? 'Save board link' : 'Add board link'}
      </Button>
      {edit && <Button className="ml-2" type="button" variant="outline" onClick={() => { setEdit(undefined); setDraft(empty()); }}>Cancel</Button>}
    </form>}
    {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
  </div>;
}
