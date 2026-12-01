
import { createBoard, getProjectBoards, updateBoard } from '@/services/boards';
import { createCard, updateCard, updateCardStatus } from '@/services/cards';
import { getGithubConfig, getProjects } from '@/services/projects';
import { createSnap } from '@/services/snaps';
import {getSprints} from '@/services/sprints';
import { getAdoConfig, getAdoFeatures, getAdoLinks, getWorkTypes, DEFAULT_CARD_TYPES,
  type AdoFeature, type AdoBoardLink, type ProjectWorkTypes } from '@/services/ado';
import type { Board, Card, Epic } from '@/services/types';
import { useState, useEffect, useMemo } from 'react';
import { Plus, Bot } from 'lucide-react';
import { motion } from 'motion/react';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import { CardModal } from '@/app/components/modals/card-modal';
import { BoardColumnSkeleton } from '@/app/components/ui/index';
import { BoardColumn } from '@/app/components/shared/BoardColumn';
import { BOARD_COLORS } from '@/app/components/board/board-constants';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';

// Extracted Components
import { BoardHeader } from '@/app/components/board/BoardHeader';
import { EpicModal } from '@/app/components/board/EpicModal';
import { SprintModal } from '@/app/components/board/SprintModal';
import { BulkApplyModal } from '@/app/components/board/BulkApplyModal';
import { VaccinationModal } from '@/app/components/board/VaccinationModal';
import { PlannerPanel } from '@/app/components/board/PlannerPanel';
import { useBoardData } from '@/app/components/board/useBoardData';
import { useBoardModals } from '@/app/components/board/useBoardModals';
import { StrategyConfiguratorModal } from '@/app/components/modals/strategy-configurator-modal';
import { ExecutionWizardModal } from '@/app/components/modals/execution-wizard-modal';
import {useProjectRole} from '@/contexts/project-role-context';

/**
 * BoardView Component
 * Manages the Kanban board UI, including filtering by epics/sprints,
 * task management, and modal orchestration.
 * Refactored to < 200 lines by decomposing into sub-components.
 */
