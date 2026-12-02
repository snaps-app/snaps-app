import type { AdoBoardLink, ProjectWorkTypes } from '@/services/ado';
import type { Card, Epic } from '@/services/types';

/**
 * Regras da hierarquia ADO no app (SNA-RD-233, trava do SNA-RD-234).
 *
 * Funções puras para a tela e os testes usarem a mesma regra: o card com épico
 * herda o board ADO do épico; sem épico, vale o escolhido no card ou o vínculo
 * único do board do Snaps; sem nenhum dos dois, o card não sincroniza.
 */

/** Board ADO efetivo de um card, ou null quando o card não tem destino. */
export function boardAdoDoCard(card: Pick<Card, 'epic_id' | 'ado_board_link_id'>,
  epics: Epic[], boardLinks: AdoBoardLink[]): string | null {
  if (card.epic_id) return epics.find(epic => epic.id === card.epic_id)?.ado_board_link_id ?? null;
  return card.ado_board_link_id || (boardLinks.length === 1 ? boardLinks[0].id : null);
}

export interface FiltrosDeHierarquia {
  workTypes?: Pick<ProjectWorkTypes, 'feature' | 'board'>;
  feature: string;
  adoBoard: string;
  cardType: string;
  epics: Epic[];
  boardLinks: AdoBoardLink[];
}

/** Filtros por Feature, Board ADO e tipo; Feature e Board só valem com o work type. */
export function filtrarPorHierarquia<T extends Card>(cards: T[], filtros: FiltrosDeHierarquia): T[] {
  let result = cards;
  if (filtros.workTypes?.feature && filtros.feature) {
    result = result.filter(card => card.feature_id === filtros.feature);
  }
  if (filtros.workTypes?.board && filtros.adoBoard) {
    result = result.filter(card => boardAdoDoCard(card, filtros.epics, filtros.boardLinks) === filtros.adoBoard);
  }
  if (filtros.cardType) result = result.filter(card => (card.card_type || 'feature') === filtros.cardType);
  return result;
}

export interface HierarquiaDoCard {
  epic?: Epic;
  /** Vínculos ADO do board do Snaps do card. */
  boardLinks: AdoBoardLink[];
  /** O épico está em outro board do Snaps: a API recusaria, a UI não deixa salvar. */
  wrongEpic: boolean;
  /** Board ADO mostrado no campo; '' quando não há destino. */
  resolvedLink: string;
  /** Com épico o campo é somente leitura: o épico define o destino. */
  lockedByEpic: boolean;
  /** Há vínculos no board, mas o card ainda não tem destino: não sincroniza. */
  needsBoard: boolean;
}

export function hierarquiaDoCard({ epicId, epics, adoBoardId, links, currentBoard }: {
  epicId?: string; epics: Epic[]; adoBoardId?: string; links: AdoBoardLink[]; currentBoard?: string;
}): HierarquiaDoCard {
  const epic = epicId ? epics.find(item => item.id === epicId) : undefined;
  const boardLinks = links.filter(link => link.board_id === currentBoard);
  const wrongEpic = Boolean(epic?.board_id && currentBoard && epic.board_id !== currentBoard);
  const resolvedLink = epicId
    ? epic?.ado_board_link_id ?? ''
    : adoBoardId || (boardLinks.length === 1 ? boardLinks[0].id : '');
  return {
    epic, boardLinks, wrongEpic, resolvedLink,
    lockedByEpic: Boolean(epicId),
    needsBoard: !resolvedLink && boardLinks.length > 0,
  };
}
