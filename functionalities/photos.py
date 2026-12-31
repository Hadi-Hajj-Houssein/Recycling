import io

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

MAX_BYTES = 6 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 40_000_000


def read_photo(upload: UploadFile) -> bytes:
    """Re-encodes the picture, which also removes hidden data such as the GPS position."""
    raw = upload.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Choose a photo smaller than 6 MB.")
    try:
        with Image.open(io.BytesIO(raw), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > Image.MAX_IMAGE_PIXELS:
                raise ValueError
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((1280, 1280))
            out = io.BytesIO()
            image.save(out, "WEBP", quality=80)
            return out.getvalue()
    except Exception:
        raise HTTPException(422, "That file isn't a photo we can read. Use JPG, PNG or WebP.")
