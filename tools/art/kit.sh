#!/bin/zsh
# Builds apps/web/public/kit.bin and dress.bin: four runs of Blender side by side, half a minute instead of one and a half.
cd ${0:A:h}/../..
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
part=$(mktemp -d)
b() { $blender -b --factory-startup --python-exit-code 1 -P tools/art/build.py -- $@ 2>&1 | grep -E "@@|Error|error"; return $pipestatus[1] }
jobs=()
b --late & jobs+=$!
for i in 0 1 2; do b --share $i/3 --to $part/$i & jobs+=$!; done
for j in $jobs; do wait $j || { echo "a part failed"; exit 1; }; done
b --join $part/0,$part/1,$part/2
rm -r $part
