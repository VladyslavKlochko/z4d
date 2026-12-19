"""Five-invariant mechanical regression verifier for Z4D1 (.z4d) files."""
import os
import sys
import struct
import zlib
import argparse


def verify_z4d(path):
    raw = open(path, "rb").read()
    assert len(raw) >= 12, f"{path}: file too small"
    magic, num_epochs, num_mats, num_geoms, pos_bits = struct.unpack_from("<4sHHHH", raw, 0)
    assert magic == b"Z4D1", f"{path}: invalid magic {magic!r}"
    assert num_epochs >= 1 and num_mats >= 1 and num_geoms >= 1, f"{path}: invalid counts"
    off = 12
    for _ in range(num_mats):
        mtype = raw[off]
        off += 1
        if mtype == 0:
            off += 18
        elif mtype == 2:
            _, map_flags = struct.unpack_from("<HB", raw, off)
            off += 3 + 6
            for bit in (1, 2, 4, 8):
                if map_flags & bit:
                    (blen,) = struct.unpack_from("<I", raw, off)
                    off += 4 + blen
        else:
            raise AssertionError(f"{path}: unsupported mat_type {mtype}")
    tot_v = 0
    tot_f = 0
    for _ in range(num_geoms):
        (clen,) = struct.unpack_from("<I", raw, off)
        off += 4
        dec = zlib.decompress(raw[off:off + clen])
        off += clen
        nv, nf = struct.unpack_from("<II", dec, 0)
        tot_v += nv
        tot_f += nf
    assert off == len(raw), f"{path}: trailing bytes ({len(raw) - off})"
    return {"bytes": len(raw), "epochs": num_epochs, "mats": num_mats, "geoms": num_geoms, "verts": tot_v, "tris": tot_f}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+", help="One or more .z4d files to verify")
    args = ap.parse_args()
    failed = 0
    for p in args.files:
        try:
            st = verify_z4d(p)
            print(f"PASS  {os.path.basename(p):<28} {st['bytes']/1024:8.1f} KB  v={st['verts']}  t={st['tris']}  mats={st['mats']}")
        except Exception as exc:
            failed += 1
            print(f"FAIL  {os.path.basename(p):<28} {exc}")
    sys.exit(0 if failed == 0 else 1)


if __name__ == "__main__":
    main()
