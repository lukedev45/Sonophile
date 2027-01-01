import type { Player } from "@/audio";
import {
  type HarmonyLevel,
  type Level,
  levelById,
  type MelodyLevel,
  type Question,
  reduceSession,
  type ReplaySound,
  type Session,
  type SessionEffect,
  type SessionEvent,
  type Skill,
  type Sound,
  startSession,
} from "@/exercises";
import {
  type ReviewQuestionSpec,
  type SessionKind,
  skillVocabulary,
} from "@/learning";
import { browserTimeZone, type GuestStore } from "@/progress";
import {
  type Chord,
  elementAt,
  type MelodyNote,
  type Timeline,
} from "@/theory";
import {
  type ExerciseDefinition,
  type ExerciseItem,
  HARMONY_EXERCISE,
  MELODY_EXERCISE,
} from "./exercise-definition";

// Connects the pure exercise engine to the outside world. The engine says
// what should happen (play this, stop, save that); this carries it out with
// the player and the guest store through the level's exercise definition, and
// turns what the player and the clock report back into engine events. React
// only renders the session and calls send(), so everything here is tested
// without a browser.

export type ExerciseSession<Item extends ExerciseItem = ExerciseItem> = Session<
  Item,
  string
>;

/**
 * What the person can do: the engine's events, less the ones only the
 * controller sends (loaded, loadFailed, playbackEnded) and less the time,
 * which the controller adds.
 */
export type ExerciseAction =
  | Readonly<{ type: "start" }>
  | Readonly<{ type: "replay"; sound: ReplaySound }>
  | Readonly<{ type: "enter"; answer: string }>
  | Readonly<{ type: "erase" }>
  | Readonly<{ type: "hear"; sound: ReplaySound | "given" }>
  | Readonly<{ type: "next" }>;

export type ExerciseDependencies = Readonly<{
  player: Player;
  store: GuestStore;
  /** Milliseconds on a clock that only moves forward: performance.now(). */
  now: () => number;
  /** The date and time an attempt is answered at: new Date(). */
  today: () => Date;
  /** Browser IANA time zone when an attempt is answered (defaults to runtime zone). */
  timeZone?: () => string | null;
  /** Whether attempts are recorded as a level session or a skill review. */
  sessionKind?: SessionKind;
  newAttemptId: () => string;
  newSessionId: () => string;
  /** Whether the exercise is currently visible to the person. */
  isVisible?: () => boolean;
}>;

export type ExerciseController<Item extends ExerciseItem = ExerciseItem> =
  Readonly<{
    getSession: () => ExerciseSession<Item>;
    /** Active session id once started (updated on restart), or null before Start. */
    getSessionId: () => string | null;
    /** Sound currently playing (cadence, question or given), or null while silent. */
    getActiveSound: () => Sound | null;
    /** Calls `listener` after every change; returns an unsubscribe function. */
    subscribe: (listener: () => void) => () => void;
    /**
     * Carries out an action at once, effects included. Call it from the tap or
     * key press itself: iPhone Safari only lets audio start there.
     */
    send: (action: ExerciseAction) => void;
    /** Again: a new session at the same level from a new seed, started at once. */
    restart: (sessionSeed: number) => void;
    /**
     * Switches the active player (used when the user selects another
     * instrument). Stops the previous player cleanly and cancels an in-flight
     * load without stranding an active playback's completion callback.
     */
    setPlayer: (nextPlayer: Player) => void;
    /**
     * Called when the page is hidden or left: stops any sound, and cancels an
     * in-flight load so it does not start playing once the page is out of sight.
     */
    cancelOnLeave: () => void;
    /**
     * Called when the exercise unmounts: stops sound and drops any in-flight
     * loading or playback callbacks so a detached session never plays audio.
     */
    dispose: () => void;
  }>;

export type ReviewController<Item extends ExerciseItem = ExerciseItem> = Omit<
  ExerciseController<Item>,
  "restart"
