import { createEpic, deleteEpic, updateEpic, type EpicChildrenAction } from '@/services/epics';
import { createSprint, deleteSprint, updateSprint } from '@/services/sprints';
import type { Epic, EpicCreate, Sprint } from '@/services/types';

export function useBoardModals(projectId: string | undefined, epics: Epic[], setEpics: React.Dispatch<React.SetStateAction<Epic[]>>, sprints: Sprint[], setSprints: React.Dispatch<React.SetStateAction<Sprint[]>>) {
  
  type Assignment = Pick<EpicCreate, 'board_id' | 'ado_board_link_id'>;
  const handleCreateEpic = async (name: string, color: string, assignment: Assignment = {}) => {
    if (!projectId) return;
    const newEpic = await createEpic(projectId, { project_id: projectId, name, color, ...assignment });
    setEpics(prev => [...prev, newEpic]);
  };

  const handleUpdateEpic = async (id: string, name: string, color: string, assignment: Assignment = {}) => {
    const updated = await updateEpic(id, { name, color, ...assignment });
    setEpics(prev => prev.map(e => e.id === id ? updated : e));
  };

  const handleDeleteEpic = async (id: string, action?: EpicChildrenAction, target?: string) => {
    await deleteEpic(id, action, target);
    setEpics(prev => prev.filter(e => e.id !== id));
  };

  const handleCreateSprint = async (name: string, tag: string, objective: string) => {
    if (!projectId) return;
    try {
      const newSprint = await createSprint(projectId, { name, tag, objective });
      setSprints(prev => [...prev, newSprint]);
    } catch (error) { console.error('Failed to create sprint:', error); }
  };

  const handleUpdateSprint = async (id: string, name: string, tag: string, objective: string) => {
    try {
      const updated = await updateSprint(id, { name, tag, objective });
      setSprints(prev => prev.map(s => s.id === id ? updated : s));
    } catch (error) { console.error('Failed to update sprint:', error); }
  };

  const handleDeleteSprint = async (id: string) => {
    if (!confirm('Are you sure?')) return;
    try {
      await deleteSprint(id);
      setSprints(prev => prev.filter(s => s.id !== id));
    } catch (error) { console.error('Failed to delete sprint:', error); }
  };

  return {
    handleCreateEpic, handleUpdateEpic, handleDeleteEpic,
    handleCreateSprint, handleUpdateSprint, handleDeleteSprint
  };
}
