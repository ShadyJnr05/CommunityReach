from io import BytesIO
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError

from app.auth import require_staff

router = APIRouter()
UPLOADS = Path(__file__).resolve().parents[1] / "uploads"
MAX_BYTES = 5 * 1024 * 1024
FORMATS = {"JPEG", "PNG", "WEBP"}


def save_image(data: bytes, destination: Path) -> None:
    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in FORMATS or source.width * source.height > 24_000_000:
                raise ValueError("Unsupported image type or dimensions")
            image = ImageOps.exif_transpose(source)
            image.thumbnail((1600, 1600))
            mode = "RGBA" if image.has_transparency_data else "RGB"
            UPLOADS.mkdir(parents=True, exist_ok=True)
            image.convert(mode).save(destination, "WEBP", quality=85)
    except (UnidentifiedImageError, Image.DecompressionBombError, ValueError, OSError) as error:
        raise HTTPException(400, "Choose a valid JPEG, PNG or WebP image") from error


@router.post("/admin/images", status_code=201, dependencies=[Depends(require_staff)])
async def upload(request: Request):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Maximum image size is 5 MB")
        data.extend(chunk)
    image_id = uuid4()
    await run_in_threadpool(save_image, bytes(data), UPLOADS / f"{image_id}.webp")
    return {"url": f"/api/v1/images/{image_id}"}


@router.get("/images/{image_id}")
def get_image(image_id: UUID):
    path = UPLOADS / f"{image_id}.webp"
    if not path.is_file():
        raise HTTPException(404, "Image not found")
    return FileResponse(path, media_type="image/webp", headers={
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
    })
