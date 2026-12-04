#!/bin/zsh
# Build every character of the kit into out/ (specs/*.json + custom/*_build.py).
# Usage: ./build_all.sh [Name ...]   (no names = everything)
K=${0:A:h}; BL=$(python3 -c "import json;print(json.load(open('$K/kit.json'))['blender'])")
BODIES=$K/$(python3 -c "import json;print(json.load(open('$K/kit.json'))['bodies_dir'])")
mkdir -p $K/out
want=("$@")
for s in $K/specs/*.json; do
  n=${s:t:r}; [[ ${#want} -gt 0 && ${want[(ie)$n]} -gt ${#want} ]] && continue
  $BL -b --factory-startup -P $K/charkit/build.py -- $s --out $K/out 2>&1 | grep -E '^BUILT|Error|Traceback|unknown op' | sed "s/^/[$n] /"
done
build_custom() { n=$1; shift; [[ ${#want} -gt 0 && ${want[(ie)$n]} -gt ${#want} ]] && return; $BL -b --factory-startup -P "$@" 2>&1 | grep -E 'DONE|Error|Traceback' | sed "s/^/[$n] /"; }
build_custom Zeph  $K/custom/zeph_build.py  -- $K/out/Zeph.glb
build_custom Veyra $K/custom/veyra_build.py -- $K/out/Veyra.glb
build_custom Ordun $K/custom/ordun_build.py -- $BODIES/Adventurer.glb $K/out/Ordun.glb
python3 -I $K/pipeline/kit_manifest.py
