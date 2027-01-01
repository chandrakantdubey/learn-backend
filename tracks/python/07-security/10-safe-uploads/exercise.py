import io
import os
import zipfile


class UploadError(Exception):
    """An upload was refused. `code` is "unsupported", "mismatch" or "too_large"."""

    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


class ArchiveError(Exception):
    """An archive was refused. `code` is "path", "symlink", "duplicate", "ratio", "size" or "entries"."""

    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


def storage_name(kind, random):
    raise NotImplementedError("TODO: storage_name")


def sanitize_display_name(name):
    raise NotImplementedError("TODO: sanitize_display_name")


def detect_type(data):
    raise NotImplementedError("TODO: detect_type")


def validate_upload(declared_type, data):
    raise NotImplementedError("TODO: validate_upload")


def read_limited(chunks, max_bytes):
    raise NotImplementedError("TODO: read_limited")


def safe_entry_name(name):
    raise NotImplementedError("TODO: safe_entry_name")


def extract_zip(zip_data, dest_dir, *, max_entries=100, max_total_bytes=10 * 1024 * 1024, max_ratio=100):
    # Use zipfile.ZipFile(io.BytesIO(zip_data)) to list the entries, check them, then write the files.
    raise NotImplementedError("TODO: extract_zip")