> &
  Readonly<{
    /** Starts a fresh review session from newly selected specs, immediately. */
    restartWith: (nextSpecs: readonly ReviewQuestionSpec[]) => void;
  }>;

function makeSession<L extends Level, Item extends ExerciseItem>(
  level: L,
  definition: ExerciseDefinition<L, Item>,
  sessionSeed: number,
): ExerciseSession<Item> {
  return startSession(
    definition.makeQuestions(level, sessionSeed),
    definition.vocabulary(level),
  );
}

function makeReviewSessionFor<L extends Level, Item extends ExerciseItem>(
  skill: Skill,
  specs: readonly ReviewQuestionSpec[],
  definition: ExerciseDefinition<L, Item>,
  matchLevel: (level: Level) => level is L,
): ExerciseSession<Item> {
  const questions: Question<Item, string>[] = [];
  const questionVocabularies: (readonly string[])[] = [];

  for (const spec of specs) {
    const level = levelById(spec.levelId);
    if (level.skillId !== skill.id || !matchLevel(level)) {
      throw new RangeError(
        `Review question ${spec.levelId} does not belong to skill ${skill.id}`,
      );
    }
    questions.push(definition.makeQuestion(level, spec.seed));
    questionVocabularies.push(definition.vocabulary(level));
  }

  return startSession(questions, skillVocabulary(skill), questionVocabularies);
}

function isMelodyLevel(level: Level): level is MelodyLevel {
  return level.exercise === "melody";
}

function isHarmonyLevel(level: Level): level is HarmonyLevel {
  return level.exercise === "harmony";
}

/**
 * A weighted review session for `skill` built from pre-selected `(levelId, seed)`
 * pairs. Each question keeps its own level's allowed vocabulary so server-side
 * re-checking never sees an out-of-vocabulary answer, while the session summary
 * orders mix-ups by the full skill vocabulary.
 */
export function reviewSession(
  skill: Skill,
  specs: readonly ReviewQuestionSpec[],
): ExerciseSession {
  const firstLevel = skill.levels[0];
  if (firstLevel === undefined) {
    throw new RangeError(`Skill ${skill.id} has no levels`);
  }
  switch (firstLevel.exercise) {
    case "melody":
      return makeReviewSessionFor(skill, specs, MELODY_EXERCISE, isMelodyLevel);
    case "harmony":
      return makeReviewSessionFor(
        skill,
        specs,
        HARMONY_EXERCISE,
        isHarmonyLevel,
      );
  }
}

/**
 * A session of the level's questions, waiting for the Start tap. The
 * questions' seeds come from one session seed, so a test can fix one number.
 */
export function exerciseSession(
  level: MelodyLevel,
  sessionSeed: number,
): ExerciseSession<MelodyNote>;
export function exerciseSession(
  level: HarmonyLevel,
  sessionSeed: number,
): ExerciseSession<Chord>;
export function exerciseSession(
  level: Level,
  sessionSeed: number,
): ExerciseSession;
export function exerciseSession(
  level: Level,
  sessionSeed: number,
): ExerciseSession {
  switch (level.exercise) {
    case "melody":
      return makeSession(level, MELODY_EXERCISE, sessionSeed);
    case "harmony":
      return makeSession(level, HARMONY_EXERCISE, sessionSeed);
  }
}

// The notes behind a sound the engine asks for. It asks only while listening
// (the question being heard) and in feedback (the question just answered,
// whose given answers "Play my answer" needs).
function timelineFor<L extends Level, Item extends ExerciseItem>(
  session: ExerciseSession<Item>,
  sound: Sound,
  definition: ExerciseDefinition<L, Item>,
): Timeline {
  const { phase } = session;
  switch (phase.name) {
    case "listening":
      return definition.timeline(
        sound,
        elementAt(session.questions, phase.current.index),
        [],
      );
    case "feedback":
      return definition.timeline(
        sound,
        phase.result.question,
        phase.result.marks.map((mark) => mark.given),
      );
    default:
      throw new Error(`The engine asked for a sound in ${phase.name}`);
  }
}

