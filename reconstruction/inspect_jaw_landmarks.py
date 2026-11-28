import cv2
import numpy as np
from utils.io import _load

# Load BFM landmark indices
bfm = _load("configs/bfm_noneck_v3.pkl")
keypoints = np.asarray(bfm["keypoints"]).reshape(68, 3)

# Load reconstructed mesh vertices
vertices = []

with open("examples/results/user_photo_obj.obj", encoding="utf-8") as file:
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

jaw_points = []

# Extract the 17 jawline landmarks
for i in range(17):
    vertex_id = int(keypoints[i, 0] // 3)
    x, y, z = vertices[vertex_id]

    # OBJ exporter reverses the image Y coordinate
    px = int(round(x))
    py = int(round(height - y))

    if 0 <= px < width and 0 <= py < height:
        jaw_points.append([px, py])

# Draw jawline contour
for i in range(len(jaw_points) - 1):
    cv2.line(
        image,
        tuple(jaw_points[i]),
        tuple(jaw_points[i + 1]),
        (0, 255, 255),
        2
    )

# Draw and label landmarks
for i, point in enumerate(jaw_points):
    color = (0, 255, 0) if i == 8 else (0, 0, 255)

    cv2.circle(image, tuple(point), 6, color, -1)
    cv2.putText(
        image,
        str(i),
        (point[0] + 8, point[1] - 8),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.5,
        (255, 255, 255),
        2
    )

output = "examples/results/user_photo_jaw_landmarks.jpg"

cv2.imwrite(output, image)

print("Landmark preview saved:", output)
print("Jawline landmarks:", len(jaw_points))
print("Landmark 8 is the chin centre.")