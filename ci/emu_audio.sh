#!/bin/bash
# يجهّز تلاوة الصفحة: يجلب صوت الآيات من السيرفر ويدمجها (عادية + أسرع بـ1.3) بصيغة 16 كيلوهرتز
set -e; mkdir -p ci/out ci/a; P=${1:-56}
# صفحة 56 = آل عمران 46–52 (الصفحة المختبَرة)؛ غيرها يُمرَّر قائمة آيات عبر AYAHS
AY=${AYAHS:-"003046 003047 003048 003049 003050 003051 003052"}
: > ci/a/list.txt
ffmpeg -loglevel error -f lavfi -i anullsrc=r=16000:cl=mono -t 0.3 -c:a pcm_s16le ci/a/gap.wav
for a in $AY; do
  curl -sf -o ci/a/$a.mp3 https://thabat.wardyat.net/audio-ab2/$a.mp3
  ffmpeg -loglevel error -y -i ci/a/$a.mp3 -ar 16000 -ac 1 -c:a pcm_s16le ci/a/$a.wav
  echo "file '$a.wav'" >> ci/a/list.txt; echo "file 'gap.wav'" >> ci/a/list.txt
done
ffmpeg -loglevel error -y -f concat -safe 0 -i ci/a/list.txt -c:a pcm_s16le ci/speech_normal.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=1.3" ci/speech_fast.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=1.6" ci/speech_fast16.wav
ffmpeg -loglevel error -y -i ci/speech_normal.wav -filter:a "atempo=2.0" ci/speech_fast20.wav
ls -la ci/*.wav