function createSessionCore<L extends Level, Item extends ExerciseItem>(
  initialSession: ExerciseSession<Item>,
  definition: ExerciseDefinition<L, Item>,
  {
    player,
    store,
    now,
    today,
    timeZone = browserTimeZone,
    sessionKind = "level",
    newAttemptId,
    newSessionId,
    isVisible = () => true,
  }: ExerciseDependencies,
) {
  let session = initialSession;
  let activePlayer = player;
  // Set when a session starts (including on Again), shared by all its attempts.
  let sessionId: string | undefined;
  // Tracks which sound is currently playing so practice screens can show a
  // visible playing indicator even during feedback replays.
  let activeSound: Sound | null = null;
  let activePlaybackId: number | null = null;
  // Bumped by restart(), cancelOnLeave() (while loading) and dispose(), so
  // callbacks from an old or cancelled load/playback are dropped instead of
  // starting audio or reaching a replaced session.
  let run = 0;
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function dispatch(event: SessionEvent<string>): boolean {
    const step = reduceSession(session, event);
    if (step.session === session) return false;
    session = step.session;
    for (const effect of step.effects) perform(effect);
    notify();
    return true;
  }

  // Sends an event later, unless a restart or cancellation replaced it since.
  function later(event: () => SessionEvent<string>): () => void {
    const owner = run;
    return () => {
      if (owner === run) dispatch(event());
    };
  }

  function perform(effect: SessionEffect<Item, string>): void {
    switch (effect.type) {
      case "load":
        sessionId = newSessionId();
        activePlayer.load().then(
          later(() =>
            isVisible() ? { type: "loaded" } : { type: "cancelLoad" },
          ),
          later(() => ({ type: "loadFailed" })),
        );
        return;
      case "play": {
        activeSound = effect.sound;
        activePlaybackId = effect.playbackId;
        const owner = run;
        const playbackId = effect.playbackId;
        const ended = () => {
          if (owner !== run) return;
          const cleared =
            activePlaybackId === playbackId && activeSound !== null;
          if (cleared) {
            activeSound = null;
            activePlaybackId = null;
          }
          const changed = dispatch({
            type: "playbackEnded",
            playbackId,
            at: now(),
          });
          if (cleared && !changed) notify();
        };
        // A playback that fails still ends, so answers are not left off.
        activePlayer
          .play(timelineFor(session, effect.sound, definition), definition.bpm)
          .then(ended, ended);
        return;
      }
      case "stop":
        activeSound = null;
        activePlaybackId = null;
        activePlayer.stop();
        return;
      case "record":
        store.save(
          definition.attempt(effect.result, {
            id: newAttemptId(),
            sessionId: (sessionId ??= newSessionId()),
            sessionKind,
            instrument: activePlayer.instrument,
            answeredAt: today(),
            timeZone: timeZone(),
          }),
        );
        return;
    }
  }

  function send(action: ExerciseAction): void {
    dispatch(action.type === "enter" ? { ...action, at: now() } : action);
  }

  return {
    getSession: () => session,
    getSessionId: () => sessionId ?? null,
    getActiveSound: () => activeSound,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    send,
    replaceAndStart: (nextSession: ExerciseSession<Item>) => {
      run += 1;
      activeSound = null;
      activePlaybackId = null;
      session = nextSession;
      send({ type: "start" });
    },
    setPlayer: (nextPlayer: Player) => {
      if (nextPlayer === activePlayer) return;
      const previous = activePlayer;
      activePlayer = nextPlayer;
      if (session.phase.name === "loading") {
        run += 1;
        activeSound = null;
        activePlaybackId = null;
        previous.stop();
        dispatch({ type: "cancelLoad" });
      } else {
        previous.stop();
      }
    },
    cancelOnLeave: () => {
      const wasPlaying = activeSound !== null;
      activeSound = null;
      activePlaybackId = null;
      activePlayer.stop();
      if (session.phase.name === "loading") {
        run += 1;
        dispatch({ type: "cancelLoad" });
      } else if (wasPlaying) {
        notify();
      }
    },
    dispose: () => {
      run += 1;
      activeSound = null;
      activePlaybackId = null;
      activePlayer.stop();
    },
  };
}

