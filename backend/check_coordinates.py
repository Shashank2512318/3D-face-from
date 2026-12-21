
import json
import numpy as np
from pathlib import Path

RESULTS = Path("results")

pairs = {
    "LEFT": (
        "840b710b55394a99a5d4278175020fd8_left_obj.obj",
        "840b710b55394a99a5d4278175020fd8_left_chin_landmarks.json"
    ),
    "RIGHT": (
        "a7784644655c416f881c80c73b987373_right_obj.obj",
        "a7784644655c416f881c80c73b987373_right_chin_landmarks.json"
    ),
    "FRONT": (
        "ece567f932154bf3bd044cb694220b24_front_obj.obj",
        "ece567f932154bf3bd044cb694220b24_front_chin_landmarks.json"
    )
}

for view, (obj_name, json_name) in pairs.items():
    vertices = []

    with open(RESULTS / obj_name, encoding="utf-8") as f:
        for line in f:
            if line.startswith("v "):
                values = line.split()
                vertices.append([
                    float(values[1]),
                    float(values[2]),
                    float(values[3])
                ])

    vertices = np.asarray(vertices)

    with open(RESULTS / json_name, encoding="utf-8") as f:
        data = json.load(f)

    landmarks = np.asarray(list(data["landmarks"].values()))

    print(f"\n========== {view} ==========")
    print("OBJ vertices:", len(vertices))
    print("OBJ min:", vertices.min(axis=0))
    print("OBJ max:", vertices.max(axis=0))
    print("Landmark min:", landmarks.min(axis=0))
    print("Landmark max:", landmarks.max(axis=0))