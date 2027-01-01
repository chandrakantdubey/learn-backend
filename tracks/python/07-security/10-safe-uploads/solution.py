import io
import os
import re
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


TYPES = {
    "png": ("png", "image/png"),
    "jpeg": ("jpg", "image/jpeg"),
    "pdf": ("pdf", "application/pdf"),
    "zip": ("zip", "application/zip"),
}
MIME_ALIASES = {"application/x-zip-compressed": "application/zip"}


def storage_name(kind, random):
    """A random name whose extension comes from the detected type, never from the client."""
    if kind not in TYPES:
        raise ValueError(f"unknown kind: {kind!r}")
    if not isinstance(random, (bytes, bytearray)) or len(random) != 16:
        raise ValueError("random must be 16 bytes")
    return bytes(random).hex() + "." + TYPES[kind][0]


# Removed outright: C0/C1 controls and invisible or bidirectional formatting characters.
_REMOVED = re.compile("[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]")


def _trim(s):
    return s.strip(" .")


def sanitize_display_name(name):
    s = re.split(r"[/\\]", str(name))[-1]
    s = re.sub(r"[ \t\r\n]+", " ", s)
    s = _REMOVED.sub("", s)
    s = re.sub(r'[<>:"|?*]', "_", s)
    s = _trim(s)
    s = _trim(s[:100])
    return s or "upload"


def detect_type(data):
    if not isinstance(data, (bytes, bytearray)):
        return None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"PK\x03\x04") or data.startswith(b"PK\x05\x06"):
        return "zip"
    return None


def validate_upload(declared_type, data):
    kind = detect_type(data)
    if kind is None:
        raise UploadError("unsupported", "content is not a supported type")
    declared = (declared_type or "").split(";")[0].strip().lower()
    declared = MIME_ALIASES.get(declared, declared)
    if declared != TYPES[kind][1]:
        raise UploadError("mismatch", f"declared {declared or '(none)'} but content is {TYPES[kind][1]}")
    return kind


def read_limited(chunks, max_bytes):
    """Stops pulling from `chunks` as soon as the limit is crossed."""
    out = bytearray()
    for chunk in chunks:
        out += chunk
        if len(out) > max_bytes:
            close = getattr(chunks, "close", None)
            if close:
                close()
            raise UploadError("too_large", f"upload exceeds {max_bytes} bytes")
    return bytes(out)


def safe_entry_name(name):
    """Returns the normalized relative name. A trailing "/" (directory) is kept."""

    def bad(why):
        return ArchiveError("path", f"unsafe entry name {name!r}: {why}")

    if not isinstance(name, str) or name == "":
        raise bad("empty")
    if "\0" in name:
        raise bad("NUL byte")
    unified = name.replace("\\", "/")
    if unified.startswith("/"):
        raise bad("absolute path")
    if re.match(r"[A-Za-z]:", unified):
        raise bad("drive letter")
    parts = []
    for part in unified.split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            if not parts:
                raise bad("escapes the destination")
            parts.pop()
        else:
            parts.append(part)
    if not parts:
        raise bad("no file name")
    return "/".join(parts) + ("/" if unified.endswith("/") else "")


_S_IFMT = 0o170000
_S_IFLNK = 0o120000


def _unix_mode(info):
    return info.external_attr >> 16 if info.create_system == 3 else 0


def extract_zip(zip_data, dest_dir, *, max_entries=100, max_total_bytes=10 * 1024 * 1024, max_ratio=100):
    with zipfile.ZipFile(io.BytesIO(zip_data)) as archive:
        infos = archive.infolist()
        if len(infos) > max_entries:
            raise ArchiveError("entries", f"more than {max_entries} entries")

        # Validate every header before reading or writing anything.
        plan = []
        seen = set()
        total = 0
        for info in infos:
            name = safe_entry_name(info.filename)
            if _unix_mode(info) & _S_IFMT == _S_IFLNK:
                raise ArchiveError("symlink", f"symlink entry {info.filename!r}")
            key = name.rstrip("/")
            if key in seen:
                raise ArchiveError("duplicate", f"duplicate entry {key!r}")
            seen.add(key)
            if info.file_size > 0 and (info.compress_size == 0 or info.file_size / info.compress_size > max_ratio):
                raise ArchiveError("ratio", f"entry {key!r} has a compression ratio above {max_ratio}")
            total += info.file_size
            if total > max_total_bytes:
                raise ArchiveError("size", f"archive expands beyond {max_total_bytes} bytes")
            plan.append((info, key, name.endswith("/")))

        # Inflate into memory (bounded by max_total_bytes) before writing anything.
        loaded = []
        for info, key, is_dir in plan:
            data = None
            if not is_dir:
                with archive.open(info) as f:
                    data = f.read(info.file_size + 1)
                if len(data) != info.file_size:
                    raise ArchiveError("size", f"entry {key!r} does not match its declared size")
            loaded.append((key, is_dir, data))

    root = os.path.abspath(dest_dir)
    os.makedirs(root, exist_ok=True)
    written = []
    for key, is_dir, data in loaded:
        target = os.path.abspath(os.path.join(root, key))
        if not target.startswith(root + os.sep):
            raise ArchiveError("path", f"entry {key!r} escapes the destination")
        if is_dir:
            os.makedirs(target, exist_ok=True)
        else:
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "xb") as f:
                f.write(data)
            written.append(key)
    return written
