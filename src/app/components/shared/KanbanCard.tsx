import type { ProjectWorkTypes } from '@/services/ado';
import type { Card, Epic, Sprint } from '@/services/types';
import { useDrag } from 'react-dnd';
import { BoardCard } from '@/app/components/shared/board-card';
import { SprintMacroCard } from '@/app/components/shared/SprintMacroCard';

interface KanbanCardProps {
  customTypes?: ProjectWorkTypes['card_types'];
  task: Card;
  onCardClick: (card: Card) => void;
  boardColor: string;
  epic?: Epic;
  sprint?: Sprint;
  onStartExecution?: (sprintId: string) => void;
}

export function KanbanCard({ customTypes, task, onCardClick, boardColor, epic, sprint, onStartExecution }: KanbanCardProps) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'TASK',
    item: { id: task.id, status: task.status },
    collect: (monitor) => ({
      isDragging: !!monitor.isDragging(),
    }),
  }));

  if (task.card_type === 'sprint_macro') {
    return (
      <div ref={drag as any} style={{ opacity: isDragging ? 0.5 : 1 }}>
        <SprintMacroCard
          card={task}
          onClick={onCardClick}
          onStartExecution={onStartExecution}
        />
      </div>
    );
  }

  return (
    <div ref={drag as any} style={{ opacity: isDragging ? 0.5 : 1 }}>
      <BoardCard
        customTypes={customTypes}
        card={task}
        onClick={onCardClick}
        boardColor={boardColor}
        epic={epic}
        sprint={sprint}
      />
    </div>
  );
}
