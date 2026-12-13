import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useState, type ReactNode } from "react";
import type { WorkItem } from "../../../lib/engineering";

export interface DropTarget {
  laneId: string;
  /** The ticket dropped on, when the drop landed on a ticket rather than on empty space in a lane. */
  overItemId?: string;
  placement?: "before" | "after";
}

type DropData = { type: "lane"; laneId: string } | { type: "item"; laneId: string; itemId: string };

// Dropping on a ticket is more precise than dropping on the lane around it.
const preferTickets: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const onTickets = hits.filter((hit) => (hit.data?.droppableContainer.data.current as DropData | undefined)?.type === "item");
  return onTickets.length > 0 ? onTickets : hits;
};

/**
 * Pointer drag and drop for tickets. It only starts after the pointer has moved a few pixels, so clicks on
 * a card still open it. Keyboard users move tickets with the buttons and menus on each card instead.
 */
export function DndLanes({
  children,
  renderOverlay,
  onDrop,
  onActive,
}: {
  children: ReactNode;
  renderOverlay: (item: WorkItem) => ReactNode;
  onDrop: (item: WorkItem, target: DropTarget) => void;
  /** Called with the ticket being dragged, and with null when the drag ends. */
  onActive?: (item: WorkItem | null) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [active, setActive] = useState<WorkItem | null>(null);

  function handleStart(event: DragStartEvent) {
    const item = (event.active.data.current as { item: WorkItem } | undefined)?.item ?? null;
    setActive(item);
    onActive?.(item);
  }

  function handleEnd(event: DragEndEvent) {
    setActive(null);
    onActive?.(null);
    const item = (event.active.data.current as { item: WorkItem } | undefined)?.item;
    const data = event.over?.data.current as DropData | undefined;
    if (!item || !event.over || !data) return;
    if (data.type === "lane") {
      onDrop(item, { laneId: data.laneId });
      return;
    }
    if (data.itemId === item.id) return;
    const moved = event.active.rect.current.translated;
    const centre = moved ? moved.top + moved.height / 2 : event.over.rect.top;
    const placement = centre > event.over.rect.top + event.over.rect.height / 2 ? "after" : "before";
    onDrop(item, { laneId: data.laneId, overItemId: data.itemId, placement });
  }

  return (
    <DndContext sensors={sensors} collisionDetection={preferTickets} onDragStart={handleStart} onDragEnd={handleEnd} onDragCancel={() => {
      setActive(null);
      onActive?.(null);
    }}>
      {children}
      <DragOverlay dropAnimation={null}>{active ? renderOverlay(active) : null}</DragOverlay>
    </DndContext>
  );
}

/** Makes a ticket draggable, and lets other tickets be dropped next to it. */
export function useTicketDrag(item: WorkItem, laneId: string, disabled: boolean) {
  const drag = useDraggable({ id: `drag:${item.id}`, data: { item }, disabled });
  const drop = useDroppable({ id: `item:${item.id}`, data: { type: "item", laneId, itemId: item.id } satisfies DropData });
  return {
    ref: (node: HTMLElement | null) => {
      drag.setNodeRef(node);
      drop.setNodeRef(node);
    },
    listeners: drag.listeners,
    dragging: drag.isDragging,
  };
}

/** A place tickets can be dropped: a board column, a sprint, or the backlog. */
export function useLane(laneId: string, disabled = false) {
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${laneId}`, data: { type: "lane", laneId } satisfies DropData, disabled });
  return { ref: setNodeRef, over: isOver && !disabled };
}