function createControllerFor<L extends Level, Item extends ExerciseItem>(
  level: L,
  definition: ExerciseDefinition<L, Item>,
  sessionSeed: number,
  dependencies: ExerciseDependencies,
): ExerciseController<Item> {
  const core = createSessionCore(
    makeSession(level, definition, sessionSeed),
    definition,
    dependencies,
  );
  return {
    getSession: core.getSession,
    getSessionId: core.getSessionId,
    getActiveSound: core.getActiveSound,
    subscribe: core.subscribe,
    send: core.send,
    restart: (nextSeed) => {
      core.replaceAndStart(makeSession(level, definition, nextSeed));
    },
    setPlayer: core.setPlayer,
    cancelOnLeave: core.cancelOnLeave,
    dispose: core.dispose,
  };
}

function createReviewControllerFor<L extends Level, Item extends ExerciseItem>(
  skill: Skill,
  specs: readonly ReviewQuestionSpec[],
  definition: ExerciseDefinition<L, Item>,
  matchLevel: (level: Level) => level is L,
  dependencies: ExerciseDependencies,
): ReviewController<Item> {
  const core = createSessionCore(
    makeReviewSessionFor(skill, specs, definition, matchLevel),
    definition,
    { ...dependencies, sessionKind: dependencies.sessionKind ?? "review" },
  );
  return {
    getSession: core.getSession,
    getSessionId: core.getSessionId,
    getActiveSound: core.getActiveSound,
    subscribe: core.subscribe,
    send: core.send,
    restartWith: (nextSpecs) => {
      core.replaceAndStart(
        makeReviewSessionFor(skill, nextSpecs, definition, matchLevel),
      );
    },
    setPlayer: core.setPlayer,
    cancelOnLeave: core.cancelOnLeave,
    dispose: core.dispose,
  };
}

/**
 * Controller for a weighted skill review session. Defaults `sessionKind` to
 * `"review"` and preserves each question's own level id, seed and vocabulary.
 */
export function createReviewController(
  skill: Skill,
  specs: readonly ReviewQuestionSpec[],
  dependencies: ExerciseDependencies,
): ReviewController {
  const firstLevel = skill.levels[0];
  if (firstLevel === undefined) {
    throw new RangeError(`Skill ${skill.id} has no levels`);
  }
  switch (firstLevel.exercise) {
    case "melody":
      return createReviewControllerFor(
        skill,
        specs,
        MELODY_EXERCISE,
        isMelodyLevel,
        dependencies,
      );
    case "harmony":
      return createReviewControllerFor(
        skill,
        specs,
        HARMONY_EXERCISE,
        isHarmonyLevel,
        dependencies,
      );
  }
}

export function createExerciseController(
  level: MelodyLevel,
  sessionSeed: number,
  dependencies: ExerciseDependencies,
): ExerciseController<MelodyNote>;
export function createExerciseController(
  level: HarmonyLevel,
  sessionSeed: number,
  dependencies: ExerciseDependencies,
): ExerciseController<Chord>;
export function createExerciseController(
  level: Level,
  sessionSeed: number,
  dependencies: ExerciseDependencies,
): ExerciseController;
export function createExerciseController(
  level: Level,
  sessionSeed: number,
  dependencies: ExerciseDependencies,
): ExerciseController {
  switch (level.exercise) {
    case "melody":
      return createControllerFor(
        level,
        MELODY_EXERCISE,
        sessionSeed,
        dependencies,
      );
    case "harmony":
      return createControllerFor(
        level,
        HARMONY_EXERCISE,
        sessionSeed,
        dependencies,
      );
  }
}
