from __future__ import annotations

import base64
import io
import json
import os
import sys
import traceback
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent

# Ensure stdout/stderr are never None when launched via pythonw.exe from a GUI .exe
_LOG_FILE = BASE_DIR / "server.log"
if sys.stdout is None:
    sys.stdout = open(_LOG_FILE, "a", encoding="utf-8", buffering=1)
if sys.stderr is None:
    sys.stderr = open(_LOG_FILE, "a", encoding="utf-8", buffering=1)

import pymupdf
import uvicorn
from PIL import Image, ImageDraw
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.fonts import build_story_font_css, get_available_fonts
from backend.pdf_engine import PAGE_SIZES_PT, PDFEngine

STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="NitroWeb PDF Pro API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = PDFEngine()


class CreateBlankRequest(BaseModel):
    filename: str = "Nuevo_Documento.pdf"
    page_size: str = "A4"
    orientation: str = "portrait"
    num_pages: int = 1
    template: str = "blank"
    custom_width: Optional[float] = None
    custom_height: Optional[float] = None


class CreateFromHtmlRequest(BaseModel):
    filename: str = "Documento_Redactado.pdf"
    html_content: str
    page_size: str = "A4"
    orientation: str = "portrait"
    font_family: str = "Calibri"
    font_size: float = 11.5
    margin: float = 54.0


class EditTextRequest(BaseModel):
    original_bbox: Optional[List[float]] = None
    line_bboxes: Optional[List[List[float]]] = None
    target_bbox: List[float]
    html_content: str = ""
    plain_text: str = ""
    font_family: str = "Calibri"
    font_size: float = 11.0
    color: str = "#000000"
    align: str = "left"
    line_height: float = 1.25
    bg_color: Optional[str] = None
    border_color: Optional[str] = None
    border_width: float = 0.0
    padding: float = 0.0
    delete_only: bool = False


class InsertTextBoxRequest(BaseModel):
    bbox: List[float]
    html_content: str = ""
    plain_text: str = ""
    font_family: str = "Calibri"
    font_size: float = 12.0
    color: str = "#000000"
    align: str = "left"
    line_height: float = 1.3
    bg_color: Optional[str] = None
    border_color: Optional[str] = None
    border_width: float = 0.0
    opacity: float = 1.0
    padding: float = 4.0
    rotate: int = 0


class InsertImageRequest(BaseModel):
    bbox: List[float]
    image_data_url: str
    opacity: float = 1.0
    rotate: int = 0
    keep_proportion: bool = True


class EditImageRequest(BaseModel):
    action: str = "transform"  # transform | replace | delete
    xref: int = 0
    original_bbox: List[float]
    target_bbox: Optional[List[float]] = None
    image_data_url: Optional[str] = None


class InsertShapeRequest(BaseModel):
    shape_type: str
    bbox: Optional[List[float]] = None
    points: Optional[List[List[float]]] = None
    stroke_color: str = "#E35205"
    fill_color: Optional[str] = None
    stroke_width: float = 2.0
    opacity: float = 1.0
    dashed: bool = False


class AddAnnotationRequest(BaseModel):
    annot_type: str
    bbox: List[float]
    text: str = ""
    color: str = "#facc15"
    author: str = "Usuario"
    stamp_label: str = "APROBADO"
    uri: str = ""


class RedactRequest(BaseModel):
    bbox: List[float]
    fill_color: str = "#000000"


class FindReplaceRequest(BaseModel):
    query: str
    replacement: str = ""
    match_case: bool = False
    page_idx: Optional[int] = None


class PagesActionRequest(BaseModel):
    page_indices: List[int]
    angle: int = 90


class InsertBlankPageRequest(BaseModel):
    at_index: int = 0
    page_size: str = "Match"
    orientation: str = "portrait"
    template: str = "blank"


class ReorderRequest(BaseModel):
    new_order: List[int]


class WatermarkRequest(BaseModel):
    text: str
    font_family: str = "Arial"
    font_size: float = 48.0
    color: str = "#94a3b8"
    opacity: float = 0.28
    angle: float = -40.0
    page_indices: Optional[List[int]] = None


class HeaderFooterRequest(BaseModel):
    header_left: str = ""
    header_center: str = ""
    header_right: str = ""
    footer_left: str = ""
    footer_center: str = ""
    footer_right: str = ""
    font_family: str = "Calibri"
    font_size: float = 9.5
    color: str = "#475569"
    margin: float = 36.0
    page_indices: Optional[List[int]] = None


