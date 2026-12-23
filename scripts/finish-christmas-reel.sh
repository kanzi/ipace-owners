#!/usr/bin/env bash
# Local edit only. Never fetch private links or publish the result.
set -euo pipefail
if [[ $# != 2 || ! -f "$1" || "$2" != *.mp4 ]]; then
  echo "Usage: bash scripts/finish-christmas-reel.sh input.mp4 output.mp4" >&2
  exit 1
fi
assets="$(cd "$(dirname "$0")/../assets/instagram" && pwd)"
source_file="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
output_file="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
probe=(ffprobe -v error -select_streams v:0 -of default=nw=1:nk=1)
duration=$("${probe[@]}" -show_entries stream=duration "$source_file")
if ! awk -v t="$duration" 'BEGIN { exit !(t >= 7.95 && t <= 8.05) }'; then
  echo "Expected an eight-second source. No video was trimmed." >&2
  exit 1
fi

# Normalise to 24 fps. Hold the final source frame for any fractional gap.
ffmpeg -nostdin -hide_banner -loglevel error -n -i "$source_file" \
  -i "$assets/dramatisation.png" -loop 1 -framerate 24 -i "$assets/christmas-letter.png" \
  -filter_complex "
    [0:v]setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=decrease,
      pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=0.1,
      trim=end_frame=192[clip];
    [clip][1:v]overlay=x=70:y=260[scene];
    [2:v]trim=end_frame=96,setsar=1,format=yuv420p[card];
    [scene][card]concat=n=2:v=1:a=0[reel]" \
  -map '[reel]' -map '0:a:0?' -af 'asetpts=PTS-STARTPTS,atrim=end=8,afade=t=out:st=7.94:d=0.06,apad=whole_dur=12' \
  -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -c:a aac -ar 48000 -b:a 192k \
  -t 12 -movflags +faststart "$output_file"
