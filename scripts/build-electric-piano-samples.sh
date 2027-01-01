#!/usr/bin/env bash
# Builds the electric piano samples in public/samples/electric-piano/v1/ from
# the jRhodes3d mono FLAC set, so the committed MP3 files can be checked and
# reproduced.
#
#   1. Either pass a local directory containing the 12 pinned velocity-4 FLACs:
#        scripts/build-electric-piano-samples.sh path/to/jrhodes3d-flac
#      Or pass --download to fetch only those 12 FLACs from GitHub at the pinned commit.
#
# Needs sha256sum, ffmpeg (with libmp3lame), and curl (when --download is used).
#
# Published sample files are served as immutable (cached for a year), so this
# refuses to write into a folder that already has files. For new samples, set
# OUT to the next version (v2), keep v1, and update src/audio/instruments.ts.
set -euo pipefail

ARG=${1:?usage: scripts/build-electric-piano-samples.sh <dir|--download>}
COMMIT=4508215a0ec6613a2af19d6f4dc7b329e0e7bba0
BASE_URL="https://raw.githubusercontent.com/sfzinstruments/jlearman.jRhodes3d/${COMMIT}/jRhodes3d-mono"
OUT=public/samples/electric-piano/v1
VELOCITY=4 # of 5 velocity layers: warm mid-velocity without excessive bark
LENGTH=4 # seconds kept of each note
FADE=0.5 # seconds of fade-out at the end
FADE_START=3.5 # LENGTH - FADE (bash has no decimal arithmetic)
BITRATE=96k

# Note -> filename -> expected SHA-256 of the upstream FLAC at $COMMIT.
ENTRIES=(
  "B1:A_035__B1_4.flac:44d2c1dc0a14044ac68b7149bad9c69d00382b60b05109e4a562d8dfc47f5bfb"
  "E2:A_040__E2_4.flac:64ee63bff1638b9ba166f59ba1c82c8e257a8ddd523a42fb89b702197e70d522"
  "A2:A_045__A2_4.flac:9fccb2deba18b8a56493415d005b476dbca30c8b1541964d1ddbc02c36d9a2a2"
  "D3:A_050__D3_4.flac:f3ded88aae3f357e4d2f5471ea382fef2eb5cc96ab1a8b2b9080974b1cf66b02"
  "G3:A_055__G3_4.flac:8174c8d93c772854910832e3e37277c0d6c5d6272d6ec320d49301ce50674e70"
  "B3:A_059__B3_4.flac:ae6a68e5f98aeb0a0406b929e574906c786a7135cefd37c33c8ef124981d68df"
  "D4:A_062__D4_4.flac:0392a15abdbf8eb1c9fff7a1ab365180e318b014acc2220d8e792e5898b01114"
  "F4:A_065__F4_4.flac:98ae608b1971a800b6e45b9f58ce84eb8195c8603706b8b6665b23dd5eb12fd1"
  "B4:A_071__B4_4.flac:90880f068fac5cabb212e989f8caa7853863f87def80b2fbb3876e2d636360f9"
  "E5:A_076__E5_4.flac:80fcb37424c3f68aaeef750c2eb3f77eccd75ac80347b9d1d43161276e853569"
  "A5:A_081__A5_4.flac:16b763c27364166700f920cef191371d12498209293dd218cb90e94aa70e8924"
  "D6:A_086__D6_4.flac:57f8619c7f7527e88dcfbd70e04d19b21f75cb49e5f3e09b8a8779ef815d10d3"
)

if [ "$ARG" != "--download" ]; then
  ARG=$(realpath "$ARG")
fi

cd "$(dirname "$0")/.."

if [ -d "$OUT" ] && [ -n "$(ls -A "$OUT")" ]; then
  echo "$OUT already has files. Published samples must not change: use a new version folder." >&2
  exit 1
fi

work=""
if [ "$ARG" = "--download" ]; then
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  SRC_DIR="$work"
  echo "Downloading ${#ENTRIES[@]} pinned jRhodes3d FLACs..."
  for entry in "${ENTRIES[@]}"; do
    IFS=: read -r _note filename _sha <<< "$entry"
    curl -fsSL "${BASE_URL}/${filename}" -o "${SRC_DIR}/${filename}"
  done
else
  SRC_DIR="$ARG"
fi

echo "Verifying SHA-256 checksums for ${#ENTRIES[@]} FLACs..."
for entry in "${ENTRIES[@]}"; do
  IFS=: read -r _note filename expected_sha <<< "$entry"
  source="${SRC_DIR}/${filename}"
  if [ ! -f "$source" ]; then
    echo "Missing ${source}" >&2
    exit 1
  fi
  actual=$(sha256sum "$source" | cut -d' ' -f1)
  if [ "$actual" != "$expected_sha" ]; then
    echo "SHA-256 mismatch for ${filename}: expected ${expected_sha}, got ${actual}" >&2
    exit 1
  fi
done

mkdir -p "$OUT"
for entry in "${ENTRIES[@]}"; do
  IFS=: read -r note filename _sha <<< "$entry"
  source="${SRC_DIR}/${filename}"
  target="${OUT}/${note}.mp3"
  ffmpeg -nostdin -hide_banner -loglevel error \
    -i "$source" \
    -af "silenceremove=start_periods=1:start_threshold=-60dB,atrim=end=${LENGTH},afade=t=out:st=${FADE_START}:d=${FADE}" \
    -map_metadata -1 -id3v2_version 0 -write_id3v1 0 \
    -fflags +bitexact -flags:a +bitexact \
    -c:a libmp3lame -ac 1 -b:a "$BITRATE" \
    "$target"
  echo "  $target"
done

cat > "$OUT/LICENSE.txt" <<EOF
Electric piano samples: jRhodes3d (1977 Rhodes Mark I Stage 73) by Jeff Learman.

Licence: Creative Commons Attribution 4.0 International (CC BY 4.0)
https://creativecommons.org/licenses/by/4.0/

Source: https://github.com/sfzinstruments/jlearman.jRhodes3d
Pinned commit: ${COMMIT}
Files used: jRhodes3d-mono/A_035__B1_4.flac .. A_086__D6_4.flac (12 mono FLACs)

Changes made for Sonophile, by scripts/build-electric-piano-samples.sh:
- Selected the ${#ENTRIES[@]} notes from B1 to D6 (every 3 to 5 semitones) at
  velocity layer ${VELOCITY} of 5.
- Leading silence was removed, each note was cut to its first ${LENGTH} seconds
  (preserving natural shorter decay on high notes), and the last ${FADE} seconds
  fade out to silence.
- Converted from mono 16-bit FLAC to ${BITRATE}bps mono MP3, without metadata.
- Renamed to <note>.mp3.
EOF

echo "Done:"
du -ch "$OUT"/*.mp3 | tail -n 1