class MetadataRequest(BaseModel):
    title: str = ""
    author: str = ""
    subject: str = ""
    keywords: str = ""


class SecurityRequest(BaseModel):
    user_password: Optional[str] = None
    owner_password: Optional[str] = None
    allow_print: bool = True
    allow_copy: bool = True
    allow_modify: bool = True


class RenameRequest(BaseModel):
    filename: str


def _decode_data_url(data_url: str) -> bytes:
    if "," in data_url:
        _, b64 = data_url.split(",", 1)
    else:
        b64 = data_url
    return base64.b64decode(b64)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "app": "NitroWeb PDF Pro", "version": "1.0.0"}


@app.get("/api/fonts")
def list_fonts() -> Dict[str, Any]:
    fonts = get_available_fonts()
    return {
        "fonts": [{"id": f["id"], "name": f["name"], "category": f["category"], "styles": f["styles"]} for f in fonts],
        "page_sizes": list(PAGE_SIZES_PT.keys()),
    }


@app.post("/api/docs/open")
async def open_document(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
) -> JSONResponse:
    try:
        data = await file.read()
        info = engine.open_pdf(file.filename or "Documento.pdf", data, password=password)
        return JSONResponse(info)
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=f"No se pudo abrir el PDF: {exc}")


@app.post("/api/docs/create-blank")
def create_blank(req: CreateBlankRequest) -> JSONResponse:
    info = engine.create_blank_pdf(
        filename=req.filename,
        page_size=req.page_size,
        orientation=req.orientation,
        num_pages=req.num_pages,
        template=req.template,
        custom_width=req.custom_width,
        custom_height=req.custom_height,
    )
    return JSONResponse(info)


@app.post("/api/docs/create-from-html")
def create_from_html(req: CreateFromHtmlRequest) -> JSONResponse:
    info = engine.create_from_html(
        filename=req.filename,
        html_content=req.html_content,
        page_size=req.page_size,
        orientation=req.orientation,
        font_family=req.font_family,
        font_size=req.font_size,
        margin=req.margin,
    )
    return JSONResponse(info)


@app.post("/api/docs/create-from-images")
async def create_from_images(
    files: List[UploadFile] = File(...),
    filename: str = Form("Imagenes_Combinadas.pdf"),
) -> JSONResponse:
    try:
        imgs = [await f.read() for f in files]
        info = engine.create_from_images(filename, imgs)
        return JSONResponse(info)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error al convertir imágenes: {exc}")


