# FACEFORM — Chin & Jawline Simulation

FACEFORM is a web-based facial modelling prototype that reconstructs facial geometry from three photographs and provides interactive controls for exploring chin and jawline shape adjustments.

> **Project status:** Prototype / active development. This repository documents the current implementation; it does not claim production readiness or clinical accuracy.

## Overview

The current workflow accepts three photographs: a **front view**, **left profile**, and **right profile**. The FastAPI backend processes each photograph independently through the 3DDFA_V2 reconstruction pipeline. It produces an OBJ mesh and a chin-landmark JSON file for each view. The React frontend displays the available views and applies interactive chin and jawline deformations.

**Important:** The three photographs are reconstructed as three separate outputs. The current implementation does not fuse them into one unified facial mesh.

## Current features

- Upload front, left-profile and right-profile photographs.
- Reconstruct each view using the 3DDFA_V2 pipeline.
- Generate an OBJ mesh and chin-landmark JSON for each reconstructed view.
- Switch between reconstructed views in the frontend.
- Adjust facial geometry using five controls:
  - Chin projection
  - Jaw width
  - Jawline definition
  - Chin height
  - Jaw angle

The upload interface accepts JPG, PNG and WEBP images, with a 10 MB limit per photograph.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, JavaScript |
| 3D rendering | Three.js, React Three Fiber, Drei |
| Backend API | Python, FastAPI |
| Face reconstruction | 3DDFA_V2, TDDFA ONNX |
| Face detection | FaceBoxes ONNX |
| Model output | OBJ meshes and JSON landmarks |

## Architecture and data flow

```text
User selects front / left / right photographs
                    |
                    v
          React + Vite frontend
                    |
                    | POST /upload-multiview
                    v
             FastAPI backend
                    |
          Processes each view separately
                    |
                    v
       3DDFA_V2 + FaceBoxes ONNX pipeline
                    |
          +---------+----------+
          |                    |
          v                    v
      OBJ mesh          Chin landmarks JSON
          |                    |
          +---------+----------+
                    |
                    v
       React 3D viewer and deformation controls
```

## Repository structure

```text
.
├── backend/
│   └── main.py                  # FastAPI endpoints and reconstruction orchestration
├── frontend/
│   ├── public/
│   │   └── models/              # Static landmark/model-related data
│   ├── src/
│   │   ├── App.jsx              # Main application and upload workflow
│   │   ├── FaceViewer.jsx       # 3D viewer
│   │   ├── chinDeformation.js   # Chin and jawline deformation logic
│   │   └── *.css                # Application styling
│   ├── package.json
│   └── vite.config.js
├── reconstruction/
│   ├── FaceBoxes/               # Face detection implementation
│   ├── configs/                 # 3DDFA configuration and supporting data
│   ├── examples/
│   │   ├── inputs/              # Runtime input photographs (not committed)
│   │   └── results/             # Runtime reconstruction outputs (not committed)
│   ├── weights/                 # Pretrained model files (not included in this repository)
│   ├── demo.py                  # 3DDFA_V2 reconstruction entry point
│   └── export_chin_landmarks.py # Landmark export utility
└── .gitignore
```

## Requirements

The project uses separate frontend and Python environments:

- Node.js and npm compatible with the Vite version in `frontend/package.json`.
- Python 3 and pip.
- Python packages listed in `reconstruction/requirements.txt`.
- Required 3DDFA_V2 configuration and pretrained model files.
- A locally configured Python interpreter path for the reconstruction process.

### Model files and configuration

The repository does **not** include the main 3DDFA_V2 pretrained ONNX model files. `reconstruction/weights/readme.md` lists upstream download links for the ONNX models. Download the model required by the selected configuration and place it in the expected `reconstruction/weights/` directory.

The backend invokes the reconstruction script with `configs/mb1_120x120.yml`. Confirm that this configuration file is present in your local reconstruction setup before running the backend. The checked-in repository snapshot may not contain every configuration or pretrained asset required for a clean setup.

The FaceBoxes detector weight file is included separately under `reconstruction/FaceBoxes/weights/`.

## Setup

