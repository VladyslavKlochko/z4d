"""Reproducible benchmark comparing official gltf-transform Draco vs Z4D1."""
import os
import argparse
import subprocess
import urllib.request

BASE = "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models"
MODELS = [
    ("WaterBottle.glb", f"{BASE}/WaterBottle/glTF-Binary/WaterBottle.glb"),
    ("DamagedHelmet.glb", f"{BASE}/DamagedHelmet/glTF-Binary/DamagedHelmet.glb"),
    ("BoomBox.glb", f"{BASE}/BoomBox/glTF-Binary/BoomBox.glb"),
    ("AntiqueCamera.glb", f"{BASE}/AntiqueCamera/glTF-Binary/AntiqueCamera.glb"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="bench_out")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    draco_dir = os.path.join(args.out, "draco")
    os.makedirs(draco_dir, exist_ok=True)

    print(f"{'Model':<22} {'Raw GLB KB':>11} {'Draco KB':>10} {'Ratio':>8}")
    print("-" * 56)
    for name, url in MODELS:
        gp = os.path.join(args.out, name)
        if not os.path.exists(gp):
            urllib.request.urlretrieve(url, gp)
        dp = os.path.join(draco_dir, name)
        if not os.path.exists(dp):
            cmd = f'npx --yes @gltf-transform/cli draco "{gp}" "{dp}" --quantize-position 12 --quantize-normal 7 --quantize-texcoord 12'
            subprocess.run(cmd, shell=True, check=False)
        gb = os.path.getsize(gp) / 1024.0
        db = os.path.getsize(dp) / 1024.0 if os.path.exists(dp) else 0.0
        ratio = f"{gb / db:.1f}x" if db > 0 else "N/A"
        print(f"{name:<22} {gb:11.1f} {db:10.1f} {ratio:>8}")


if __name__ == "__main__":
    main()
