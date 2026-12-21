
import json
import numpy as np
from pathlib import Path

RESULTS = Path("results")

VIEWS = ["front", "left", "right"]


def inside_polygon(x, y, polygon):
    inside = False

    for i in range(len(polygon)):
        j = (i - 1) % len(polygon)
        xi, yi = polygon[i]
        xj, yj = polygon[j]

        if (yi > y) != (yj > y):
            cross_x = (xj - xi) * (y - yi) / (yj - yi) + xi
            if x < cross_x:
                inside = not inside

    return inside


def find_latest_pair(view):
    obj_files = list(RESULTS.glob(f"*_{view}_obj.obj"))

    if not obj_files:
        raise FileNotFoundError(f"No {view} OBJ found.")

    # Select the most recently modified OBJ.
    obj_path = max(obj_files, key=lambda p: p.stat().st_mtime)

    # Match the JSON using the same random filename prefix.
    prefix = obj_path.name.replace(f"_{view}_obj.obj", "")
    json_path = RESULTS / f"{prefix}_{view}_chin_landmarks.json"

    if not json_path.exists():
        raise FileNotFoundError(
            f"Landmark JSON missing for {obj_path.name}"
        )

    return obj_path, json_path


def main():
    for view in VIEWS:
        print(f"\n========== {view.upper()} ==========")

        obj_path, json_path = find_latest_pair(view)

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

        vertices = np.asarray(vertices)

        with open(json_path, encoding="utf-8") as file:
            data = json.load(file)

        landmarks = data["landmarks"]

        polygon = np.array([
            [landmarks[str(i)][0], landmarks[str(i)][1]]
            for i in data["chin_polygon_order"]
        ])

        print("OBJ:", obj_path.name)
        print("JSON:", json_path.name)
        print("Forward:", data["forward_sign"], data["forward_axis"])
        print("Width:", data.get("width_axis", "MISSING"))

        print("OBJ XY bounds:")
        print("Min:", vertices[:, :2].min(axis=0))
        print("Max:", vertices[:, :2].max(axis=0))

        print("Chin polygon bounds:")
        print("Min:", polygon.min(axis=0))
        print("Max:", polygon.max(axis=0))

        count = sum(
            inside_polygon(v[0], v[1], polygon)
            for v in vertices
        )

        print("Vertices inside chin polygon:", count)


if __name__ == "__main__":
    main()