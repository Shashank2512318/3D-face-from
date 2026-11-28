
from .nms.py_cpu_nms import py_cpu_nms


def nms(dets, thresh):
    """Pure Python Non-Maximum Suppression."""

    if dets.shape[0] == 0:
        return []

    return py_cpu_nms(dets, thresh)