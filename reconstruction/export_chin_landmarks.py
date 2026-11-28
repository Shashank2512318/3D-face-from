
import argparse
import json
import numpy as np
from pathlib import Path
from utils.io import _load


# Complete lower-face landmark mapping
LANDMARK_IDS = (
    list(range(17))
    + [48, 54, 55, 56, 57, 58, 59]
)

# Existing chin boundary — preserve its ordering
CHIN_POLYGON_ORDER = (
    list(range(5, 12))
    + [54, 55, 56, 57, 58, 59, 48]
)

# Standard 68-point jawline contour
JAWLINE_POLYGON_ORDER = list(range(17))


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument("--obj", required=True)
    parser.add_argument("--output", required=True)

    args = parser.parse_args()

    bfm = _load("configs/bfm_noneck_v3.pkl")
    keypoints = np.asarray(bfm["keypoints"]).reshape(68, 3)

    vertices = []

    with open(args.obj, encoding="utf-8") as file:
        for line in file:
            if line.startswith("v "):
                values = line.split()

                vertices.append([
                    float(values[1]),
                    float(values[2]),
                    float(values[3])
                ])

    vertices = np.asarray(vertices, dtype=np.float32)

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

        landmarks[str(landmark_id)] = (
            vertices[vertex_id].tolist()
        )

    data = {
        "forward_axis": "z",
        "forward_sign": 1,
        "chin_polygon_order": list(CHIN_POLYGON_ORDER),
        "jawline_polygon_order": JAWLINE_POLYGON_ORDER,
        "landmarks": landmarks
    }

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)

    print("Facial landmarks generated:", output_path)
    print("Total landmarks:", len(landmarks))
    print("Jawline landmarks:", len(JAWLINE_POLYGON_ORDER))


if __name__ == "__main__":
    main()