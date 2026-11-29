#!/bin/sh
# Re-makes docs/readme/banner.avif: 420 stepped frames of banner.html (7 s at 60 fps, a seamless loop), a near-lossless master, then AV1.
set -e
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
node "$here/render.mjs" frames banner.html 880 320 60 7 "$tmp/frames"
ffmpeg -y -loglevel error -framerate 60 -i "$tmp/frames/f%04d.png" -c:v libx264 -crf 8 -preset slow -pix_fmt yuv444p "$tmp/master.mp4"
ffmpeg -y -loglevel error -i "$tmp/master.mp4" -vf "scale=1760:-2:flags=lanczos" -c:v libsvtav1 -preset 5 -crf 26 -pix_fmt yuv420p10le -r 60 "$here/../../banner.avif"
rm -rf "$tmp"
ls -la "$here/../../banner.avif"
