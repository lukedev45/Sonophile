import { elementAt } from "@/theory";
import { markAnswers, type QuestionResult } from "./marking";
import type { Question } from "./question";
import { type SessionSummary, summarizeSession } from "./summary";

// The exercise engine: a session of questions as a state machine. Given a
// session and an event, reduceSession returns the next session and the
// effects the UI must carry out, such as "play the cadence". It never touches
// audio, storage or the clock, so it runs anywhere and every rule is tested by
// sending events. Answers are plain text from a vocabulary passed in, so the
// same engine serves scale degrees now and roman numerals in Phase 3.

/** What can be replayed while answering, or heard again in feedback. */
export type ReplaySound = "cadence" | "question";

/**
 * Sounds the UI is asked to play. The engine only names them; the exercise
 * type turns them into notes (dictation.ts) and the audio layer plays them.
 */
export type Sound = "cadence-then-question" | ReplaySound | "given";

export type SessionEvent<A extends string> =
  /** The Start tap. */
  | Readonly<{ type: "start" }>
  | Readonly<{ type: "loaded" }>
  | Readonly<{ type: "loadFailed" }>
  /** Loading cancelled because the page was hidden or left; back to ready. */
  | Readonly<{ type: "cancelLoad" }>
  /**
   * A playback finished or was cut short. `at` is in milliseconds on a clock
   * that only moves forward, such as performance.now().
   */
  | Readonly<{ type: "playbackEnded"; playbackId: number; at: number }>
  /** A counted replay, while answering. */
  | Readonly<{ type: "replay"; sound: ReplaySound }>
  | Readonly<{ type: "enter"; answer: A; at: number }>
  /** Removes the last answer entered. */
  | Readonly<{ type: "erase" }>
  /** In feedback: the cadence, the correct phrase or the answers given. */
  | Readonly<{ type: "hear"; sound: ReplaySound | "given" }>
  | Readonly<{ type: "next" }>;

export type SessionEffect<Item, A extends string> =
  /** Load the audio. Reply with loaded or loadFailed. */
  | Readonly<{ type: "load" }>
  /** Play a sound, replacing anything playing. Reply with playbackEnded. */
  | Readonly<{ type: "play"; sound: Sound; playbackId: number }>
  | Readonly<{ type: "stop" }>
  /** Save a finished question. */
  | Readonly<{ type: "record"; result: QuestionResult<Item, A> }>;

/** The question being heard and answered. */
export type CurrentQuestion<A extends string> = Readonly<{
  /** Its place in the session, from 0. */
  index: number;
  entries: readonly A[];
  cadenceReplays: number;
  questionReplays: number;
  /** When its first hearing ended, on the events' clock; null until then. */
  heardAt: number | null;
}>;

/** A question whose first hearing is over, so answers are switched on. */
type HeardQuestion<A extends string> = CurrentQuestion<A> &
  Readonly<{ heardAt: number }>;

export type SessionPhase<Item, A extends string> =
  /** Waiting for the Start tap, or for another try if loading failed. */
  | Readonly<{ name: "ready"; loadFailed: boolean }>
  | Readonly<{ name: "loading" }>
  /** Sound is playing: the first hearing (answers off) or a replay. */
  | Readonly<{ name: "listening"; current: CurrentQuestion<A> }>
  | Readonly<{ name: "answering"; current: HeardQuestion<A> }>
  | Readonly<{ name: "feedback"; result: QuestionResult<Item, A> }>
  | Readonly<{ name: "summary"; summary: SessionSummary<A> }>;

export type Session<Item, A extends string> = Readonly<{
  questions: readonly Question<Item, A>[];
  vocabulary: readonly A[];
  /**
   * Optional per-question allowed answers (used when a review session spans
   * levels with different chord vocabularies). When omitted, every question
   * uses `vocabulary`.
   */
  questionVocabularies?: readonly (readonly A[])[];
  /** Finished questions, in order. */
  results: readonly QuestionResult<Item, A>[];
  /**
   * The id of the latest play effect, 0 before the first. A playbackEnded
   * for any other id is for a sound that a newer one replaced, and is
   * ignored.
   */
  playbackId: number;
  phase: SessionPhase<Item, A>;
}>;

/** The allowed answer vocabulary for question `index` in `session`. */
export function questionVocabulary<Item, A extends string>(
  session: Session<Item, A>,
  index: number,
): readonly A[] {
  return session.questionVocabularies === undefined
    ? session.vocabulary
    : elementAt(session.questionVocabularies, index);
}

export type SessionStep<Item, A extends string> = Readonly<{
  session: Session<Item, A>;
  effects: readonly SessionEffect<Item, A>[];
}>;

/**
 * A session of these questions, waiting for the Start tap. Throws a
 * RangeError if there are no questions, or if any question is not a sequence
 * of at least one item with one expected answer from the vocabulary each.
 */
export function startSession<Item, A extends string>(
  questions: readonly Question<Item, A>[],
  vocabulary: readonly A[],
  questionVocabularies?: readonly (readonly A[])[],
): Session<Item, A> {
  if (questions.length === 0) {
    throw new RangeError("A session needs at least one question");
  }
  if (
    questionVocabularies !== undefined &&
    questionVocabularies.length !== questions.length
  ) {
    throw new RangeError(
      `${questions.length} questions need ${questions.length} vocabularies, not ${questionVocabularies.length}`,
    );
  }
  questions.forEach((question, index) => {
    const name = `Question ${index + 1}`;
    const { items, answers } = question;
    if (items.length === 0 || answers.length !== items.length) {
      throw new RangeError(
        `${name} has ${items.length} items and ${answers.length} answers; it needs one answer per item, and at least one item`,
      );
    }
    const allowed =
      questionVocabularies === undefined
        ? vocabulary
        : elementAt(questionVocabularies, index);
    for (const answer of answers) {
      if (!allowed.includes(answer)) {
        throw new RangeError(
          `${name} expects ${JSON.stringify(answer)}, which is not in the answer vocabulary`,
        );
      }
    }
  });
  return {
    questions,
    vocabulary,
    ...(questionVocabularies === undefined ? {} : { questionVocabularies }),
    results: [],
    playbackId: 0,
    phase: { name: "ready", loadFailed: false },
  };
}

