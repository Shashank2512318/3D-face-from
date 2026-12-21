
import argparse
import json
import sys
import numpy as np

from pathlib import Path

# Locate the reconstruction project.
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
RECONSTRUCTION_ROOT = PROJECT_ROOT / "reconstruction"

import pickle


LANDMARK_IDS = list(range(17)) + [48, 54, 55, 56, 57, 58, 59]

CHIN_POLYGON_ORDER = (
    list(range(5, 12))
    + [54, 55, 56, 57, 58, 59, 48]
)

JAWLINE_POLYGON_ORDER = list(range(17))


VIEW_AXES = {
    "front": {
        "forward_axis": "z",
        "forward_sign": 1,
        "width_axis": "x"
    },
    "left": {
        "forward_axis": "x",
        "forward_sign": -1,
        "width_axis": "z"
    },
    "right": {
        "forward_axis": "x",
        "forward_sign": 1,
        "width_axis": "z"
    }
}


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument("--obj", required=True)
    parser.add_argument("--output", required=True)

    parser.add_argument(
        "--view",
        required=True,
        choices=["front", "left", "right"]
    )

    args = parser.parse_args()

    obj_path = Path(args.obj).resolve()
    output_path = Path(args.output).resolve()

    # Load BFM configuration using the existing reconstruction utility.
    bfm_path = RECONSTRUCTION_ROOT / "configs" / "bfm_noneck_v3.pkl"

    if not bfm_path.exists():
        raise FileNotFoundError(f"BFM configuration not found: {bfm_path}")

    if not obj_path.exists():
        raise FileNotFoundError(f"OBJ file not found: {obj_path}")

    with open(bfm_path, "rb") as file:
        bfm = pickle.load(file)

    keypoints = np.asarray(bfm["keypoints"]).reshape(68, 3)

    vertices = []

    with open(obj_path, encoding="utf-8") as file:
        for line in file:
            if line.startswith("v "):
                values = line.split()

                vertices.append([
                    float(values[1]),
                    float(values[2]),
                    float(values[3])
                ])

    vertices = np.asarray(vertices, dtype=np.float32)

    if len(vertices) == 0:
        raise ValueError("No vertices found in OBJ file.")

    landmarks = {}

    for landmark_id in LANDMARK_IDS:

        indices = keypoints[landmark_id]

        if not (
            indices[0] % 3 == 0
            and indices[1] == indices[0] + 1
            and indices[2] == indices[0] + 2
        ):
            raise ValueError(
                f"Invalid BFM indices for landmark {landmark_id}"
            )

        vertex_id = int(indices[0] // 3)

        if vertex_id >= len(vertices):
            raise ValueError(
                f"Invalid vertex index for landmark {landmark_id}"
            )

        landmarks[str(landmark_id)] = vertices[vertex_id].tolist()

    data = {
        **VIEW_AXES[args.view],
        "view": args.view,
        "chin_polygon_order": list(CHIN_POLYGON_ORDER),
        "jawline_polygon_order": JAWLINE_POLYGON_ORDER,
        "landmarks": landmarks
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)

    print("\nFacial landmarks generated successfully!")
    print("View:", args.view)
    print("OBJ:", obj_path.name)
    print("JSON:", output_path.name)
    print("Forward axis:", data["forward_axis"])
    print("Forward sign:", data["forward_sign"])
    print("Width axis:", data["width_axis"])
    print("Total landmarks:", len(landmarks))


if __name__ == "__main__":
    main()