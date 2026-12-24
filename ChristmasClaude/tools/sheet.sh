#!/bin/sh
# 把一轮截图拼成一张对照表：sh tools/sheet.sh r03 street dark tree …
cd "$(dirname "$0")/../captures/$1" || exit 1
shift
n=$#; set -- "$@"; in=""; f=""; i=0
for v in "$@"; do in="$in -i $v.jpg"; f="$f[$i]scale=800:500[a$i];"; i=$((i+1)); done
l=""; i=0; while [ $i -lt $n ]; do l="$l[a$i]"; i=$((i+1)); done
lay=""; i=0; while [ $i -lt $n ]; do lay="$lay$([ $i -gt 0 ] && echo '|')$((i%2*800))_$((i/2*500))"; i=$((i+1)); done
ffmpeg -y -loglevel error $in -filter_complex "$f${l}xstack=inputs=$n:layout=$lay" -frames:v 1 -q:v 3 sheet.jpg