// An event that does not fit the current phase changes nothing, so a double
// tap or a late playback end can never break a session.
function ignore<Item, A extends string>(
  session: Session<Item, A>,
): SessionStep<Item, A> {
  return { session, effects: [] };
}

function enterPhase<Item, A extends string>(
  session: Session<Item, A>,
  phase: SessionPhase<Item, A>,
): SessionStep<Item, A> {
  return { session: { ...session, phase }, effects: [] };
}

// Moves to `phase` and plays `sound` as a new playback.
function play<Item, A extends string>(
  session: Session<Item, A>,
  phase: SessionPhase<Item, A>,
  sound: Sound,
): SessionStep<Item, A> {
  const playbackId = session.playbackId + 1;
  return {
    session: { ...session, phase, playbackId },
    effects: [{ type: "play", sound, playbackId }],
  };
}

function listenTo<Item, A extends string>(
  session: Session<Item, A>,
  index: number,
): SessionStep<Item, A> {
  const current: CurrentQuestion<A> = {
    index,
    entries: [],
    cadenceReplays: 0,
    questionReplays: 0,
    heardAt: null,
  };
  return play(session, { name: "listening", current }, "cadence-then-question");
}

// Replays and answers, allowed once the first hearing is over: while
// answering, and while listening to a replay (`name` says which, and is kept
// unless a replay starts).
function whileAnswerable<Item, A extends string>(
  session: Session<Item, A>,
  name: "listening" | "answering",
  current: HeardQuestion<A>,
  event: SessionEvent<A>,
): SessionStep<Item, A> {
  switch (event.type) {
    case "replay": {
      const counted =
        event.sound === "cadence"
          ? { ...current, cadenceReplays: current.cadenceReplays + 1 }
          : { ...current, questionReplays: current.questionReplays + 1 };
      return play(
        session,
        { name: "listening", current: counted },
        event.sound,
      );
    }

    case "erase":
      if (current.entries.length === 0) return ignore(session);
      return enterPhase(session, {
        name,
        current: { ...current, entries: current.entries.slice(0, -1) },
      });

    case "enter": {
      if (!questionVocabulary(session, current.index).includes(event.answer)) {
        return ignore(session);
      }
      const entries = [...current.entries, event.answer];
      const question = elementAt(session.questions, current.index);
      if (entries.length < question.answers.length) {
        return enterPhase(session, { name, current: { ...current, entries } });
      }
      // The last answer: check at once, and stop any replay still playing.
      const marks = markAnswers(question.answers, entries);
      const result: QuestionResult<Item, A> = {
        index: current.index,
        question,
        marks,
        fullyCorrect: marks.every((mark) => mark.correct),
        // The clock only moves forward, so this is never negative in use;
        // the floor keeps a stored time valid even if a caller's clock is not.
        responseTimeMs: Math.max(0, Math.round(event.at - current.heardAt)),
        cadenceReplays: current.cadenceReplays,
        questionReplays: current.questionReplays,
      };
      return {
        session: {
          ...session,
          results: [...session.results, result],
          phase: { name: "feedback", result },
        },
        effects: [{ type: "stop" }, { type: "record", result }],
      };
    }

    default:
      return ignore(session);
  }
}

/**
 * The session after an event, and the effects for the UI to carry out, in
 * order. Events that do not fit the current phase are ignored: the same
 * session comes back with no effects.
 */
export function reduceSession<Item, A extends string>(
  session: Session<Item, A>,
  event: SessionEvent<A>,
): SessionStep<Item, A> {
  const { phase } = session;
  switch (phase.name) {
    case "ready":
      if (event.type !== "start") return ignore(session);
      return {
        session: { ...session, phase: { name: "loading" } },
        effects: [{ type: "load" }],
      };

    case "loading":
      if (event.type === "loaded") return listenTo(session, 0);
      if (event.type === "loadFailed") {
        return enterPhase(session, { name: "ready", loadFailed: true });
      }
      if (event.type === "cancelLoad") {
        return enterPhase(session, { name: "ready", loadFailed: false });
      }
      return ignore(session);

    case "listening": {
      const { current } = phase;
      if (
        event.type === "playbackEnded" &&
        event.playbackId === session.playbackId
      ) {
        // The first hearing's end starts the response time; a replay's end
        // leaves it alone.
        const heardAt = current.heardAt ?? event.at;
        return enterPhase(session, {
          name: "answering",
          current: { ...current, heardAt },
        });
      }
      // Answers and replays switch on when the first hearing ends.
      if (current.heardAt === null) return ignore(session);
      return whileAnswerable(
        session,
        "listening",
        { ...current, heardAt: current.heardAt },
        event,
      );
    }

    case "answering":
      return whileAnswerable(session, "answering", phase.current, event);

    case "feedback":
      if (event.type === "hear") return play(session, phase, event.sound);
      if (event.type !== "next") return ignore(session);
      if (phase.result.index + 1 < session.questions.length) {
        return listenTo(session, phase.result.index + 1);
      }
      return {
        session: {
          ...session,
          phase: {
            name: "summary",
            summary: summarizeSession(session.results, session.vocabulary),
          },
        },
        effects: [{ type: "stop" }],
      };

    case "summary":
      return ignore(session);
  }
}