The following describes the intended local development setup. A clean installation has not been verified from this repository snapshot, and the model/configuration prerequisites above must be satisfied first.

### 1. Clone the repository

```bash
git clone https://github.com/Shashank2512318/3D-face-from.git
cd 3D-face-from
```

### 2. Install frontend dependencies

```bash
cd frontend
npm install
npm run dev
```

The frontend currently sends API requests to `http://127.0.0.1:8001`. Keep the frontend development server running while the backend is running.

### 3. Prepare the Python environment

Create and activate a Python virtual environment from the repository root (Windows PowerShell commands):

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Install the reconstruction and backend dependencies:

```powershell
pip install -r reconstruction/requirements.txt
pip install fastapi uvicorn python-multipart
```

Depending on your platform, 3DDFA_V2 may also require native/Cython components to be built. Refer to `reconstruction/readme.md` and `reconstruction/build.sh` for upstream build instructions.

### 4. Configure the reconstruction interpreter

`backend/main.py` currently points to a Windows interpreter at:

```text
~/faceform-reconstruction-env/Scripts/python.exe
```

This is a machine-specific path. Before starting the backend, update `RECON_PYTHON` in `backend/main.py` to point to the Python executable in the environment where the reconstruction dependencies are installed. For the project-root `.venv` on Windows, this would be:

```text
<project-root>\.venv\Scripts\python.exe
```

### 5. Start the backend

From the repository root, after configuring the interpreter and obtaining the required model/configuration files:

```powershell
uvicorn backend.main:app --host 127.0.0.1 --port 8001 --reload
```

Check the API at `http://127.0.0.1:8001/`. The expected response is:

```json
{
  "message": "FACEFORM API is running",
  "status": "success"
}
```

### 6. Open the frontend

Run `npm run dev` from `frontend/` and open the local URL printed by Vite (typically `http://localhost:5173`).

## API endpoint

### `POST /upload-multiview`

Accepts three multipart form-data image fields:

| Field | Description |
|---|---|
| `front_image` | Front-facing photograph |
| `left_image` | Left-profile photograph |
| `right_image` | Right-profile photograph |

Each image is validated for JPG, PNG or WEBP content type and a maximum size of 10 MB. The backend processes the images sequentially and returns per-view image, OBJ and landmark URLs. The backend also contains a single-image `POST /upload` endpoint.

## Data handling and privacy

The current backend uploads photographs to the FastAPI server and writes copies to local runtime directories:

- `backend/uploads/`
- `reconstruction/examples/inputs/`

Generated meshes and landmark files are written to:

- `backend/results/`
- `reconstruction/examples/results/`

These runtime directories are excluded from Git by `.gitignore`. This does **not** mean photographs remain on the user's device: the current server-side reconstruction workflow sends selected photographs to the backend. Do not describe this implementation as on-device processing.

Before using real or personal photographs, ensure that users are clearly informed about this processing and that appropriate consent, access controls, retention and deletion practices are in place. The current repository should not be treated as having a completed production privacy workflow.

## Current limitations and validation status

- Each view is reconstructed independently; there is no multi-view mesh fusion in the current backend.
- Main 3DDFA_V2 pretrained weights and at least one referenced configuration are not included in the checked-in snapshot.
- The reconstruction interpreter path is currently machine-specific and must be configured locally.
- Only JPG, PNG and WEBP uploads are accepted; HEIC/HEIF is not currently supported.
- The repository does not establish clinical, surgical or measurement accuracy.
- Cross-device compatibility, mobile usability, performance, privacy controls and deformation quality require further testing.

## Acknowledgements and upstream work

FACEFORM uses the 3DDFA_V2 facial alignment/reconstruction codebase and its FaceBoxes detector components. Refer to the upstream project documentation and licenses in `reconstruction/` for attribution, usage conditions and model details.

- [3DDFA_V2 — cleardusk](https://github.com/cleardusk/3DDFA_V2)
- [FaceBoxes.PyTorch](https://github.com/zisianw/FaceBoxes.PyTorch)

## License

Review the license files included under `reconstruction/` and the licenses of all third-party libraries and pretrained model assets before redistribution. No separate top-level license for the complete FACEFORM application is specified in this repository snapshot.