@app.post("/api/docs/sample")
def create_sample_doc() -> JSONResponse:
    """Create a rich, realistic sample PDF so the user can test text editing immediately."""
    doc = pymupdf.open()
    p1 = doc.new_page(width=595.28, height=841.89)
    # Header banner
    p1.draw_rect(pymupdf.Rect(0, 0, 595.28, 92), fill=(0.08, 0.14, 0.25))
    p1.draw_rect(pymupdf.Rect(0, 92, 595.28, 96), fill=(0.89, 0.32, 0.02))

    font_css = build_story_font_css(["Calibri", "Arial", "Times New Roman", "Segoe UI", "Georgia"])
    p1.insert_htmlbox(
        pymupdf.Rect(48, 22, 547, 82),
        "<p style='color:#ffffff;font-size:20pt;font-weight:bold;'>INFORME EJECUTIVO DE PROYECTO</p>"
        "<p style='color:#cbd5e1;font-size:10.5pt;'>Documento de muestra editable — Prueba hacer doble clic sobre cualquier texto</p>",
        css=font_css + " body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; }",
    )

    p1.insert_htmlbox(
        pymupdf.Rect(48, 120, 547, 250),
        "<h2 style='color:#0f172a;font-size:15pt;margin:0 0 8pt 0;'>1. Resumen Ejecutivo</h2>"
        "<p style='color:#334155;font-size:11pt;line-height:1.45;'>Este documento ha sido diseñado para demostrar la edición profesional de texto en PDF con "
        "<b>tipografías reales</b>, estilos tipo Microsoft Word (negrita, cursiva, subrayado, colores, alineaciones) y preservación total del diseño gráfico original.</p>",
        css=font_css + " body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; }",
    )

    # Shaded callout box (to prove non-destructive text redaction preserves backgrounds!)
    p1.draw_rect(pymupdf.Rect(48, 270, 547, 365), fill=(0.95, 0.97, 1.0), color=(0.23, 0.51, 0.96), width=1.2)
    p1.insert_htmlbox(
        pymupdf.Rect(64, 282, 530, 355),
        "<p style='color:#1e3a8a;font-size:11.5pt;font-weight:bold;'>Nota destacada sobre fondo azul</p>"
        "<p style='color:#1e40af;font-size:10.5pt;line-height:1.4;'>Si editas este párrafo, el recuadro azul de fondo y su borde permanecen intactos gracias a la edición no destructiva de glifos.</p>",
        css=font_css + " body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; }",
    )

    p1.insert_htmlbox(
        pymupdf.Rect(48, 390, 547, 540),
        "<h2 style='color:#0f172a;font-size:15pt;margin:0 0 8pt 0;'>2. Características Clave</h2>"
        "<p style='color:#334155;font-size:11pt;line-height:1.5;'>• Edición directa de párrafos conservando imágenes, tablas y vectores.</p>"
        "<p style='color:#334155;font-size:11pt;line-height:1.5;'>• Selección de fuentes Windows (Calibri, Arial, Times New Roman, Georgia, Segoe UI, etc.).</p>"
        "<p style='color:#334155;font-size:11pt;line-height:1.5;'>• Herramientas de anotación, sellos, firma manuscrita, marcas de agua y seguridad AES-256.</p>",
        css=font_css + " body { font-family: 'Georgia', serif; margin: 0; }",
    )

    # Embedded sample chart image (demonstrates selecting, moving, resizing, replacing, or deleting images)
    chart_img = Image.new("RGBA", (320, 150), (248, 250, 252, 255))
    cd = ImageDraw.Draw(chart_img)
    cd.rounded_rectangle([0, 0, 319, 149], radius=12, outline=(203, 213, 225, 255), width=2)
    bars = [(36, 95, 72, 130, (37, 99, 235, 255)), (96, 65, 132, 130, (14, 165, 233, 255)), (156, 40, 192, 130, (227, 82, 5, 255)), (216, 22, 252, 130, (22, 163, 74, 255))]
    for bx0, by0, bx1, by1, col in bars:
        cd.rounded_rectangle([bx0, by0, bx1, by1], radius=4, fill=col)
    cd.line([(24, 130), (292, 130)], fill=(100, 116, 139, 255), width=2)
    chart_buf = io.BytesIO()
    chart_img.save(chart_buf, format="PNG")
    p1.insert_image(pymupdf.Rect(48, 560, 304, 680), stream=chart_buf.getvalue())

    p2 = doc.new_page(width=595.28, height=841.89)
    p2.insert_htmlbox(
        pymupdf.Rect(48, 54, 547, 220),
        "<h2 style='color:#0f172a;font-size:16pt;'>Página 2 — Organización y Revisión</h2>"
        "<p style='color:#475569;font-size:11pt;line-height:1.5;'>Puedes reordenar páginas arrastrando las miniaturas en el panel izquierdo, rotarlas, duplicarlas, insertar páginas nuevas o combinar otros archivos PDF.</p>",
        css=font_css + " body { font-family: 'Calibri', Arial, sans-serif; margin: 0; }",
    )

    data = doc.tobytes(garbage=2, deflate=True)
    doc.close()
    info = engine.open_pdf("Documento_Muestra_Pro.pdf", data)
    return JSONResponse(info)


@app.get("/api/docs/{doc_id}")
def get_doc(doc_id: str) -> JSONResponse:
    try:
        return JSONResponse(engine.get_doc_info(doc_id))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.delete("/api/docs/{doc_id}")
def close_doc(doc_id: str) -> JSONResponse:
    engine.close_doc(doc_id)
    return JSONResponse({"closed": True})


@app.post("/api/docs/{doc_id}/rename")
def rename_doc(doc_id: str, req: RenameRequest) -> JSONResponse:
    sess = engine.get_session(doc_id)
    name = req.filename.strip() or "Documento.pdf"
    if not name.lower().endswith(".pdf"):
        name += ".pdf"
    sess.filename = name
    return JSONResponse(engine.get_doc_info(doc_id))


