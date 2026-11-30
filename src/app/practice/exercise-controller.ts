import type { Player } from "@/audio";
import {
  DICTATION_BPM,
  degreeAnswers,
  dictationTimeline,
  type MelodyLevel,
  questionForLevel,
  questionSeeds,
  reduceSession,
  type ReplaySound,
  type Session,
  type SessionEffect,
  type SessionEvent,
  type Sound,
  startSession,
} from "@/exercises";
import { dictationAttempt, type GuestStore } from "@/progress";
import { elementAt, type MelodyNote, type Timeline } from "@/theory";

// Connects the pure exercise engine to the outside world. The engine says
// what should happen (play this, stop, save that); this carries it out with
// the player and the guest store, and turns what the player and the clock
// report back into engine events. React only renders the session and calls
// send(), so everything here is tested without a browser.

export type DictationSession = Session<MelodyNote, string>;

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
  newAttemptId: () => string;
  newSessionId: () => string;
  /** Whether the exercise is currently visible to the person. */
  isVisible?: () => boolean;
}>;

export type ExerciseController = Readonly<{
  getSession: () => DictationSession;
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

/**
 * A session of the level's questions, waiting for the Start tap. The
 * questions' seeds come from one session seed, so a test can fix one number.
 */
export function dictationSession(
  level: MelodyLevel,
  sessionSeed: number,
): DictationSession {
  const questions = questionSeeds(sessionSeed, level.sessionLength).map(
    (seed) => questionForLevel(level, seed),
  );
  return startSession(questions, degreeAnswers(level.mode));
}

// The notes behind a sound the engine asks for. It asks only while listening
// (the question being heard) and in feedback (the question just answered,
// whose given answers "Play my answer" needs).
function timelineFor(session: DictationSession, sound: Sound): Timeline {
  const { phase } = session;
  switch (phase.name) {
    case "listening":
      return dictationTimeline(
        sound,
        elementAt(session.questions, phase.current.index),
        [],
      );
    case "feedback":
      return dictationTimeline(
        sound,
        phase.result.question,
        phase.result.marks.map((mark) => mark.given),
      );
    default:
      throw new Error(`The engine asked for a sound in ${phase.name}`);
  }
}

export function createExerciseController(
  level: MelodyLevel,
  sessionSeed: number,
  {
    player,
    store,
    now,
    today,
    newAttemptId,
    newSessionId,
    isVisible = () => true,
  }: ExerciseDependencies,
): ExerciseController {
  let session = dictationSession(level, sessionSeed);
  // Set when a session starts (including on Again), shared by all its attempts.
  let sessionId: string | undefined;
  // Bumped by restart(), cancelOnLeave() (while loading) and dispose(), so
  // callbacks from an old or cancelled load/playback are dropped instead of
  // starting audio or reaching a replaced session.
  let run = 0;
  const listeners = new Set<() => void>();

  function dispatch(event: SessionEvent<string>): void {
    const step = reduceSession(session, event);
    if (step.session === session) return;
    session = step.session;
    for (const effect of step.effects) perform(effect);
    for (const listener of listeners) listener();
  }

  // Sends an event later, unless a restart or cancellation replaced it since.
  function later(event: () => SessionEvent<string>): () => void {
    const owner = run;
    return () => {
      if (owner === run) dispatch(event());
    };
  }

  function perform(effect: SessionEffect<MelodyNote, string>): void {
    switch (effect.type) {
      case "load":
        sessionId = newSessionId();
        player.load().then(
          later(() =>
            isVisible() ? { type: "loaded" } : { type: "cancelLoad" },
          ),
          later(() => ({ type: "loadFailed" })),
        );
        return;
      case "play": {
        const ended = later(() => ({
          type: "playbackEnded",
          playbackId: effect.playbackId,
          at: now(),
        }));
        // A playback that fails still ends, so answers are not left off.
        player
          .play(timelineFor(session, effect.sound), DICTATION_BPM)
          .then(ended, ended);
        return;
      }
      case "stop":
        player.stop();
        return;
      case "record":
        store.save(
          dictationAttempt(effect.result, {
            id: newAttemptId(),
            sessionId: (sessionId ??= newSessionId()),
            instrument: player.instrument,
            answeredAt: today(),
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
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    send,
    restart: (nextSeed) => {
      run += 1;
      session = dictationSession(level, nextSeed);
      send({ type: "start" });
    },
    cancelOnLeave: () => {
      player.stop();
      if (session.phase.name === "loading") {
        run += 1;
        dispatch({ type: "cancelLoad" });
      }
    },
    dispose: () => {
      run += 1;
      player.stop();
    },
  };
}
