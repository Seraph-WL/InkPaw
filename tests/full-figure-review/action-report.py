"""Reduce action-audit.cjs samples to joint measurements and two-camera contact sheets."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def measures(record):
    frames = record["samples"]
    xyz = np.array([s["points"] for s in frames])
    if not np.isfinite(xyz).all():
        raise ValueError(f"Non-finite landmark in {record['id']}")

    def point(name):
        return xyz[:, record["names"].index(name), :]

    def norm(v):
        return np.linalg.norm(v, axis=-1)

    def angle(a, b, c, side):
        u = point(a + side) - point(b + side)
        v = point(c + side) - point(b + side)
        return np.degrees(np.arccos(np.clip((u*v).sum(axis=1)/(norm(u)*norm(v)), -1, 1)))

    lengths = []
    for side in [".L", ".R"]:
        for upper, lower in [("ForeUpper", "ForeLower"), ("ForeLower", "ForePaw"),
                             ("HindUpper", "HindLower"), ("HindLower", "HindPaw")]:
            span = norm(point(upper + side) - point(lower + side))
            lengths.append(np.ptp(span) / span[0])
    row = {"max_limb_length_change_pct": round(100*max(lengths), 4), "action": record["id"], "label": record["label"], "frames": len(frames)}
    for side in [".L", ".R"]:
        for joint, chain in [
            ("elbow", ("ForeUpper", "ForeLower", "ForePaw")),
            ("carpus_to_pad", ("ForeLower", "ForePaw", "ToeContact")),
            ("stifle", ("HindUpper", "HindLower", "HindPaw")),
        ]:
            angles = angle(*chain, side)
            for key, value in [("min", angles.min()), ("max", angles.max())]:
                row[joint + side + "_" + key + "_deg"] = round(value, 2)
        for bone in ["Scapula", "ForeUpper", "ForeLower", "ToeContact", "HindPaw"]:
            trajectory = point(bone + side)
            row[bone + side + "_peak_step"] = round(norm(np.diff(trajectory, axis=0)).max(), 4)
            row[bone + side + "_vertical_span"] = round(np.ptp(trajectory[:, 1]), 4)
    relative = np.array([s["rotations"] for s in frames])
    dots = np.abs((relative * relative[0]).sum(axis=-1))
    for i, name in enumerate(["head", "neck", "chest", "ear.L", "ear.R",
                              "wrist.L", "wrist.R", "hock.L", "hock.R"]):
        # Angular distance from the first sampled local orientation.
        row[name + "_excursion_deg"] = round(np.degrees(2*np.arccos(np.clip(dots[:, i].min(), 0, 1))), 2)
    row["chest_peak_step"] = round(norm(np.diff(point("Chest"), axis=0)).max(), 4)
    tail = [point(f"Tail.0{i}") for i in range(1, 6)] + [point("TailContact")]
    length = sum(norm(b - a) for a, b in zip(tail, tail[1:]))
    row["tail_length_min"], row["tail_length_max"] = round(length.min(), 4), round(length.max(), 4)
    row["tail_tip_lateral_span"] = round(np.ptp(tail[-1][:, 0]), 4)
    row["blink_peak"] = round(max(s["blink"] for s in frames), 3)
    return row


def verify(record, metrics):
    name = record["id"]
    samples = record["samples"]
    def trajectory(bone):
        index = record["names"].index(bone)
        return np.array([s["points"][index] for s in samples])
    def require(condition, reason):
        if not condition:
            raise ValueError(f"{name}: {reason}")
    for frame, sample in enumerate(samples):
        if "contacts" in sample:
            require(not sample["contacts"], f"forepaw intersection in frame {frame}: {sample['contacts']}")
    require(metrics["max_limb_length_change_pct"] < .1, "a limb segment changed length")
    if name == "groom":
        offset = trajectory("ToeContact.L") - trajectory("Mark.Mouth")
        require(np.linalg.norm(offset, axis=1).min() < .14, "paw missed muzzle")
        require(np.any((offset[:, 0] > .26) & (offset[:, 1] > .10)), "paw missed cheek")
        require(metrics["ForeLower.L_peak_step"] < .24, "elbow jumped during face wash")
    if name == "knead":
        heights = [trajectory("ToeContact."+s)[20:95, 1] for s in "LR"]
        raised = [y - y.min() for y in heights]
        require(all(y.max() > .085 for y in raised), "both paws must take a turn")
        require(np.minimum(*raised).max() < .018, "both pads left their support")
        require(np.count_nonzero(np.diff(np.sign(heights[0]-heights[1]))) >= 3, "missing alternation")
    if name in ("resting", "sleeping", "sidelying", "turnaround", "drink", "snack", "stretch"):
        # First 250 ms at 24 Hz. A switch of IK pole used to displace an
        # elbow by ~0.14 scene units while the corresponding toe barely moved.
        for side in "LR":
            steps = np.diff(trajectory("ForeLower." + side)[:6], axis=0)
            require(np.linalg.norm(steps, axis=1).max() < .08, f"elbow {side} popped on entry")
    if name == "turnaround":
        require(max(metrics[f"stifle.{s}_max_deg"] for s in "LR") < 165, "hind stifle locked")
    if name == "drink":
        active = [s for s in samples if s["bowl"] is not None]
        require(len(active) > 24, "bowl was not held for a lapping cycle")
        require(np.max(np.ptp([s["bowl"] for s in active], axis=0)) < .002, "bowl followed head")
        mouth = record["names"].index("Mark.Mouth")
        require(min(np.linalg.norm(np.subtract(s["points"][mouth], s["bowl"])) for s in active) < .18,
                "muzzle stayed above bowl")
    if name in ["drag", "curious"]:
        require(metrics["chest_peak_step"] < .32, "chest snapped during mouse pickup")
    if name == "stretch":
        require(np.max(trajectory("Pelvis")[:, 1] - trajectory("Chest")[:, 1]) > .09,
                "haunches never rose above the chest")
    if name == "play":
        require(np.ptp(trajectory("Pelvis")[:, 1]) > .06, "pelvis stayed still through toy strikes")
    if name == "space":
        contact = [s for s in samples if s["space"] is not None]
        tip = record["names"].index("TailContact")
        require(contact and min(np.linalg.norm(np.subtract(s["points"][tip], s["space"])) for s in contact) < .01,
                "tail missed the pressed space bar")


def gallery(records, source, output, font_path):
    font = ImageFont.truetype(font_path, 24)
    for first in range(0, len(records), 8):
        group = records[first:first+8]
        for view in ["desk", "side"]:
            image = Image.new("RGB", (1920, len(group)*280), "#eee9e0")
            draw = ImageDraw.Draw(image)
            for i, record in enumerate(group):
                draw.text((10, i*280+3), record["label"], fill="#332f2a", font=font)
                suffix = "-side.png" if view == "side" else ".png"
                with Image.open(source/(record["id"]+suffix)) as strip:
                    image.paste(strip, (0, i*280+35))
            image.save(output/f"{view}-{first//8+1}.jpg", quality=88, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("samples", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--check", action="store_true", help="Check contacts, joint continuity and support")
    parser.add_argument("--font", default="/System/Library/Fonts/Hiragino Sans GB.ttc")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    # Label and order originate in the picker itself.
    records = sorted((json.loads(f.read_text()) for f in args.samples.glob("*.json")),
                     key=lambda record: record["order"])
    if not records:
        raise ValueError("No action samples")
    rows = [measures(r) for r in records]
    if args.check:
        for record, row in zip(records, rows):
            verify(record, row)
    with (args.output/"joints.csv").open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    gallery(records, args.samples, args.output, args.font)
    print(len(rows), "actions,", sum(row["frames"] for row in rows), "sampled frames")


if __name__ == "__main__":
    main()
