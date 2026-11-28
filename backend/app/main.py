from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import auth, content, images, opportunities, volunteers
from app.core.config import settings
from app.routers import health

app = FastAPI(title="CommunityReach API", version="0.1.0")

# CORS: only the listed websites may call the API from a browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router, prefix="/api/v1")
app.include_router(opportunities.router, prefix="/api/v1")
app.include_router(content.public, prefix="/api/v1")
app.include_router(content.admin, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1/admin")
app.include_router(images.router, prefix="/api/v1")
app.include_router(volunteers.router, prefix="/api/v1/volunteers")

frontend = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (frontend / "index.html").is_file():
    app.mount("/assets", StaticFiles(directory=frontend / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend_page(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "API route not found")
        if path == "community-volunteers.webp":
            return FileResponse(frontend / path, media_type="image/webp")
        return FileResponse(frontend / "index.html", headers={"Cache-Control": "no-cache"})
