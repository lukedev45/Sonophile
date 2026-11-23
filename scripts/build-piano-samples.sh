#!/usr/bin/env bash
# Builds the piano samples in public/samples/piano/v1/ from the Salamander Grand
# Piano V3 archive, so the committed MP3 files can be checked and reproduced.
#
#   1. Download (488,713,261 bytes):
#      https://archive.org/download/SalamanderGrandPianoV3/SalamanderGrandPianoV3_44.1khz16bit.tar.bz2
#   2. scripts/build-piano-samples.sh path/to/SalamanderGrandPianoV3_44.1khz16bit.tar.bz2
#
# Needs tar with bzip2, sha1sum, and ffmpeg built with libmp3lame.
#
# Published sample files are served as immutable (cached for a year), so this
# refuses to write into a folder that already has files. For new samples, set
# OUT to the next version (v2), keep v1, and update src/audio/instruments.ts.
set -euo pipefail

ARCHIVE=${1:?usage: scripts/build-piano-samples.sh path/to/SalamanderGrandPianoV3_44.1khz16bit.tar.bz2}
# SHA-1 of the archive, as listed in archive.org's metadata for the item.
SHA1=ec5a179a1218a590d2f88728f56b583e79876896
OUT=public/samples/piano/v1
VELOCITY=8 # of 16 velocity layers: mid velocity
LENGTH=4 # seconds kept of each note
FADE=0.5 # seconds of fade-out at the end
FADE_START=3.5 # LENGTH - FADE (bash has no decimal arithmetic)
BITRATE=128k

# Salamander's recording grid from C2 to C6: every three semitones.
NOTES=(C2 D#2 F#2 A2 C3 D#3 F#3 A3 C4 D#4 F#4 A4 C5 D#5 F#5 A5 C6)

ARCHIVE=$(realpath "$ARCHIVE")
cd "$(dirname "$0")/.."

if [ -d "$OUT" ] && [ -n "$(ls -A "$OUT")" ]; then
  echo "$OUT already has files. Published samples must not change: use a new version folder." >&2
  exit 1
fi

echo "Checking the archive's SHA-1..."
actual=$(sha1sum "$ARCHIVE" | cut -d' ' -f1)
if [ "$actual" != "$SHA1" ]; then
  echo "SHA-1 mismatch: expected $SHA1, got $actual" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

patterns=()
for note in "${NOTES[@]}"; do
  patterns+=("*/${note}v${VELOCITY}.wav")
done
echo "Extracting ${#NOTES[@]} notes at velocity ${VELOCITY}..."
tar -xjf "$ARCHIVE" -C "$work" --wildcards "${patterns[@]}"

mkdir -p "$OUT"
for note in "${NOTES[@]}"; do
  source=$(find "$work" -type f -name "${note}v${VELOCITY}.wav" | head -n 1)
  if [ -z "$source" ]; then
    echo "Missing ${note}v${VELOCITY}.wav in the archive" >&2
    exit 1
  fi
  # "#" would start a URL fragment, so sharps are written "s": D#2 -> Ds2.mp3.
  target="$OUT/${note/\#/s}.mp3"
  # Remove leading silence so every note starts on its attack, keep LENGTH
  # seconds with a fade-out, and encode without metadata. The bitexact flags
  # leave out the encoder's version string, so reruns give the same bytes.
  ffmpeg -nostdin -hide_banner -loglevel error \
    -i "$source" \
    -af "silenceremove=start_periods=1:start_threshold=-60dB,atrim=end=${LENGTH},afade=t=out:st=${FADE_START}:d=${FADE}" \
    -map_metadata -1 -id3v2_version 0 -write_id3v1 0 \
    -fflags +bitexact -flags:a +bitexact \
    -c:a libmp3lame -b:a "$BITRATE" \
    "$target"
  echo "  $target"
done

cat > "$OUT/LICENSE.txt" <<EOF
Piano samples: Salamander Grand Piano V3 by Alexander Holm.

Licence: Creative Commons Attribution 3.0 Unported (CC BY 3.0)
https://creativecommons.org/licenses/by/3.0/

Source: https://archive.org/details/SalamanderGrandPianoV3
File: SalamanderGrandPianoV3_44.1khz16bit.tar.bz2 (SHA-1 ${SHA1})

Changes made for Sonophile, by scripts/build-piano-samples.sh:
- Only the ${#NOTES[@]} notes from C2 to C6 (every three semitones) are used,
  at velocity layer ${VELOCITY} of 16.
- Leading silence was removed, each note was cut to its first ${LENGTH} seconds,
  and the last ${FADE} seconds fade out to silence.
- Converted from 44.1 kHz 16-bit WAV to ${BITRATE}bps stereo MP3, without
  metadata.
- Renamed to <note>.mp3, with sharps written as "s" (D#2 is Ds2.mp3).
EOF

echo "Done:"
du -ch "$OUT"/*.mp3 | tail -n 1
