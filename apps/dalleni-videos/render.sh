#!/usr/bin/env bash
# يجمع مشاهد كل فيديو بتلاشٍ قصير، مع مسار صوت صامت. يعمل على GitHub.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p out
for dir in slides/*/; do
  v=$(basename "$dir"); mapfile -t S < "$dir/secs.txt"; n=${#S[@]}
  args=(); filter=""
  for ((i=0;i<n;i++)); do f=$(printf '%s%02d.png' "$dir" "$i"); args+=(-loop 1 -framerate 30 -t "${S[$i]}" -i "$f"); filter+="[$i:v]format=yuv420p,setsar=1[v$i];"; done
  prev="v0"; offset=0
  for ((i=1;i<n;i++)); do
    offset=$(python3 -c "print(round($offset + ${S[$((i-1))]} - 0.35, 3))")
    filter+="[$prev][v$i]xfade=transition=fade:duration=0.35:offset=$offset[x$i];"; prev="x$i"
  done
  ffmpeg -v error -y "${args[@]}" -f lavfi -i anullsrc=r=44100:cl=mono -filter_complex "${filter%;}" -map "[$prev]" -map "$n:a" -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -c:a aac -b:a 32k -shortest -movflags +faststart "out/$v.mp4"
  echo "$v $(du -h "out/$v.mp4" | cut -f1)"
done
