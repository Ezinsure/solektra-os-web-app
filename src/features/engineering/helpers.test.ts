import { formatDuration, type CommentEntry, type HistoryEntry, type WorkItem } from "../../lib/engineering";
import { timeAgo } from "../../lib/format";
import { mergeTimeline } from "./Timeline";
import { applyPatch, inversePatch, isReversible, describePatch } from "./workUpdates";

const amina = { id: "u1", firstName: "Amina", lastName: "Uwase" };
const jean = { id: "u2", firstName: "Jean", lastName: "Habimana" };

const item: WorkItem = {
  id: "w1",
  reference: "ENG-1",
  title: "Build the board",
  description: null,
  kind: "TASK",
  status: "TODO",
  priority: "HIGH",
  complexity: 2,
  version: 3,
  blockedReason: null,
  dueDate: "2026-12-20T00:00:00.000Z",
  completedAt: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-02T08:00:00.000Z",
  assignee: amina,
  reporter: amina,
  commentCount: 0,
};

describe("applyPatch", () => {
  it("changes only the fields in the patch", () => {
    const next = applyPatch(item, { priority: "LOW", complexity: 5 });
    expect(next).toMatchObject({ priority: "LOW", complexity: 5, status: "TODO", title: "Build the board" });
    expect(item.priority).toBe("HIGH");
  });

  it("keeps the reason when work is blocked and clears it when work moves on", () => {
    const blocked = applyPatch(item, { status: "BLOCKED", reason: "Waiting for the supplier" });
    expect(blocked.blockedReason).toBe("Waiting for the supplier");
    expect(applyPatch(blocked, { status: "IN_PROGRESS" }).blockedReason).toBeNull();
  });

  it("shows the person being assigned, and clears the assignee when unassigning", () => {
    expect(applyPatch(item, { assigneeId: jean.id }, jean).assignee).toEqual(jean);
    expect(applyPatch(item, { assigneeId: null }).assignee).toBeNull();
  });
});

describe("inversePatch", () => {
  it("puts back the values the ticket had", () => {
    expect(inversePatch(item, { status: "DONE", priority: "LOW", assigneeId: jean.id })).toEqual({
      status: "TODO",
      priority: "HIGH",
      assigneeId: "u1",
    });
  });

  it("restores the block reason and a missing assignee", () => {
    const blocked = { ...item, status: "BLOCKED", blockedReason: "Waiting", assignee: null };
    expect(inversePatch(blocked, { status: "IN_PROGRESS", assigneeId: jean.id })).toEqual({
      status: "BLOCKED",
      reason: "Waiting",
      assigneeId: null,
    });
  });

  it("returns the due date as a plain date", () => {
    expect(inversePatch(item, { dueDate: null })).toEqual({ dueDate: "2026-12-20" });
  });
});

describe("isReversible and describePatch", () => {
  it("offers Undo for quick changes but not for text edits", () => {
    expect(isReversible({ status: "DONE" })).toBe(true);
    expect(isReversible({ title: "New" })).toBe(false);
    expect(isReversible({ description: "New" })).toBe(false);
  });

  it("writes a short sentence", () => {
    expect(describePatch("ENG-1", { status: "IN_REVIEW" })).toBe("ENG-1: Moved to in review.");
    expect(describePatch("ENG-1", { assigneeId: jean.id }, jean)).toBe("ENG-1: Assigned to Jean Habimana.");
    expect(describePatch("ENG-1", { assigneeId: null })).toBe("ENG-1: Unassigned.");
  });
});

describe("formatDuration", () => {
  it.each([
    [10, "under a minute"],
    [60, "1m"],
    [3_600, "1h"],
    [3_900, "1h 5m"],
    [90_000, "1d 1h"],
    [172_800, "2d"],
  ])("formats %i seconds as %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-12T12:00:00.000Z");
  it.each([
    ["2026-12-12T11:59:40.000Z", "just now"],
    ["2026-12-12T11:55:00.000Z", "5 minutes ago"],
    ["2026-12-12T09:00:00.000Z", "3 hours ago"],
    ["2026-12-10T12:00:00.000Z", "2 days ago"],
    ["2026-11-01T12:00:00.000Z", "1 Nov 2026"],
  ])("describes %s as %s", (value, text) => {
    expect(timeAgo(value, now)).toBe(text);
  });
});

describe("mergeTimeline", () => {
  const history: HistoryEntry[] = [
    { id: "a", type: "CREATED", fromValue: null, toValue: "TODO", fromUser: null, toUser: null, actor: amina, reason: null, createdAt: "2026-12-01T08:00:00.000Z", summary: "" },
    { id: "b", type: "STATUS", fromValue: "TODO", toValue: "DONE", fromUser: null, toUser: null, actor: jean, reason: null, createdAt: "2026-12-03T08:00:00.000Z", summary: "" },
  ];
  const comments: CommentEntry[] = [{ id: "c", body: "Looks good", author: jean, createdAt: "2026-12-02T08:00:00.000Z" }];

  it("lists comments and history together, newest first", () => {
    expect(mergeTimeline(history, comments).map((entry) => entry.id)).toEqual(["h-b", "c-c", "h-a"]);
  });

  it("handles an empty history", () => {
    expect(mergeTimeline([], comments)).toHaveLength(1);
  });
});
