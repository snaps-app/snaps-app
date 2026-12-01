import { api } from './client';

export type AdoState = 'idle' | 'syncing' | 'error';
export interface AdoConfig {
  organization: string;
  ado_project: string;
  process_template: 'scrum' | 'agile';
  sync_status: AdoState;
  last_sync_at: string | null;
}

export interface AdoConnection {
  organization: string;
  ado_project: string;
  ado_pat?: string;
}

export interface AdoBoardLink {
  id: string;
  board_id: string;
  area_path: string;
  ado_team?: string | null;
  card_work_item_type: 'Product Backlog Item' | 'User Story';
  column_state_map: Record<string, string>;
}

export interface AdoFeature {
  id: string;
  epic_id: string;
  name: string;
}

export interface ProjectWorkTypes {
  feature: boolean;
  board: boolean;
  card_types: { key: string; label: string; color: string }[];
}

export interface WorkTypesStatus extends ProjectWorkTypes {
  default_card_types: string[];
  usage: { feature: number; board: number; card_types: Record<string, number> };
}

export interface AdoSyncStatus {
  sync_status: AdoState;
  last_sync_at: string | null;
  sync_failed_count: number;
  items: { id: string; entity_type: string; snaps_id: string | null; board_id: string | null; ado_url: string | null;
    operation: string; state: 'failed' | 'needs_board' | 'needs_epic'; category: string | null }[];
  log: { id: string; direction: string; operation: string; entity_type: string;
    result: string; created_at: string }[];
}

export const DEFAULT_CARD_TYPES = ['feature', 'bug', 'support', 'tech-debt', 'refactor', 'chore'];

export const adoPath = (project: string) => `/projects/${project}/ado-config`;
const linksPath = (project: string) => `/projects/${project}/ado-board-links`;
const typesPath = (project: string) => `/projects/${project}/work-types`;

export const getAdoConfig = async (id: string) => {
  const { data } = await api.get<AdoConfig>(adoPath(id));
  if (!data?.organization || !data.ado_project || !['scrum', 'agile'].includes(data.process_template)) {
    throw new Error('Invalid Azure DevOps configuration response.');
  }
  return data;
};
export const saveAdoConfig = async (id: string, data: AdoConnection) =>
  (await api.post<AdoConfig>(adoPath(id), data)).data;
export const testAdoConfig = async (id: string, data: AdoConnection) =>
  (await api.post<{ ok: boolean; category?: string }>(`${adoPath(id)}/test`, data)).data;
export const disconnectAdo = (id: string) => api.delete(adoPath(id));
export const runAdoSync = (id: string) => api.post(`${adoPath(id)}/sync`);
export const getAdoStatus = async (id: string) =>
  (await api.get<AdoSyncStatus>(`${adoPath(id)}/status`)).data;
export const getAdoAreas = async (id: string) =>
  (await api.get<{ area_paths: string[]; teams: string[] }>(`${adoPath(id)}/areas`)).data;
export const getAdoLinks = async (id: string) => {
  const { data } = await api.get<AdoBoardLink[]>(linksPath(id));
  return Array.isArray(data) ? data : [];
};
export const saveAdoLink = (id: string, data: Omit<AdoBoardLink, 'id'>, linkId?: string) =>
  linkId ? api.patch(`${linksPath(id)}/${linkId}`, data) : api.post(linksPath(id), data);
export const deleteAdoLink = (id: string, linkId: string) => api.delete(`${linksPath(id)}/${linkId}`);
/** Estados (System.State) do tipo de work item, lidos do ADO pela API (SNA-RD-234a). */
export const getAdoStates = async (id: string, workItemType: AdoBoardLink['card_work_item_type']) => {
  const { data } = await api.get<string[]>(`${adoPath(id)}/work-item-states`,
    { params: { work_item_type: workItemType } });
  return Array.isArray(data) ? data : [];
};
export const getWorkTypes = async (id: string) => {
  const { data } = await api.get<WorkTypesStatus>(typesPath(id));
  if (!Array.isArray(data?.card_types) || !data.usage) {
    throw new Error('Invalid project work types response.');
  }
  return data;
};
export const saveWorkTypes = async (id: string, data: ProjectWorkTypes) =>
  (await api.put<WorkTypesStatus>(typesPath(id), data)).data;
export const getAdoFeatures = async (id: string) => {
  const { data } = await api.get<AdoFeature[]>(`/projects/${id}/features`);
  return Array.isArray(data) ? data : [];
};
export const getAdoWorkItem = async (id: string, card: string) =>
  (await api.get<{ ado_url: string }>(`${adoPath(id)}/cards/${card}/work-item`)).data;

export function adoError(error: unknown, fallback: string) {
  const detail = (error as { response?: { data?: { detail?: unknown } } } | undefined)
    ?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (detail && typeof detail === 'object' && 'message' in detail && typeof detail.message === 'string') {
    const category = 'category' in detail && typeof detail.category === 'string' ? detail.category : '';
    return category ? `${detail.message} (${category})` : detail.message;
  }
  return fallback;
}
