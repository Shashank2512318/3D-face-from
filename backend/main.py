
from pathlib import Path
from uuid import uuid4
import os
import shutil
import subprocess
import threading

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Project paths
PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent

UPLOAD_DIR = BACKEND_DIR / "uploads"
RESULT_DIR = BACKEND_DIR / "results"

RECON_DIR = PROJECT_ROOT / "reconstruction"
RECON_PYTHON = (
    Path.home()
    / "faceform-reconstruction-env"
    / "Scripts"
    / "python.exe"
)

RECON_INPUT_DIR = RECON_DIR / "examples" / "inputs"
RECON_OUTPUT_DIR = RECON_DIR / "examples" / "results"

# Prevent overlapping runs from clearing or overwriting each other.
RECONSTRUCTION_LOCK = threading.Lock()

# Create required directories
for directory in (
    UPLOAD_DIR,
    RESULT_DIR,
    RECON_INPUT_DIR,
    RECON_OUTPUT_DIR,
):
    directory.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="FACEFORM API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Make uploaded photographs and generated models accessible
app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_DIR)),
    name="uploads",
)

app.mount(
    "/results",
    StaticFiles(directory=str(RESULT_DIR)),
    name="results",
)

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def clear_previous_reconstruction_data():
    """Clear only transient upload/input/output files from the prior session."""
    transient_directories = (
        UPLOAD_DIR,
        RESULT_DIR,
        RECON_INPUT_DIR,
        RECON_OUTPUT_DIR,
    )

    for directory in transient_directories:
        directory.mkdir(parents=True, exist_ok=True)
        for item in directory.iterdir():
            try:
                if item.is_dir() and not item.is_symlink():
                    shutil.rmtree(item)
                else:
                    item.unlink(missing_ok=True)
            except OSError as exc:
                raise HTTPException(
                    status_code=500,
                    detail=f"Could not clear previous session data in {directory.name}: {exc}",
                ) from exc


@app.post("/cleanup")
def cleanup_session():
    """Delete transient files when the user starts a new session or leaves."""
    with RECONSTRUCTION_LOCK:
        clear_previous_reconstruction_data()
    return {"status": "success", "message": "Session files deleted."}


@app.get("/")
def home():
    return {
        "message": "FACEFORM API is running",
        "status": "success",
    }


@app.post("/upload")
def upload_photo(file: UploadFile = File(...)):
    extension = ALLOWED_TYPES.get(file.content_type)

    if not extension:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are supported.",
        )

    contents = file.file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Empty image.",
        )

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds 10 MB.",
        )

    # Generate a unique filename
    filename = f"{uuid4().hex}{extension}"

    # Save the original photograph
    saved_image = UPLOAD_DIR / filename
    saved_image.write_bytes(contents)

    # Prepare the reconstruction input
    reconstruction_input = RECON_INPUT_DIR / filename
    shutil.copy2(saved_image, reconstruction_input)

    # Expected OBJ output
    model_filename = f"{Path(filename).stem}_obj.obj"

    model_source = RECON_OUTPUT_DIR / model_filename
    model_destination = RESULT_DIR / model_filename

    # Run the pretrained reconstruction pipeline
    command = [
        str(RECON_PYTHON),
        "demo.py",
        "--config",
        "configs/mb1_120x120.yml",
        "--img_fp",
        f"examples/inputs/{filename}",
        "--opt",
        "obj",
        "--onnx",
    ]

    environment = os.environ.copy()
    environment["OMP_NUM_THREADS"] = "4"
    environment["KMP_DUPLICATE_LIB_OK"] = "True"

    try:
        process = subprocess.run(
            command,
            cwd=str(RECON_DIR),
            env=environment,
            capture_output=True,
            text=True,
            timeout=600,
            check=False,
        )

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=504,
            detail="3D reconstruction timed out.",
        )

    if process.returncode != 0:
        error_message = process.stderr or process.stdout

        raise HTTPException(
            status_code=500,
            detail=(
                "3D reconstruction failed:\n"
                + error_message[-5000:]
            ),
        )

    if not model_source.exists():
        raise HTTPException(
            status_code=500,
            detail="Reconstruction finished but OBJ file was not found.",
        )

    # Copy generated mesh into the backend results folder
    shutil.copy2(model_source, model_destination)


    # Generate landmarks for this specific reconstruction
    landmark_filename = f"{Path(filename).stem}_chin_landmarks.json"
    landmark_destination = RESULT_DIR / landmark_filename

    landmark_command = [
        str(RECON_PYTHON),
        str(BACKEND_DIR / "export_chin_landmarks.py"),
        "--obj",
        str(model_source),
        "--output",
        str(landmark_destination),
        "--view",
        "front",
    ]

    landmark_process = subprocess.run(
        landmark_command,
        cwd=str(RECON_DIR),
        env=environment,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )

    if landmark_process.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail="Landmark generation failed: " + landmark_process.stderr[-3000:],
        )


    return {
        "message": "Photograph reconstructed successfully",
        "status": "success",
        "filename": filename,
        "size_bytes": len(contents),
        "image_url": f"/uploads/{filename}",
        "model_url": f"/results/{model_filename}",
        "landmarks_url": f"/results/{landmark_filename}",
        "reconstruction_log": process.stdout[-2000:],
    }

