import cv2
import numpy as np
from utils.io import _load

# Load BFM landmarks
bfm = _load("configs/bfm_noneck_v3.pkl")
keypoints = np.asarray(bfm["keypoints"]).reshape(68, 3)

# Load reconstructed OBJ vertices
vertices = []

with open(
    "examples/results/user_photo_obj.obj",
    encoding="utf-8"
) as file:
    for line in file:
        if line.startswith("v "):
            values = line.split()
            vertices.append([
                float(values[1]),
                float(values[2]),
                float(values[3])
            ])

vertices = np.asarray(vertices)

# Load original photograph
image = cv2.imread("examples/inputs/user_photo.jpg")
height, width = image.shape[:2]

# Convert BFM indices into photograph coordinates
landmarks = []

for i in range(68):
    vertex_id = int(keypoints[i, 0] // 3)

    x, y, z = vertices[vertex_id]

    px = int(round(x))
    py = int(round(height - y))

    if not (0 <= px < width and 0 <= py < height):
        raise ValueError(f"Landmark {i} is outside the photograph")

    landmarks.append([px, py])

landmarks = np.asarray(landmarks, dtype=np.int32)

# Chin polygon:
# Lower jawline from left to right,
# followed by the lower boundary of the mouth.
chin_indices = list(range(5, 12)) + [
    54, 55, 56, 57, 58, 59, 48
]

polygon = landmarks[chin_indices].reshape(-1, 1, 2)

# Create translucent chin-region overlay
overlay = image.copy()

cv2.fillPoly(
    overlay,
    [polygon],
    (180, 70, 220)
)

image = cv2.addWeighted(
    overlay,
    0.25,
    image,
    0.75,
    0
)

# Draw the chin-region boundary
cv2.polylines(
    image,
    [polygon],
    True,
    (0, 255, 0),
    2
)

# Highlight jawline landmarks
for i in range(5, 12):
    point = tuple(landmarks[i])

    color = (0, 255, 255) if i == 8 else (0, 0, 255)

    cv2.circle(image, point, 5, color, -1)
    cv2.putText(
        image,
        str(i),
        (point[0] + 7, point[1] - 7),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.45,
        (255, 255, 255),
        1
    )

output = "examples/results/user_photo_chin_region.jpg"

cv2.imwrite(output, image)

print("Chin-region preview saved:", output)
print("Region boundaries verified:", len(polygon))