"""Write test-output/mocap-retarget/manifest.json from the original manifest plus the retarget reports.
Clip lists come from the exported GLBs themselves; clipGroundSpeed from the Knight report (same mocap for all)."""
import json, struct, os, sys

SRC = os.environ["SRC_MANIFEST"]
OUT = os.environ["OUT_DIR"]
m = json.load(open(SRC))


def clips(glb):
    b = open(glb, "rb").read()
    l = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + l])
    return sorted(a["name"] for a in j["animations"])


speeds = {}
sources = {}
for c in m["characters"]:
    c["clips"] = clips(os.path.join(OUT, c["file"]))
    rep = json.load(open(os.path.join(OUT, "reports", c["name"] + ".json")))
    c["weaponClass"] = rep.get("weapon_class")
    sources[c["name"]] = rep.get("sources", {})
    for k, v in rep["clips"].items():
        if isinstance(v, dict) and v.get("ground_speed"):
            speeds.setdefault(k, round(v["ground_speed"], 3))
m["clipGroundSpeed"].update(speeds)
m["source"] = "blender-local+mixamo-mocap"
m["mocap"] = {"provider": "Mixamo (Adobe)", "files": "mocap/mixamo, mocap/mixamo_skills, mocap/mixamo_npc",
              "perCharacterSources": sources}
json.dump(m, open(os.path.join(OUT, "manifest.json"), "w"), indent=2)
print("clips per character:", {c["name"]: len(c["clips"]) for c in m["characters"]})
print("clipGroundSpeed:", m["clipGroundSpeed"])
