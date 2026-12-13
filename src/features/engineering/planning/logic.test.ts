import type { WorkItem } from "../../../lib/engineering";
import { anchorAt, applyMoveToBoard, applyMoveToPlanning, boardColumns, canMoveTo, isOverdue, matches, place, toggleQuick, totals } from "./logic";
import type { Board, Planning } from "./types";

const me = { id: "u1", firstName: "Amina", lastName: "Uwase" };

function item(id: string, extra: Partial<WorkItem> = {}): WorkItem {
  return {
    id,
    reference: `ENG-${id}`,
    title: `Ticket ${id}`,
    description: null,
    kind: "TASK",
    status: "TODO",
    priority: "MEDIUM",
    complexity: 2,
    version: 1,
    blockedReason: null,
    dueDate: null,
    completedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    assignee: null,
    reporter: me,
    commentCount: 0,
    sprintId: null,
    sprint: null,
    ...extra,
  };
}

const ids = (list: Array<{ id: string }>) => list.map((entry) => entry.id);

describe("filters", () => {
  const today = "2026-12-13";
  it("matches search on the title and the reference, ignoring case", () => {
    expect(matches(item("1", { title: "Fix login" }), { search: "LOGIN" }, "u1", today)).toBe(true);
    expect(matches(item("1"), { search: "eng-1" }, "u1", today)).toBe(true);
    expect(matches(item("1"), { search: "billing" }, "u1", today)).toBe(false);
  });

  it("applies every quick filter together", () => {
    const mine = item("1", { assignee: me, status: "BLOCKED" });
    expect(matches(mine, { quick: ["mine", "blocked"] }, "u1", today)).toBe(true);
    expect(matches(mine, { quick: ["mine", "unassigned"] }, "u1", today)).toBe(false);
    expect(matches(item("2", { assignee: { id: "u2", firstName: "J", lastName: "H" } }), { quick: ["mine"] }, "u1", today)).toBe(false);
  });

  it("treats a finished ticket as not overdue", () => {
    expect(isOverdue(item("1", { dueDate: "2026-12-01" }), today)).toBe(true);
    expect(isOverdue(item("1", { dueDate: "2026-12-01", status: "DONE" }), today)).toBe(false);
    expect(isOverdue(item("1", { dueDate: "2026-12-13" }), today)).toBe(false);
  });

  it("toggles a quick filter on and off", () => {
    const on = toggleQuick({}, "mine");
    expect(on.quick).toEqual(["mine"]);
    expect(toggleQuick(on, "mine").quick).toEqual([]);
  });
});

