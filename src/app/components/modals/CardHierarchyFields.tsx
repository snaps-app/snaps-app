import type { AdoFeature, ProjectWorkTypes } from '@/services/ado';
import type { HierarquiaDoCard } from '@/app/components/board/hierarchy';

interface CardHierarchyFieldsProps {
  workTypes?: Pick<ProjectWorkTypes, 'feature' | 'board'>;
  hierarchy: HierarquiaDoCard;
  epicId?: string;
  features: AdoFeature[];
  featureId: string;
  setFeatureId: (id: string) => void;
  setAdoBoardId: (id: string) => void;
  workItemUrl?: string;
  readOnly?: boolean;
}

/** Feature e Board ADO no modal do card (SNA-RD-233), com a trava do SNA-RD-234. */
export function CardHierarchyFields({
  workTypes, hierarchy, epicId, features, featureId, setFeatureId, setAdoBoardId, workItemUrl, readOnly,
}: CardHierarchyFieldsProps) {
  return <>
    {hierarchy.wrongEpic && <p role="alert" className="text-sm" style={{ color: 'var(--snaps-accent-orange)' }}>
      This epic belongs to another Snaps board. Pick an epic from this board to save.
    </p>}
    {workTypes?.feature && <label className="block text-sm">Feature
      <select className="mt-1 block w-full rounded p-2" value={featureId} disabled={readOnly || !epicId}
        style={{ background: 'var(--snaps-surface)' }}
        onChange={event => setFeatureId(event.target.value)}>
        <option value="">No Feature</option>
        {features.filter(item => item.epic_id === epicId).map(item =>
          <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {workTypes?.board && <label className="block text-sm">Board
      <select className="mt-1 block w-full rounded p-2" value={hierarchy.resolvedLink}
        style={{ background: 'var(--snaps-surface)' }}
        disabled={readOnly || hierarchy.lockedByEpic} onChange={event => setAdoBoardId(event.target.value)}>
        <option value="">No Azure DevOps board</option>
        {hierarchy.boardLinks.map(link => <option key={link.id} value={link.id}>{link.area_path}</option>)}
        {hierarchy.lockedByEpic && hierarchy.resolvedLink &&
          !hierarchy.boardLinks.some(link => link.id === hierarchy.resolvedLink) &&
          <option value={hierarchy.resolvedLink}>Epic board</option>}
      </select>
      {hierarchy.lockedByEpic && <span className="mt-1 block text-xs" style={{ color: 'var(--snaps-text-secondary)' }}>
        Defined by the epic.
      </span>}
    </label>}
    {hierarchy.needsBoard && <p role="status" className="text-xs" style={{ color: 'var(--snaps-accent-orange)' }}>
      This card will not sync to Azure DevOps until it has a board.
    </p>}
    {workItemUrl && <a className="text-sm underline" href={workItemUrl} rel="noreferrer" target="_blank">
      Open Azure DevOps work item
    </a>}
  </>;
}
