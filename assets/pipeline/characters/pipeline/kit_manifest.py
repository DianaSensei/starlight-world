"""Write out/manifest.json: every built character with its clips, size and spec/custom source."""
import json, struct, os, glob
K = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = {"characters": []}
for p in sorted(glob.glob(os.path.join(K, "out", "*.glb"))):
    b = open(p, "rb").read(); l = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + l])
    n = os.path.splitext(os.path.basename(p))[0]
    spec = os.path.join("specs", n + ".json")
    src = spec if os.path.exists(os.path.join(K, spec)) else f"custom/{n.lower()}_build.py"
    out["characters"].append({"name": n, "file": os.path.basename(p), "bytes": len(b), "joints": len(j["skins"][0]["joints"]) if j.get("skins") else 0,
                              "clips": sorted(a["name"] for a in j.get("animations", [])), "source": src})
json.dump(out, open(os.path.join(K, "out", "manifest.json"), "w"), indent=1)
print("MANIFEST", len(out["characters"]))
