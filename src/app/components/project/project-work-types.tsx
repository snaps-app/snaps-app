import { useEffect, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { DEFAULT_CARD_TYPES, adoError, getWorkTypes, saveWorkTypes,
  type ProjectWorkTypes, type WorkTypesStatus } from '@/services/ado';

const COLORS = ['slate', 'blue', 'teal', 'green', 'yellow', 'orange', 'red', 'purple'];

export function ProjectWorkTypesPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const [data, setData] = useState<WorkTypesStatus>();
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('teal');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    setData(undefined);
    getWorkTypes(projectId).then(value => { if (current) setData(value); })
      .catch(() => { if (current) setMessage('Could not load work types.'); });
    return () => { current = false; };
  }, [projectId]);

  async function save(patch: Partial<ProjectWorkTypes>) {
    if (!data || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await saveWorkTypes(projectId, {
        feature: data.feature, board: data.board, card_types: data.card_types, ...patch,
      });
      setData(result);
      return true;
    } catch (error) {
      setMessage(adoError(error, 'Could not save work types.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="py-6 text-sm">{message || 'Loading work types…'}</p>;
  return (
    <section className="mt-6 space-y-5 rounded-2xl border border-white/10 bg-white/[.03] p-6">
      <h2 className="font-semibold">Work hierarchy</h2>
      <p className="text-sm">Epic → {data.feature && 'Feature → '}Card → Task</p>
      <fieldset disabled={!canManage || busy} className="flex flex-wrap gap-4 text-sm">
        <label><input type="checkbox" checked={data.feature} onChange={(e) => {
          const feature = e.target.checked;
          if (feature || !data.usage.feature || window.confirm(`${data.usage.feature} cards use Feature. Their values will be kept. Remove Feature?`)) {
            void save({ feature });
          }
        }} /> Feature</label>
        <label><input type="checkbox" checked={data.board} onChange={(e) => {
          const board = e.target.checked;
          if (board || !data.usage.board || window.confirm(`${data.usage.board} cards use Board. Their values will be kept. Remove Board?`)) {
            void save({ board });
          }
        }} /> Board</label>
      </fieldset>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Card types</h3>
        <ul className="flex flex-wrap gap-2 text-sm">
          {DEFAULT_CARD_TYPES.map(type => <li key={type} className="rounded-lg bg-white/5 px-3 py-1">{type}</li>)}
          {data.card_types.map(type => <li key={type.key} className="rounded-lg border border-white/10 px-3 py-1">
            <span style={{ color: `var(--snaps-accent-${type.color})` }}>{type.label}</span>
            {canManage && <button className="ml-2" disabled={busy} aria-label={`Remove ${type.label}`} onClick={() => {
              const count = data.usage.card_types[type.key] || 0;
              if (!count || window.confirm(`${count} cards use ${type.label}. Their values will be kept. Remove this type?`)) {
                void save({ card_types: data.card_types.filter(item => item.key !== type.key) });
              }
            }}>×</button>}
          </li>)}
        </ul>
      </div>
      {canManage && <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
        e.preventDefault();
        const key = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (await save({ card_types: [...data.card_types, { key, label: label.trim(), color }] })) setLabel('');
      }}>
        <label className="text-sm">Type name<input className="mt-1 block rounded border border-white/10 bg-black/30 p-2"
          value={label} onChange={e => setLabel(e.target.value)} required maxLength={80} /></label>
        <label className="text-sm">Color<select className="mt-1 block rounded border border-white/10 bg-black/30 p-2"
          value={color} onChange={e => setColor(e.target.value)}>
          {COLORS.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <Button type="submit" disabled={busy || !label.trim()}>Add card type</Button>
      </form>}
      {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
    </section>
  );
}