@app.get("/api/docs/{doc_id}/pages/{page_idx}/render")
def render_page(
    doc_id: str,
    page_idx: int,
    scale: float = Query(2.0, ge=0.2, le=4.0),
    exclude_rects: Optional[str] = Query(None),
    exclude_mode: str = Query("text"),
) -> Response:
    try:
        parsed_rects = json.loads(exclude_rects) if exclude_rects else None
        png = engine.render_page_png(
            doc_id,
            page_idx,
            scale=scale,
            exclude_rects=parsed_rects,
            exclude_mode=exclude_mode,
        )
        return Response(content=png, media_type="image/png", headers={"Cache-Control": "no-store"})
    except (KeyError, IndexError) as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/docs/{doc_id}/pages/{page_idx}/elements")
def page_elements(doc_id: str, page_idx: int) -> JSONResponse:
    try:
        return JSONResponse(engine.get_page_elements(doc_id, page_idx))
    except (KeyError, IndexError) as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/edit-text")
def edit_text(doc_id: str, page_idx: int, req: EditTextRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.edit_text_block(doc_id, page_idx, req.model_dump()))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/insert-textbox")
def insert_textbox(doc_id: str, page_idx: int, req: InsertTextBoxRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.insert_text_box(doc_id, page_idx, req.model_dump()))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/insert-image")
def insert_image(doc_id: str, page_idx: int, req: InsertImageRequest) -> JSONResponse:
    try:
        img_bytes = _decode_data_url(req.image_data_url)
        return JSONResponse(
            engine.insert_image(
                doc_id,
                page_idx,
                req.bbox,
                img_bytes,
                opacity=req.opacity,
                rotate=req.rotate,
                keep_proportion=req.keep_proportion,
            )
        )
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/edit-image")
def edit_image(doc_id: str, page_idx: int, req: EditImageRequest) -> JSONResponse:
    try:
        payload: Dict[str, Any] = {
            "action": req.action,
            "xref": req.xref,
            "original_bbox": req.original_bbox,
            "target_bbox": req.target_bbox,
        }
        if req.image_data_url:
            payload["image_bytes"] = _decode_data_url(req.image_data_url)
        return JSONResponse(engine.edit_image_object(doc_id, page_idx, payload))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/insert-shape")
def insert_shape(doc_id: str, page_idx: int, req: InsertShapeRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.insert_shape(doc_id, page_idx, req.model_dump()))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/annotate")
def add_annotation(doc_id: str, page_idx: int, req: AddAnnotationRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.add_annotation(doc_id, page_idx, req.model_dump()))
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/docs/{doc_id}/pages/{page_idx}/annotations/{xref}")
def delete_annotation(doc_id: str, page_idx: int, xref: int) -> JSONResponse:
    return JSONResponse(engine.delete_annotation(doc_id, page_idx, xref))


@app.post("/api/docs/{doc_id}/pages/{page_idx}/redact")
def redact_area(doc_id: str, page_idx: int, req: RedactRequest) -> JSONResponse:
    return JSONResponse(engine.apply_redaction_area(doc_id, page_idx, req.bbox, req.fill_color))


@app.get("/api/docs/{doc_id}/search")
def search_text(doc_id: str, q: str = Query(""), match_case: bool = Query(False)) -> JSONResponse:
    return JSONResponse({"matches": engine.search_text(doc_id, q, match_case=match_case)})


