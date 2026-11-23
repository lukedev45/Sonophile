# 0015. Use Tone.js 15.1.22, loaded only on the first tap

- **Status:** Accepted
- **Date:** 2026-11-23
- **Decided by:** Luke, choosing between options the agent proposed
- **Phase / brief:** Phase 1, Brief 1.3

## Context

Brief 1.3 requires Tone.js for playback, and asks for its version, release date and open issues to be checked first. On 2026-11-23:

- npm's `latest` tag is **15.1.22**, published 2025-04-27. The `next` tag is 15.5.73, published three days earlier; the project publishes a `next` build for every commit to its main branch.
- The repository is active (commits weekly, the last on 2026-11-20), MIT licensed, with 37 open issues.
- Open issues relevant here: #1457 (Tone.js throws on Firefox when given a native AudioContext), #1276 and #1117 (`Sampler.onload` unreliable), #936 and #1076 (rescheduling after cancelling the Transport).

The brief also requires that Tone.js never runs on the server or appears in a page's initial JavaScript, and that audio starts from a tap.

## Decision

- Pin `tone` **15.1.22**, the release the maintainers mark as stable.
- Load it only with `import("tone")` in `src/audio/tone-adapter.ts`. ESLint rejects static imports of `tone` everywhere and `import("tone")` outside `src/audio/`.
- On the first tap, create and resume the AudioContext synchronously, then load Tone.js and hand it the context. iPhone Safari only allows audio to start inside the tap handler, and awaiting the import first could lose that permission.
- Where Tone.js cannot take that context (Firefox, issue #1457, detected by the missing `AudioListener.positionX`), close it and let Tone.js create its own, which Firefox allows to start after the tap.
- Avoid the APIs in the open issues: no Transport (notes are scheduled directly on the audio clock), and samples are loaded through `ToneAudioBuffers` with explicit success and error callbacks rather than `Sampler.onload`.

## Alternatives considered

- **15.5.73 (`next`):** newer, but an automatic build from the main branch rather than a release.
- **Plain Web Audio without Tone.js:** the brief specifies Tone.js.
- **Tone.js's Transport for scheduling and stopping:** simpler to stop, but its cancel-and-reschedule behaviour has open bugs, and the lab restarts playback constantly.

## Consequences

- Upgrading Tone.js needs the Firefox and iPhone checks from Brief 1.3 repeated.
- If Tone.js fixes #1457, the Firefox fallback can be removed.