export function BoardView() {
  const { projectId, boardId } = useParams<{ projectId: string, boardId: string }>();
  const navigate = useNavigate();
  const [searchParams,setSearchParams]=useSearchParams();
  const {can}=useProjectRole();

  const {
    board, setBoard,
    tasks, setTasks,
    isLoadingBoard,
    localBoardId, setLocalBoardId,
    project,
    epics, setEpics,
    sprints, setSprints,
    initialState, setInitialState,
    fetchBoard
  } = useBoardData(projectId, boardId);
  useEffect(()=>{
    const atualizar=(event:Event)=>{const detail=(event as CustomEvent).detail;if(localBoardId&&detail?.tipo==='card'&&detail.projectId===projectId&&detail.boardId===localBoardId) void fetchBoard(localBoardId);};
    window.addEventListener('snaps:entity-updated',atualizar);
    return ()=>window.removeEventListener('snaps:entity-updated',atualizar);
  },[projectId,localBoardId,fetchBoard]);

  const {
    handleCreateEpic, handleUpdateEpic, handleDeleteEpic,
    handleCreateSprint, handleUpdateSprint, handleDeleteSprint
  } = useBoardModals(projectId, epics, setEpics, sprints, setSprints);

  const [workTypes, setWorkTypes] = useState<ProjectWorkTypes>();
  const [adoFeatures, setAdoFeatures] = useState<AdoFeature[]>([]);
  const [adoLinks, setAdoLinks] = useState<AdoBoardLink[]>([]);
  const [adoConnected, setAdoConnected] = useState(false);
  const [projectBoards, setProjectBoards] = useState<Board[]>([]);
  const [filterFeature, setFilterFeature] = useState('');
  const [filterAdoBoard, setFilterAdoBoard] = useState('');
  const [filterCardType, setFilterCardType] = useState('');
  useEffect(() => {
    setWorkTypes(undefined); setAdoFeatures([]); setAdoLinks([]); setAdoConnected(false); setProjectBoards([]);
    setFilterFeature(''); setFilterAdoBoard(''); setFilterCardType('');
    if (!projectId) return;
    let active = true;
    getWorkTypes(projectId).then(types => {
      if (!active) return;
      setWorkTypes(types);
      if (types.feature) getAdoFeatures(projectId).then(items => {
        if (active) setAdoFeatures(items);
      }).catch(() => undefined);
    }).catch(() => undefined);
    getAdoConfig(projectId).then(() => { if (active) setAdoConnected(true); }).catch(() => undefined);
    getAdoLinks(projectId).then(items => { if (active) setAdoLinks(items); }).catch(() => undefined);
    getProjectBoards(projectId).then(items => { if (active) setProjectBoards(items); }).catch(() => undefined);
    return () => { active = false; };
  }, [projectId]);
  const boardAdoLinks = useMemo(() => adoLinks.filter(link => link.board_id === localBoardId),
    [adoLinks, localBoardId]);
  const [boardName, setBoardName] = useState('');
  const [boardCode, setBoardCode] = useState('');
  const [boardColor, setBoardColor] = useState(BOARD_COLORS[0]);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (board) {
      setBoardName(board.name);
      setBoardCode(board.code || '');
      setBoardColor(board.color || BOARD_COLORS[0]);
    }
  }, [board]);

  const isDirty = boardName !== initialState.name ||
    boardCode !== initialState.code ||
    boardColor !== initialState.color ||
    JSON.stringify(board?.columns) !== JSON.stringify(initialState.columns);

  // Modal States
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [isPlannerOpen, setIsPlannerOpen] = useState(false);
  const [isBulkApplyOpen, setIsBulkApplyOpen] = useState(false);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [isStrategyModalOpen, setIsStrategyModalOpen] = useState(false);
  const [strategyTarget, setStrategyTarget] = useState<{ sprintId: string | null; cardIds: string[]; cards: Card[] } | null>(null);
  const [isLoadingBoards, setIsLoadingBoards] = useState(false);
  const [allBoards, setAllBoards] = useState<any[]>([]);
  const [selectedBoardIds, setSelectedBoardIds] = useState<Set<string>>(new Set());
  const [repoNames, setRepoNames] = useState<string[]>([]);
  
  useEffect(() => {
    if (projectId) {
      getGithubConfig(projectId).then(config => {
        if (config && config.repo_names) {
          const names = config.repo_names.split(',').map((n: string) => n.trim());
          setRepoNames(names);
        }
      }).catch(() => setRepoNames([]));
    }
  }, [projectId]);

  const [selectedEpicIds, setSelectedEpicIds] = useState<string[]>([]);
  const [isEpicModalOpen, setIsEpicModalOpen] = useState(false);
  const [editingEpicId, setEditingEpicId] = useState<string | null>(null);
  const [isCreatingEpic, setIsCreatingEpic] = useState(false);
  const [isCreatingEpicUtils, setIsCreatingEpicUtils] = useState(false);
  const [epicBoardId, setEpicBoardId] = useState('');
  const [epicAdoBoardId, setEpicAdoBoardId] = useState('');
  const [epicNameInput, setEpicNameInput] = useState('');
  const [epicColorInput, setEpicColorInput] = useState(BOARD_COLORS[0]);

  const selectedSprintIds=searchParams.getAll('sprint');
  // SNA-SUP-95: o Planner recebe o board, a sprint filtrada (se for uma só) e o card aberto.
  const sprintDaTela=selectedSprintIds.length===1?sprints.find(s=>s.id===selectedSprintIds[0]):undefined;
  const telaDoPlanner={
    boardId:board?.id,boardNome:board?.name,colunas:board?.columns?.map(c=>c.id),
    sprintId:sprintDaTela?.id,sprintNome:sprintDaTela?.name,
    cardId:isCardModalOpen?selectedCard?.id:undefined,
  };
  const setSelectedSprintIds=(next:string[]|((prev:string[])=>string[]))=>{
    const ids=typeof next==='function'?next(selectedSprintIds):next;
    const params=new URLSearchParams(searchParams);
    params.delete('sprint');ids.forEach(id=>params.append('sprint',id));
    setSearchParams(params);
  };
  const [isSprintModalOpen, setIsSprintModalOpen] = useState(false);
  const [isSprintFormOpen, setIsSprintFormOpen] = useState(false);
  const [isSprintSaving, setIsSprintSaving] = useState(false);
  const [sprintNameInput, setSprintNameInput] = useState('');
  const [sprintTagInput, setSprintTagInput] = useState('');
  const [sprintObjectiveInput, setSprintObjectiveInput] = useState('');
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  
  const [isVaccinationModalOpen, setIsVaccinationModalOpen] = useState(false);
  const [vaccinationCard, setVaccinationCard] = useState<Card | null>(null);
  const [isExecutionWizardOpen, setIsExecutionWizardOpen] = useState(false);
  const [executionWizardSprintId, setExecutionWizardSprintId] = useState<string | null>(null);

  const handleStartExecution = (sprintId: string) => {
    setExecutionWizardSprintId(sprintId);
    setIsExecutionWizardOpen(true);
  };
  const [vaccinationContent, setVaccinationContent] = useState('');
  const [isVaccinating, setIsVaccinating] = useState(false);

  const STATUS_ALIASES: Record<string, string[]> = {
    'backlog': ['backlog'],
    'planning': ['planning'],
    'todo': ['todo'],
    'in_progress': ['doing', 'in_progress', 'inprogress'],
    'assurance': ['assurance', 'review'],
    'done': ['done', 'checked']
  };

  const getEffectiveStatus = (status: string) => {
    const s = status.toLowerCase();
    for (const [key, aliases] of Object.entries(STATUS_ALIASES)) {
      if (aliases.includes(s)) return key;
    }
    return s;
  };

  const handleSaveBoard = async () => {
    if (!projectId) return;
    setIsSaving(true);
    try {
      if (localBoardId) {
        const updated = await updateBoard(localBoardId, { name: boardName, code: boardCode, color: boardColor, columns: board?.columns || [] });
        setBoard(updated);
        setInitialState({ name: boardName, code: boardCode, color: boardColor, columns: updated.columns || [] });
      } else {
        const newBoard = await createBoard(projectId, { 
          name: boardName, 
          code: boardCode, 
          color: boardColor, 
          columns: [
            { id: "backlog", title: "Backlog", color: BOARD_COLORS[8] }, 
            { id: "todo", title: "To Do", color: BOARD_COLORS[0] }, 
            { id: "doing", title: "In Progress", color: BOARD_COLORS[1] }, 
            { id: "assurance", title: "Assurance", color: BOARD_COLORS[10] }, 
            { id: "done", title: "Done", color: BOARD_COLORS[2] }
          ] 
        });
        setLocalBoardId(newBoard.id);
        navigate(`/project/${projectId}/board/${newBoard.id}`, { replace: true });
      }
    } catch (error) { console.error('Failed to save board:', error); }
    finally { setIsSaving(false); }
  };

  const handleOpenBulkApply = async () => {
    setIsBulkApplyOpen(true);
    setIsLoadingBoards(true);
    try {
      const projects = await getProjects();
      const results = await Promise.all(projects.map(async p => (await getProjectBoards(p.id)).map(b => ({ ...b, projectName: p.name }))));
      setAllBoards(results.flat().filter(b => b.id !== localBoardId));
    } finally { setIsLoadingBoards(false); }
  };

  const handleMove = async (taskId: string, newStatus: string) => {
    setTasks(prev => prev.map(task => task.id === taskId ? { ...task, status: newStatus as any } : task));
    try {
      await updateCardStatus(taskId, newStatus);
      if (newStatus.toLowerCase() === 'done' && board?.board_type === 'support') {
        const card = tasks.find(t => t.id === taskId);
        if (card) { setVaccinationCard(card); setIsVaccinationModalOpen(true); setVaccinationContent(''); }
      }
    } catch (error) { console.error('Failed to update task status:', error); }
  };

  const filteredAndSortedTasks = useMemo(() => {
    let result = tasks;
    if (selectedEpicIds.length > 0) result = result.filter(t => selectedEpicIds.includes('no_epic') && !t.epic_id ? true : t.epic_id && selectedEpicIds.includes(t.epic_id));
    if (selectedSprintIds.length > 0) result = result.filter(t => selectedSprintIds.includes('no_sprint') && !t.sprint_id ? true : t.sprint_id && selectedSprintIds.includes(t.sprint_id));
    if (workTypes?.feature && filterFeature) result = result.filter(card => card.feature_id === filterFeature);
    if (workTypes?.board && filterAdoBoard) result = result.filter(card => {
      if (card.epic_id) return epics.find(epic => epic.id === card.epic_id)?.ado_board_link_id === filterAdoBoard;
      return (card.ado_board_link_id || (boardAdoLinks.length === 1 ? boardAdoLinks[0].id : null)) === filterAdoBoard;
    });
    if (filterCardType) result = result.filter(card => (card.card_type || 'feature') === filterCardType);
    const priorityOrder: any = { 'High': 3, 'Medium': 2, 'Low': 1 };
    return [...result].sort((a, b) => (priorityOrder[b.priority as string] || 0) - (priorityOrder[a.priority as string] || 0));
  }, [tasks, selectedEpicIds, selectedSprintIds, workTypes, filterFeature,
    filterAdoBoard, filterCardType, epics, boardAdoLinks]);

  const filterClass = 'rounded-md border border-white/10 bg-zinc-900 p-2 text-xs';
  const hierarchyFilters = <>
    <select aria-label="Card type filter" className={filterClass} value={filterCardType}
      onChange={event => setFilterCardType(event.target.value)}>
      <option value="">All card types</option>
      {DEFAULT_CARD_TYPES.map(type => <option key={type}>{type}</option>)}
      {workTypes?.card_types.map(type => <option key={type.key} value={type.key}>{type.label}</option>)}
    </select>
    {workTypes?.feature && <select aria-label="Feature filter" className={filterClass} value={filterFeature}
      onChange={event => setFilterFeature(event.target.value)}>
      <option value="">All features</option>
      {adoFeatures.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>}
    {workTypes?.board && <select aria-label="Board filter" className={filterClass} value={filterAdoBoard}
      onChange={event => setFilterAdoBoard(event.target.value)}>
      <option value="">All ADO boards</option>
      {boardAdoLinks.map(link => <option key={link.id} value={link.id}>{link.area_path}</option>)}
    </select>}
  </>;
  const epicAssignment = adoConnected ? { board_id: epicBoardId || null, ado_board_link_id: epicAdoBoardId || null } : {};
  const changeEpicBoard = (id: string) => { setEpicBoardId(id); setEpicAdoBoardId(''); };
  const openEpicEditor = (epic: Epic) => {
    setEditingEpicId(epic.id); setEpicNameInput(epic.name); setEpicColorInput(epic.color);
    setEpicBoardId(epic.board_id || localBoardId || ''); setEpicAdoBoardId(epic.ado_board_link_id || '');
  };

  const onCreateSprint = async () => {
    setIsSprintSaving(true);
    try {
      await handleCreateSprint(sprintNameInput, sprintTagInput, sprintObjectiveInput);
      setSprintNameInput('');
      setSprintTagInput('');
      setSprintObjectiveInput('');
      setIsSprintFormOpen(false);
    } finally {
      setIsSprintSaving(false);
    }
  };

  const onUpdateSprint = async (id: string) => {
    setIsSprintSaving(true);
    try {
      await handleUpdateSprint(id, sprintNameInput, sprintTagInput, sprintObjectiveInput);
      setEditingSprintId(null);
      setSprintNameInput('');
      setSprintTagInput('');
      setSprintObjectiveInput('');
    } finally {
      setIsSprintSaving(false);
    }
  };

  return (
    <DndProvider backend={TouchBackend} options={{ enableMouseEvents: true }}>
      <div className="flex-1 flex flex-col min-h-0 relative">
        <BoardHeader additionalFilters={hierarchyFilters} {...{ projectId, boardId, navigate, boardName, setBoardName, boardCode, setBoardCode, boardColor, setBoardColor, isColorPickerOpen, setIsColorPickerOpen, project, board, selectedEpicIds, setSelectedEpicIds, epics, setIsEpicModalOpen, selectedSprintIds, setSelectedSprintIds, sprints, setIsSprintModalOpen, handleQuickExecute: async () => { if (selectedSprintIds.length > 0) { setStrategyTarget(null); setIsStrategyModalOpen(true); } }, isDirty, isSaving, handleSaveBoard, handleOpenBulkApply }} />
        <div className="flex-1 overflow-x-auto p-6 scrollbar-hide">
          <div className="flex gap-6 h-full items-start">
            {isLoadingBoard ? <><BoardColumnSkeleton /><BoardColumnSkeleton /><BoardColumnSkeleton /></> : board?.columns?.map((col: any, index: number) => (
              <BoardColumn customTypes={workTypes?.card_types} key={col.id} index={index} title={col.title} status={col.id} tasks={filteredAndSortedTasks.filter(t => getEffectiveStatus(t.status) === getEffectiveStatus(col.id))} onMove={handleMove} onCardClick={(card) => { const params=new URLSearchParams(searchParams);params.set('card',card.id);setSearchParams(params); }} color={col.color || boardColor} epics={epics} sprints={sprints} boardColor={boardColor} onStartExecution={handleStartExecution} onTitleChange={async () => {}} onColorChange={async () => {}} onMoveColumn={async () => {}} />
            ))}
          </div>
        </div>
        {boardId && (
          <div className="fixed right-6 top-1/2 -translate-y-1/2 flex flex-col gap-4 z-20">
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={() => { setSelectedCard(null); setIsCardModalOpen(true); }} className="w-16 h-16 rounded-full bg-green-500/15 border-2 border-green-500/50 flex items-center justify-center shadow-lg shadow-green-500/20"><Plus className="w-8 h-8 text-green-500" /></motion.button>
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={() => setIsPlannerOpen(true)} className="w-16 h-16 rounded-full bg-orange-500/15 border-2 border-orange-500/50 flex items-center justify-center shadow-lg shadow-orange-500/20"><Bot className="w-7 h-7 text-orange-500" /></motion.button>
          </div>
        )}
        <EpicModal isOpen={isEpicModalOpen} onClose={() => setIsEpicModalOpen(false)}
          boards={adoConnected ? projectBoards : undefined} adoLinks={adoLinks}
          boardId={epicBoardId} adoBoardId={epicAdoBoardId}
          setBoardId={changeEpicBoard} setAdoBoardId={setEpicAdoBoardId}
          {...{ epics, editingEpicId, epicNameInput, epicColorInput, isCreatingEpic, isCreatingEpicUtils,
            setEpicNameInput, setEpicColorInput,
            handleCreateEpic: () => handleCreateEpic(epicNameInput, epicColorInput, epicAssignment),
            handleUpdateEpic: (id: string) => handleUpdateEpic(id, epicNameInput, epicColorInput, epicAssignment),
            handleDeleteEpic, startEditingEpic: openEpicEditor,
            startCreatingEpic: () => { setIsCreatingEpic(true); setEditingEpicId(null); setEpicNameInput(''); changeEpicBoard(localBoardId || ''); },
            setIsCreatingEpic, setEditingEpicId }} />
        <SprintModal isOpen={isSprintModalOpen} onClose={() => setIsSprintModalOpen(false)} {...{ sprints, editingSprintId, sprintNameInput, sprintTagInput, sprintObjectiveInput, isSprintFormOpen, isSprintSaving, setSprintNameInput, setSprintTagInput, setSprintObjectiveInput, setIsSprintFormOpen, setEditingSprintId, handleCreateSprint: onCreateSprint, handleUpdateSprint: onUpdateSprint, handleDeleteSprint, startEditingSprint: (s: any) => { setEditingSprintId(s.id); setSprintNameInput(s.name); setSprintTagInput(s.tag); setSprintObjectiveInput(s.objective || ''); } }} />
        <BulkApplyModal isOpen={isBulkApplyOpen} onClose={() => setIsBulkApplyOpen(false)} {...{ isLoadingBoards, allBoards, selectedBoardIds, toggleBoardSelection: (id) => { const n = new Set(selectedBoardIds); n.has(id) ? n.delete(id) : n.add(id); setSelectedBoardIds(n); }, handleBulkApplyConfirm: async () => { if (!board?.columns) return; setIsBulkSaving(true); try { if (isDirty) await handleSaveBoard(); await Promise.all(Array.from(selectedBoardIds).map(id => updateBoard(id, { columns: board.columns }))); setIsBulkApplyOpen(false); setSelectedBoardIds(new Set()); } finally { setIsBulkSaving(false); } }, isBulkSaving }} />
        <VaccinationModal isOpen={isVaccinationModalOpen} onClose={() => setIsVaccinationModalOpen(false)} {...{ vaccinationCard, vaccinationContent, setVaccinationContent, handleVaccinate: async () => { if (!vaccinationCard || !projectId) return; setIsVaccinating(true); try { await createSnap({ project_id: projectId, name: `[VACINA] ${vaccinationCard.title}`, description: `Resolução do bug ${vaccinationCard.code || ''}`, content: vaccinationContent, snadds: { labels: ['bug-vaccination'], status: 'vacinado' } }); setIsVaccinationModalOpen(false); } finally { setIsVaccinating(false); } }, isVaccinating }} />
        <PlannerPanel isOpen={isPlannerOpen} onClose={() => setIsPlannerOpen(false)} projectId={projectId} tela={telaDoPlanner} onBoardChanged={() => { if (localBoardId) void fetchBoard(localBoardId); if(projectId) void getSprints(projectId).then(setSprints); }} />
        {isCardModalOpen && (
          <CardModal 
            readOnly={!can('write')}
            canDelete={can('delete')}
            isOpen={isCardModalOpen} 
            onClose={() => setIsCardModalOpen(false)} 
            initialData={selectedCard} 
            columns={board?.columns}
            projectId={projectId}
            boardId={localBoardId ?? undefined}
            epics={epics}
            sprints={sprints}
            repoNames={repoNames}
            onAiExecute={() => {
              if (!selectedCard) return;
              setStrategyTarget({ sprintId: selectedCard.sprint_id || null, cardIds: [selectedCard.id], cards: [selectedCard] });
              setIsCardModalOpen(false);
              setIsStrategyModalOpen(true);
            }}
            onDelete={async () => {
              setIsCardModalOpen(false);
              if (localBoardId) fetchBoard(localBoardId);
            }}
            onSave={async (data) => {
              if (!localBoardId) return; 
              if (selectedCard) await updateCard(selectedCard.id, data); 
              else await createCard(localBoardId, { 
                title: data.title!, 
                description: data.description || '', 
                status: data.status!, 
                priority: data.priority, 
                due_date: data.due_date, 
                labels: data.labels, 
                epic_id: data.epic_id || undefined,
                feature_id: data.feature_id,
                ado_board_link_id: data.ado_board_link_id,
                sprint_id: data.sprint_id || undefined, 
                repo_name: data.repo_name || undefined,
                card_type: data.card_type,
                bdd_validated: data.bdd_validated,
                bdd_scenarios: data.bdd_scenarios 
              }); 
              setIsCardModalOpen(false); 
              fetchBoard(localBoardId); 
            }} 
          />
        )}
        <StrategyConfiguratorModal
          isOpen={isStrategyModalOpen}
          onClose={() => { setIsStrategyModalOpen(false); setStrategyTarget(null); }}
          projectId={projectId!}
          initialSprintId={strategyTarget ? strategyTarget.sprintId : (selectedSprintIds.filter(id => id !== 'no_sprint')[0] || null)}
          initialCardIds={strategyTarget ? strategyTarget.cardIds : filteredAndSortedTasks.map(t => t.id)}
          cards={strategyTarget ? strategyTarget.cards : filteredAndSortedTasks}
        />
        {isExecutionWizardOpen && executionWizardSprintId && (
          <ExecutionWizardModal
            isOpen={isExecutionWizardOpen}
            onClose={() => { setIsExecutionWizardOpen(false); setExecutionWizardSprintId(null); }}
            entityId={executionWizardSprintId}
            entityType="sprint"
            entityTitle={sprints.find(s => s.id === executionWizardSprintId)?.name || 'Sprint'}
          />
        )}
      </div>
    </DndProvider>
  );
}