@app.post("/api/docs/{doc_id}/find-replace")
def find_replace(doc_id: str, req: FindReplaceRequest) -> JSONResponse:
    try:
        return JSONResponse(
            engine.find_and_replace(
                doc_id,
                req.query,
                req.replacement,
                match_case=req.match_case,
                page_idx=req.page_idx,
            )
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/rotate")
def rotate_pages(doc_id: str, req: PagesActionRequest) -> JSONResponse:
    return JSONResponse(engine.rotate_pages(doc_id, req.page_indices, req.angle))


@app.post("/api/docs/{doc_id}/pages/insert-blank")
def insert_blank(doc_id: str, req: InsertBlankPageRequest) -> JSONResponse:
    return JSONResponse(
        engine.insert_blank_page(
            doc_id,
            at_index=req.at_index,
            page_size=req.page_size,
            orientation=req.orientation,
            template=req.template,
        )
    )


@app.post("/api/docs/{doc_id}/pages/{page_idx}/duplicate")
def duplicate_page(doc_id: str, page_idx: int) -> JSONResponse:
    return JSONResponse(engine.duplicate_page(doc_id, page_idx))


@app.post("/api/docs/{doc_id}/pages/delete")
def delete_pages(doc_id: str, req: PagesActionRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.delete_pages(doc_id, req.page_indices))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/pages/reorder")
def reorder_pages(doc_id: str, req: ReorderRequest) -> JSONResponse:
    try:
        return JSONResponse(engine.reorder_pages(doc_id, req.new_order))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/docs/{doc_id}/merge")
async def merge_pdf(
    doc_id: str,
    file: UploadFile = File(...),
    insert_at: Optional[int] = Form(None),
) -> JSONResponse:
    data = await file.read()
    return JSONResponse(engine.merge_pdf(doc_id, data, insert_at=insert_at))


@app.post("/api/docs/{doc_id}/extract")
def extract_pages(doc_id: str, req: PagesActionRequest) -> Response:
    data = engine.extract_pages(doc_id, req.page_indices)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="paginas_extraidas.pdf"'},
    )


@app.get("/api/docs/{doc_id}/split")
def split_pdf(doc_id: str, pages_per_chunk: int = Query(1, ge=1)) -> Response:
    data = engine.split_pdf_zip(doc_id, pages_per_chunk=pages_per_chunk)
    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="pdf_dividido.zip"'},
    )


@app.post("/api/docs/{doc_id}/watermark")
def add_watermark(doc_id: str, req: WatermarkRequest) -> JSONResponse:
    return JSONResponse(
        engine.add_watermark(
            doc_id,
            text=req.text,
            font_family=req.font_family,
            font_size=req.font_size,
            color=req.color,
            opacity=req.opacity,
            angle=req.angle,
            page_indices=req.page_indices,
        )
    )


@app.post("/api/docs/{doc_id}/header-footer")
def add_header_footer(doc_id: str, req: HeaderFooterRequest) -> JSONResponse:
    return JSONResponse(engine.add_header_footer(doc_id, **req.model_dump()))


@app.post("/api/docs/{doc_id}/metadata")
def update_metadata(doc_id: str, req: MetadataRequest) -> JSONResponse:
    return JSONResponse(engine.set_metadata(doc_id, req.title, req.author, req.subject, req.keywords))


@app.post("/api/docs/{doc_id}/security")
def update_security(doc_id: str, req: SecurityRequest) -> JSONResponse:
    return JSONResponse(
        engine.set_security(
            doc_id,
            user_password=req.user_password,
            owner_password=req.owner_password,
            allow_print=req.allow_print,
            allow_copy=req.allow_copy,
            allow_modify=req.allow_modify,
        )
    )


@app.post("/api/docs/{doc_id}/undo")
def undo(doc_id: str) -> JSONResponse:
    return JSONResponse(engine.undo(doc_id))


@app.post("/api/docs/{doc_id}/redo")
def redo(doc_id: str) -> JSONResponse:
    return JSONResponse(engine.redo(doc_id))


@app.get("/api/docs/{doc_id}/download")
def download_pdf(doc_id: str, optimize: bool = Query(False)) -> Response:
    fname, data = engine.save_pdf_bytes(doc_id, optimize=optimize)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.get("/api/docs/{doc_id}/export/images")
def export_images(doc_id: str, fmt: str = Query("png"), dpi: int = Query(150)) -> Response:
    fname, data, mime = engine.export_images_zip(doc_id, fmt=fmt, dpi=dpi)
    return Response(
        content=data,
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.get("/api/docs/{doc_id}/export/text")
def export_text(doc_id: str) -> Response:
    fname, text = engine.export_text(doc_id)
    return Response(
        content=text.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.get("/api/docs/{doc_id}/export/html")
def export_html(doc_id: str) -> Response:
    fname, html_str = engine.export_html(doc_id)
    return Response(
        content=html_str.encode("utf-8"),
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


# Serve compiled React SPA in production
if STATIC_DIR.exists():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        target = STATIC_DIR / full_path
        if full_path and target.exists() and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(STATIC_DIR / "index.html"))


if __name__ == "__main__":
    port = int(os.environ.get("EDITOR_PDF_PORT", "8765"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning", log_config=None)
