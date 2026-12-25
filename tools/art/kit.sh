#!/bin/zsh
# Builds apps/web/public/kit.bin and dress.bin: six runs of Blender side by side, a minute or two instead of eight. Whoever plays meanwhile goes first.
cd ${0:A:h}/../..
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
part=$(mktemp -d)
b() { nice -n 10 $blender -b --factory-startup --python-exit-code 1 -P tools/art/build.py -- $@ 2>&1 | grep -E "@@|Error|error"; return $pipestatus[1] }
jobs=()
for i in 0 1 2; do
  b --share $i/3 --to $part/$i & jobs+=$!
  b --late --share $i/3 --to $part/d$i & jobs+=$!
done
for j in $jobs; do wait $j || { echo "a part failed"; exit 1; }; done
b --join $part/0,$part/1,$part/2,$part/d0,$part/d1,$part/d2
rm -r $part
