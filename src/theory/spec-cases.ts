// Written by Luke. The specification for src/theory. Agents must not edit this file.
//
// Notation follows the Music conventions in AGENTS.md. Degrees and numerals are
// named relative to the major scale on the same tonic (in A minor, C is b3).

// 1. Pitch to MIDI number
export const pitchToMidi = [
  // pitch, expected MIDI number
  ["C4", 60],
  ["A4", 69],
  ["B3", 59],
  ["B#3", 60], // sounds as C4, octave number follows the letter
  ["Cb4", 59], // sounds as B3
  ["E#4", 65],
  ["Fb4", 64],
  ["B##3", 61],
  ["Dbb4", 60],
  ["A0", 21],
  ["C8", 108],
] as const;

// 2. Spelled scale of a key
export const scaleOfKey = [
  // key, expected pitch classes from the tonic up
  ["C major", "C D E F G A B"],
  ["F# major", "F# G# A# B C# D# E#"],
  ["Gb major", "Gb Ab Bb Cb Db Eb F"],
  ["Cb major", "Cb Db Eb Fb Gb Ab Bb"],
  ["Fb major", "Fb Gb Ab Bbb Cb Db Eb"],
  ["D dorian", "D E F G A B C"],
  ["Eb dorian", "Eb F Gb Ab Bb C Db"],
  ["A minor", "A B C D E F G"],
  ["G# harmonic minor", "G# A# B C# D# E F##"],
  ["Bb melodic minor", "Bb C Db Eb F G A"],
  ["F lydian", "F G A B C D E"],
  ["C# locrian", "C# D E F# G A B"],
] as const;

// 3. Pitch class of a degree in a key
export const degreeInKey = [
  // key, degree, expected pitch class
  ["F# major", "7", "E#"],
  ["Gb major", "4", "Cb"],
  ["Fb major", "4", "Bbb"],
  ["A major", "b3", "C"],
  ["F major", "#4", "B"],
  ["B major", "b2", "C"],
  ["D minor", "b6", "Bb"],
] as const;

// 4. Degree of a pitch class in a key (by spelling, not by sound)
export const degreeOfNote = [
  // key, pitch class, expected degree
  ["C major", "F#", "#4"],
  ["C major", "Gb", "b5"],
  ["C major", "Cb", "b1"], // not 7: the letter is C
  ["C major", "E#", "#3"], // not 4: the letter is E
  ["Eb major", "D", "7"],
  ["A major", "C", "b3"],
] as const;

// 5. Interval between two pitches (first to second)
export const intervalBetween = [
  // from, to, expected interval
  ["C4", "E4", "M3"],
  ["C4", "Fb4", "d4"],
  ["C4", "E#4", "A3"],
  ["E4", "C5", "m6"],
  ["B3", "F4", "d5"],
  ["F4", "B4", "A4"],
  ["C4", "D5", "M9"],
  ["E4", "C4", "-M3"],
  ["B3", "C4", "m2"], // octave number changes at C
  ["C4", "C#4", "A1"],
  ["C#4", "C4", "-A1"], // same letter: direction follows the semitones
  ["B#3", "C4", "d2"], // same sound, letters go up
  ["C4", "B#3", "-d2"],
  ["Cb4", "B#3", "-dd2"], // letters go down, sound goes up a semitone
] as const;

// 6. Transposition of a pitch by an interval
export const transposition = [
  // pitch, interval, expected pitch
  ["C#4", "M3", "E#4"],
  ["Bb3", "A4", "E4"],
  ["Eb4", "d5", "Bbb4"],
  ["G#4", "M7", "F##5"],
  ["F#4", "-M2", "E4"],
  ["C4", "-d2", "B#3"],
  ["C4", "-A1", "Cb4"],
] as const;

// 7. Diatonic triad on a degree (Brief 1.2)
export const triadOnDegree = [
  // key, degree, expected chord tones from the root, expected quality
  ["C major", "2", "D F A", "minor"],
  ["C major", "7", "B D F", "diminished"],
  ["F# major", "3", "A# C# E#", "minor"],
  ["A harmonic minor", "5", "E G# B", "major"],
  ["D# harmonic minor", "5", "A# C## E#", "major"],
] as const;

// 8. Numerals of a mode's diatonic triads (Brief 1.2)
export const modeNumerals = [
  // mode, expected numerals on degrees 1 to 7
  ["major", "I ii iii IV V vi vii°"],
  ["minor", "i ii° bIII iv v bVI bVII"],
  ["harmonic minor", "i ii° bIII+ iv V bVI vii°"],
  ["dorian", "i ii bIII IV v vi° bVII"],
  ["mixolydian", "I ii iii° IV v vi bVII"],
] as const;
