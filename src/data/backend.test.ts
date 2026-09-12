import { beforeEach, describe, expect, it } from "vitest";
import { loadProgress, loadState, saveProgress, saveState } from "./backend";
import { emptyProgress, type ItemProgress } from "../core/progress";
import { emptyState, type UserState } from "../core/daily";

// localStorage is the only store there is — see the module header. These tests exercise it
// end to end, including the two ways it can hand back something that is not progress: a
// payload from an older shape of this app, and one from something else entirely.
describe("backend (localStorage)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads empty progress on a fresh visitor", async () => {
    expect((await loadProgress()).size).toBe(0);
  });

  it("round-trips saved progress through storage", async () => {
    const item: ItemProgress = {
      kind: "recognition",
      itemId: "v1",
      box: 2,
      correctStreak: 2,
      totalCorrect: 4,
      totalSeen: 5,
      lastSeen: 1234,
    };
    await saveProgress([item]);
    const loaded = await loadProgress();
    expect(loaded.get("recognition:v1")).toEqual(item);
  });

  it("merges successive saves, overwriting the same item and keeping others", async () => {
    await saveProgress([emptyProgress("recognition", "v1"), emptyProgress("sentences", "s1")]);
    await saveProgress([{ ...emptyProgress("recognition", "v1"), box: 5 }]);

    const loaded = await loadProgress();
    expect(loaded.size).toBe(2);
    expect(loaded.get("recognition:v1")?.box).toBe(5);
    expect(loaded.get("sentences:s1")).toEqual(emptyProgress("sentences", "s1"));
  });

  it("treats an empty save as a no-op", async () => {
    await saveProgress([emptyProgress("recognition", "v1")]);
    await saveProgress([]);
    expect((await loadProgress()).size).toBe(1);
  });

  it("ignores corrupt or foreign localStorage payloads", async () => {
    localStorage.setItem("finnish-trainer/fi/progress", JSON.stringify([{ nope: true }, 42, null]));
    expect((await loadProgress()).size).toBe(0);
  });

  it("drops only the unrecognisable records, keeping the valid ones beside them", async () => {
    const good = { ...emptyProgress("reading", "t1"), lastSeen: 7 };
    localStorage.setItem("finnish-trainer/fi/progress", JSON.stringify([{ nope: true }, good]));
    const loaded = await loadProgress();
    expect(loaded.size).toBe(1);
    expect(loaded.get("reading:t1")).toEqual(good);
  });
});

describe("daily state (localStorage)", () => {
  beforeEach(() => localStorage.clear());

  it("loads an empty state for a fresh visitor", async () => {
    expect(await loadState()).toEqual(emptyState());
  });

  it("round-trips the daily state through storage", async () => {
    const state: UserState = {
      streak: 4,
      bestStreak: 7,
      lastQualifiedDate: "2026-01-10",
      todayDate: "2026-01-10",
      lessons: 10,
      answered: 100,
      correct: 95,
      qualified: true,
    };
    await saveState(state);
    expect(await loadState()).toEqual(state);
  });

  it("ignores a corrupt stored state", async () => {
    localStorage.setItem("finnish-trainer/fi/state", JSON.stringify({ nope: true }));
    expect(await loadState()).toEqual(emptyState());
  });
});