describe("moves", () => {
  it("shows bug stages only when bugs are on the board", () => {
    expect(boardColumns([item("1")])).not.toContain("REPORTED");
    expect(boardColumns([item("1", { kind: "BUG", status: "REPORTED" })])).toContain("REPORTED");
    expect(boardColumns([], "BUG")).toContain("CONFIRMED");
  });

  it("applies the same stage rules as the server", () => {
    expect(canMoveTo({ kind: "TASK", status: "TODO" }, "RESOLVED").ok).toBe(false);
    expect(canMoveTo({ kind: "BUG", status: "CONFIRMED" }, "CLOSED").ok).toBe(false);
    expect(canMoveTo({ kind: "BUG", status: "RESOLVED" }, "CLOSED").ok).toBe(true);
    expect(canMoveTo({ kind: "TASK", status: "TODO" }, "DONE").ok).toBe(true);
  });

  it("turns a drop position into an anchor, ignoring the dragged ticket", () => {
    const lane = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(anchorAt(lane, "x", 0)).toEqual({ beforeId: "a" });
    expect(anchorAt(lane, "x", 3)).toEqual({ afterId: "c" });
    expect(anchorAt(lane, "b", 1)).toEqual({ beforeId: "c" });
    expect(anchorAt([], "x", 0)).toEqual({});
  });

  it("places a ticket before, after, or at the end", () => {
    const list = [item("a"), item("b"), item("c")];
    expect(ids(place(list, item("c"), { beforeId: "a" }))).toEqual(["c", "a", "b"]);
    expect(ids(place(list, item("a"), { afterId: "b" }))).toEqual(["b", "a", "c"]);
    expect(ids(place(list, item("a"), {}))).toEqual(["b", "c", "a"]);
  });

  it("updates the board at once when a card changes stage and position", () => {
    const board: Board = { mode: "sprint", sprint: { id: "s1" } as Board["sprint"], sprints: [], truncated: false, canManage: true, items: [item("a", { sprintId: "s1" }), item("b", { status: "IN_PROGRESS", sprintId: "s1" })] };
    const next = applyMoveToBoard(board, { item: item("a", { sprintId: "s1" }), patch: { status: "IN_PROGRESS" }, anchor: { beforeId: "b" } });
    expect(next.items.map((entry) => [entry.id, entry.status])).toEqual([["a", "IN_PROGRESS"], ["b", "IN_PROGRESS"]]);
    const blocked = applyMoveToBoard(board, { item: item("a", { sprintId: "s1" }), patch: { status: "BLOCKED", reason: "Waiting" }, anchor: {} });
    expect(blocked.items.find((entry) => entry.id === "a")?.blockedReason).toBe("Waiting");
  });

  it("removes a card from the sprint board when it leaves the sprint", () => {
    const board: Board = { mode: "sprint", sprint: { id: "s1" } as Board["sprint"], sprints: [], truncated: false, canManage: true, items: [item("a", { sprintId: "s1" })] };
    expect(applyMoveToBoard(board, { item: item("a"), patch: { sprintId: null }, anchor: {} }).items).toEqual([]);
  });

  it("moves a ticket between the backlog and a sprint, starting or returning it as the server does", () => {
    const planning: Planning = {
      canManage: true,
      backlogTruncated: false,
      history: [],
      backlog: [item("a", { status: "BACKLOG" }), item("b", { status: "BACKLOG" })],
      sprints: [{ id: "s1", name: "Sprint 1", status: "PLANNED", items: [item("c", { sprintId: "s1" })] } as Planning["sprints"][number]],
    };
    const joined = applyMoveToPlanning(planning, { item: item("a", { status: "BACKLOG" }), patch: { sprintId: "s1" }, sprint: { id: "s1", name: "Sprint 1", status: "PLANNED" }, anchor: { beforeId: "c" } });
    expect(ids(joined.backlog)).toEqual(["b"]);
    expect(ids(joined.sprints[0].items)).toEqual(["a", "c"]);
    expect(joined.sprints[0].items[0]).toMatchObject({ status: "TODO", sprintId: "s1" });

    const back = applyMoveToPlanning(joined, { item: item("c", { sprintId: "s1" }), patch: { sprintId: null }, anchor: { afterId: "b" } });
    expect(ids(back.backlog)).toEqual(["b", "c"]);
    expect(back.backlog[1].status).toBe("BACKLOG");
    expect(ids(back.sprints[0].items)).toEqual(["a"]);
  });

  it("reorders inside one lane without touching the ticket's fields", () => {
    const planning: Planning = { canManage: true, backlogTruncated: false, history: [], sprints: [], backlog: [item("a", { status: "BACKLOG" }), item("b", { status: "BACKLOG" }), item("c", { status: "BACKLOG" })] };
    const next = applyMoveToPlanning(planning, { item: planning.backlog[2], patch: {}, anchor: { beforeId: "a" } });
    expect(ids(next.backlog)).toEqual(["c", "a", "b"]);
    expect(next.backlog[0].status).toBe("BACKLOG");
  });

  it("adds up tickets and effort", () => {
    expect(totals([item("a", { complexity: 3 }), item("b", { complexity: 5, status: "DONE" })])).toEqual({ count: 2, points: 8, doneCount: 1, donePoints: 5 });
  });
});