def reconstruct_single_view(upload: UploadFile, view_name: str):
    """
    Save and reconstruct one photograph using the existing 3DDFA_V2 pipeline.
    """

    extension = ALLOWED_TYPES.get(upload.content_type)

    if not extension:
        raise HTTPException(
            status_code=400,
            detail=f"{view_name}: Only JPG, PNG and WEBP images are supported."
        )

    contents = upload.file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail=f"{view_name}: Uploaded image is empty."
        )

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"{view_name}: Image exceeds 10 MB."
        )

    # Give each photograph a unique filename.
    filename = f"{uuid4().hex}_{view_name}{extension}"

    saved_image = UPLOAD_DIR / filename
    saved_image.write_bytes(contents)

    reconstruction_input = RECON_INPUT_DIR / filename
    shutil.copy2(saved_image, reconstruction_input)

    # Expected OBJ output.
    model_filename = f"{Path(filename).stem}_obj.obj"

    model_source = RECON_OUTPUT_DIR / model_filename
    model_destination = RESULT_DIR / model_filename

    # Existing 3DDFA_V2 command.
    command = [
        str(RECON_PYTHON),
        "demo.py",
        "--config",
        "configs/mb1_120x120.yml",
        "--img_fp",
        f"examples/inputs/{filename}",
        "--opt",
        "obj",
        "--onnx",
    ]

    environment = os.environ.copy()
    environment["OMP_NUM_THREADS"] = "4"
    environment["KMP_DUPLICATE_LIB_OK"] = "True"

    try:
        process = subprocess.run(
            command,
            cwd=str(RECON_DIR),
            env=environment,
            capture_output=True,
            text=True,
            timeout=600,
            check=False,
        )

    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=504,
            detail=f"{view_name}: Reconstruction timed out."
        )

    if process.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=(
                f"{view_name}: Reconstruction failed:\n"
                + (process.stderr or process.stdout)[-3000:]
            )
        )

    if not model_source.exists():
        raise HTTPException(
            status_code=500,
            detail=f"{view_name}: Generated OBJ file was not found."
        )

    shutil.copy2(model_source, model_destination)

    # Generate landmarks for this specific reconstruction.
    landmark_filename = (
        f"{Path(filename).stem}_chin_landmarks.json"
    )

    landmark_destination = RESULT_DIR / landmark_filename

    landmark_command = [
        str(RECON_PYTHON),
        str(BACKEND_DIR / "export_chin_landmarks.py"),
        "--obj",
        str(model_source),
        "--output",
        str(landmark_destination),
        "--view",
        view_name,
    ]

    landmark_process = subprocess.run(
        landmark_command,
        cwd=str(RECON_DIR),
        env=environment,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )

    if landmark_process.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=(
                f"{view_name}: Landmark generation failed:\n"
                + landmark_process.stderr[-3000:]
            )
        )

    return {
        "view": view_name,
        "filename": filename,
        "image_url": f"/uploads/{filename}",
        "model_url": f"/results/{model_filename}",
        "landmarks_url": f"/results/{landmark_filename}",
        "reconstruction_log": process.stdout[-1000:],
    }


@app.post("/upload-multiview")
def upload_multiview(
    front_image: UploadFile = File(...),
    left_image: UploadFile = File(...),
    right_image: UploadFile = File(...),
):
    """
    Accept three facial photographs and reconstruct each independently.
    """

    with RECONSTRUCTION_LOCK:
        clear_previous_reconstruction_data()

        front_result = reconstruct_single_view(
            front_image, "front"
        )

        left_result = reconstruct_single_view(
            left_image, "left"
        )

        right_result = reconstruct_single_view(
            right_image, "right"
        )

        return {
            "message": "All three photographs reconstructed successfully.",
            "status": "success",
            "views": {
                "front": front_result,
                "left": left_result,
                "right": right_result,
            },
        }