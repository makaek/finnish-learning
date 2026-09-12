/**
 * data/backend.ts — persistence boundary for learning progress.
 *
 * Keeps `src/core` pure (no I/O there) by owning all storage here.
 *
 * **Storage is localStorage, and only localStorage.** Progress, the SRS boxes and the daily
 * loop live in the learner's own browser under the `finnish-trainer/*` keys, namespaced per
 * target language (see `./languages/storage`). There is no account, no server and no network
 * call on this path at all — which is what lets the installed PWA boot instantly and work
 * with the radio off.
 *
 * This file used to carry a dormant Supabase backend behind a `BACKEND_ENABLED = false` flag —
 * anonymous auth, an outbox with retries, merge-on-load rescue and a sync-error banner. It was
 * switched off long before the app moved off Vercel and was never switched back on, so it is
 * gone rather than parked: unreachable code that speaks to a service the project no longer
 * uses is a liability, and `git log` is a better place for it than this module. Cross-device
 * sync, if it is ever wanted, is a new design and not a flag flip.
 *
 * The consequence worth stating out loud: progress is scoped to one browser on one device, and
 * clearing site data loses it. That is the accepted trade (see README § Хранение).
 */

import {
  MAX_BOX,
  MIN_BOX,
  progressKey,
  toProgressMap,
  type ItemProgress,
  type ProgressMap,
} from "../core/progress";
import { emptyState, type UserState } from "../core/daily";
import { nsKey } from "./languages/storage";

/**
 * Persistence contract the app codes against. Still an interface with a single implementation:
 * it is the seam the UI is written against, and it costs nothing to keep honest.
 */
export interface ProgressStore {
  /** Kept for call-site symmetry; there is no identity to establish locally. */
  ensureSession(): Promise<void>;
  /** Load all of this browser's progress for the active language. Never throws. */
  loadProgress(): Promise<ProgressMap>;
  /** Merge the given progress records into storage. Never throws. */
  saveProgress(items: readonly ItemProgress[]): Promise<void>;
  /** Load the daily-loop state (streak etc.). Never throws — degrades to empty. */
  loadState(): Promise<UserState>;
  /** Persist the daily-loop state. Never throws. */
  saveState(state: UserState): Promise<void>;
}

// --- localStorage -----------------------------------------------------------------------
//
// Every read is guarded twice: once because localStorage itself can throw (a private window,
// a browser set to block site data), and once because what comes back is whatever was in
// there — an older shape of this app's own data, or another app's, if the key ever collided.
// Both failures degrade to "this learner has no progress yet", which is wrong but harmless,
// where a throw here would white-screen the app on launch.

/** Structural guard so a stale/foreign localStorage payload can't masquerade as progress. */
function isItemProgress(value: unknown): value is ItemProgress {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    (v.kind === "recognition" ||
      v.kind === "production" ||
      v.kind === "sentences" ||
      v.kind === "say_word" ||
      v.kind === "say_sentence" ||
      v.kind === "listen_word" ||
      v.kind === "listen_sentence" ||
      v.kind === "reading" ||
      v.kind === "recite" ||
      v.kind === "grammar") &&
    typeof v.itemId === "string" &&
    typeof v.box === "number" &&
    v.box >= MIN_BOX &&
    v.box <= MAX_BOX &&
    typeof v.correctStreak === "number" &&
    typeof v.totalCorrect === "number" &&
    typeof v.totalSeen === "number" &&
    typeof v.lastSeen === "number"
  );
}

/** Read the persisted progress list, tolerating absent/corrupt/unavailable storage. */
function readLocal(): ItemProgress[] {
  try {
    const raw = globalThis.localStorage?.getItem(nsKey("progress"));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isItemProgress) : [];
  } catch {
    return [];
  }
}

function writeLocal(items: readonly ItemProgress[]): void {
  try {
    globalThis.localStorage?.setItem(nsKey("progress"), JSON.stringify(items));
  } catch {
    /* storage full or unavailable — best-effort only */
  }
}

/** Guard a localStorage daily-state payload. (A stale pre-slice-15 shape fails this → reset.) */
function isUserState(value: unknown): value is UserState {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.streak === "number" &&
    typeof v.bestStreak === "number" &&
    typeof v.lastQualifiedDate === "string" &&
    typeof v.todayDate === "string" &&
    typeof v.lessons === "number" &&
    typeof v.answered === "number" &&
    typeof v.correct === "number" &&
    typeof v.qualified === "boolean"
  );
}

function readLocalState(): UserState {
  try {
    const raw = globalThis.localStorage?.getItem(nsKey("state"));
    if (!raw) return emptyState();
    const parsed: unknown = JSON.parse(raw);
    return isUserState(parsed) ? parsed : emptyState();
  } catch {
    return emptyState();
  }
}

function writeLocalState(state: UserState): void {
  try {
    globalThis.localStorage?.setItem(nsKey("state"), JSON.stringify(state));
  } catch {
    /* best-effort */
  }
}

class LocalStore implements ProgressStore {
  async ensureSession(): Promise<void> {
    /* nothing to authenticate locally */
  }

  async loadProgress(): Promise<ProgressMap> {
    return toProgressMap(readLocal());
  }

  async saveProgress(items: readonly ItemProgress[]): Promise<void> {
    if (items.length === 0) return;
    // Read-modify-write rather than append: a save carries only the cards just answered, and
    // the stored list is the whole history. Keyed by kind+id, so re-answering a card replaces
    // its record instead of adding a second one.
    const merged = toProgressMap(readLocal());
    for (const item of items) merged.set(progressKey(item.kind, item.itemId), item);
    writeLocal([...merged.values()]);
  }

  async loadState(): Promise<UserState> {
    return readLocalState();
  }

  async saveState(state: UserState): Promise<void> {
    writeLocalState(state);
  }
}

/** The process-wide progress store. */
export const progressStore: ProgressStore = new LocalStore();

export const ensureSession = (): Promise<void> => progressStore.ensureSession();
export const loadProgress = (): Promise<ProgressMap> => progressStore.loadProgress();
export const saveProgress = (items: readonly ItemProgress[]): Promise<void> =>
  progressStore.saveProgress(items);
export const loadState = (): Promise<UserState> => progressStore.loadState();
export const saveState = (state: UserState): Promise<void> => progressStore.saveState(state);
