from __future__ import annotations

import html as html_lib
import io
import math
import re
import threading
import uuid
import zipfile
from dataclasses import dataclass, field
from functools import wraps
from typing import Any, Dict, List, Optional, Tuple

import pymupdf
from PIL import Image

from .fonts import build_story_font_css, match_pdf_font, resolve_font_entry

PAGE_SIZES_PT: Dict[str, Tuple[float, float]] = {
    "A4": (595.28, 841.89),
    "Letter": (612.0, 792.0),
    "Legal": (612.0, 1008.0),
    "A3": (841.89, 1190.55),
    "A5": (419.53, 595.28),
    "Executive": (522.0, 756.0),
}


def hex_to_rgb01(hex_color: Optional[str], default: Tuple[float, float, float] = (0.0, 0.0, 0.0)) -> Tuple[float, float, float]:
    if not hex_color:
        return default
    c = hex_color.strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        return default
    try:
        return (int(c[0:2], 16) / 255.0, int(c[2:4], 16) / 255.0, int(c[4:6], 16) / 255.0)
    except ValueError:
        return default


def int_color_to_hex(color_int: int) -> str:
    r = (color_int >> 16) & 0xFF
    g = (color_int >> 8) & 0xFF
    b = color_int & 0xFF
    return f"#{r:02x}{g:02x}{b:02x}"


def _sanitize_html_for_story(raw_html: str) -> str:
    """
    Normalize browser contentEditable HTML into clean XHTML/HTML5 compatible with MuPDF Story.
    """
    if not raw_html:
        return ""
    s = raw_html.replace("&nbsp;", "&#160;")
    # Convert <div> blocks from contentEditable into <p>
    s = re.sub(r"<div(\s[^>]*)?>", lambda m: f"<p{m.group(1) or ''}>", s, flags=re.IGNORECASE)
    s = re.sub(r"</div>", "</p>", s, flags=re.IGNORECASE)
    # Self-close <br>
    s = re.sub(r"<br\s*/?>", "<br/>", s, flags=re.IGNORECASE)

    # Convert <font ...> attributes (color, face, size) from execCommand into <span> styles
    def _convert_font_tag(m: re.Match) -> str:
        attrs = m.group(1) or ""
        styles: List[str] = []
        cm = re.search(r'color=["\']([^"\']+)["\']', attrs, flags=re.IGNORECASE)
        if cm:
            styles.append(f"color:{cm.group(1)};")
        fm = re.search(r'face=["\']([^"\']+)["\']', attrs, flags=re.IGNORECASE)
        if fm:
            styles.append(f'font-family:"{fm.group(1)}";')
        sm = re.search(r'size=["\'](\d+)["\']', attrs, flags=re.IGNORECASE)
        if sm:
            size_map = {"1": "8pt", "2": "10pt", "3": "12pt", "4": "14pt", "5": "18pt", "6": "24pt", "7": "36pt"}
            styles.append(f"font-size:{size_map.get(sm.group(1), '12pt')};")
        return f'<span style="{"".join(styles)}">'

    s = re.sub(r"<font\s+([^>]*)>", _convert_font_tag, s, flags=re.IGNORECASE)
    s = re.sub(r"</font>", "</span>", s, flags=re.IGNORECASE)

    # Convert CSS font-size: Npx (if browser emitted px) to pt (1pt = 96/72 px)
    s = re.sub(
        r"font-size\s*:\s*([0-9]+(?:\.[0-9]+)?)px",
        lambda m: f"font-size:{round(float(m.group(1)) * 72.0 / 96.0, 2)}pt",
        s,
        flags=re.IGNORECASE,
    )
    # Replace &quot; inside style attributes with single quotes so CSS font-family stays valid
    s = re.sub(
        r'style="([^"]*)"',
        lambda m: 'style="' + m.group(1).replace("&quot;", "'") + '"',
        s,
        flags=re.IGNORECASE,
    )

    # Remove any script/style tags just in case
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", s, flags=re.IGNORECASE | re.DOTALL)
    return s


def _extract_html_fonts(html_str: str) -> List[str]:
    found = re.findall(r'font-family\s*:\s*["\']?([^;"\']+)', html_str or "", flags=re.IGNORECASE)
    out: List[str] = []
    for item in found:
        for part in item.split(","):
            tok = part.strip().strip('"').strip("'")
            if tok and tok not in out:
                out.append(tok)
    return out


def _build_font_css(
    font_family: str,
    font_size: float,
    color: str,
    align: str,
    line_height: float,
    bg_color: Optional[str] = None,
    padding: float = 0.0,
    extra_families: Optional[List[str]] = None,
) -> str:
    entry = resolve_font_entry(font_family)
    resolved_family = entry["id"] if entry else "Arial"
    families = [resolved_family]
    for fam in extra_families or []:
        if fam not in families:
            families.append(fam)
    font_css = build_story_font_css(families)
    bg_rule = f"background-color: {bg_color};" if bg_color and bg_color != "transparent" else ""
    pad_rule = f"padding: {padding}pt;" if padding > 0 else "padding: 0;"
    return f"""
{font_css}
html, body {{
    margin: 0;
    {pad_rule}
    font-family: "{resolved_family}", Arial, sans-serif;
    font-size: {font_size}pt;
    color: {color};
    text-align: {align};
    line-height: {line_height};
    white-space: pre-wrap;
    {bg_rule}
}}
p {{
    margin: 0;
    padding: 0;
}}
ul, ol {{
    margin: 0.15em 0 0.15em 1.2em;
    padding-left: 0.8em;
}}
li {{
    margin-bottom: 0.1em;
}}
"""


def _draw_page_template(page: pymupdf.Page, template: str) -> None:
    if not template or template == "blank":
        return
    rect = page.rect
    w, h = rect.width, rect.height
    shape = page.new_shape()
    if template == "lined":
        y = 72.0
        while y < h - 48:
            shape.draw_line((48, y), (w - 48, y))
            y += 24.0
        shape.finish(color=(0.82, 0.88, 0.96), width=0.6)
        shape.commit()
        margin_shape = page.new_shape()
        margin_shape.draw_line((72, 36), (72, h - 36))
        margin_shape.finish(color=(0.94, 0.72, 0.72), width=0.8)
        margin_shape.commit()
    elif template == "grid":
        step = 20.0
        x = step
        while x < w:
            shape.draw_line((x, 0), (x, h))
            x += step
        y = step
        while y < h:
            shape.draw_line((0, y), (w, y))
            y += step
        shape.finish(color=(0.88, 0.90, 0.94), width=0.45)
        shape.commit()
    elif template == "cornell":
        shape.draw_line((36, 84), (w - 36, 84))
        shape.draw_line((180, 84), (180, h - 108))
        shape.draw_line((36, h - 108), (w - 36, h - 108))
        shape.finish(color=(0.65, 0.72, 0.82), width=1.0)
        shape.commit()


@dataclass
class DocSession:
    doc_id: str
    filename: str
    pdf_bytes: bytes
    undo_stack: List[Tuple[str, bytes]] = field(default_factory=list)
    redo_stack: List[Tuple[str, bytes]] = field(default_factory=list)
    dirty: bool = False
    user_password: Optional[str] = None
    owner_password: Optional[str] = None
    permissions: Optional[Dict[str, bool]] = None

    def open_doc(self) -> pymupdf.Document:
        doc = pymupdf.open(stream=self.pdf_bytes, filetype="pdf")
        if doc.needs_pass and self.user_password:
            doc.authenticate(self.user_password)
        return doc

    def push_undo(self, label: str) -> None:
        self.undo_stack.append((label, self.pdf_bytes))
        if len(self.undo_stack) > 40:
            self.undo_stack.pop(0)
        self.redo_stack.clear()

    def commit_doc(self, doc: pymupdf.Document, label: str) -> None:
        self.push_undo(label)
        self.pdf_bytes = doc.tobytes(garbage=2, deflate=True)
        self.dirty = True


def _locked(fn):
    @wraps(fn)
    def wrapper(self, *args, **kwargs):
        with self._lock:
            return fn(self, *args, **kwargs)
    return wrapper


def _lock_all_methods(cls):
    for name, attr in list(cls.__dict__.items()):
        if callable(attr) and not name.startswith("_"):
            setattr(cls, name, _locked(attr))
    return cls


@_lock_all_methods
class PDFEngine:
    def __init__(self) -> None:
        self.sessions: Dict[str, DocSession] = {}
        self._lock = threading.RLock()

    def get_session(self, doc_id: str) -> DocSession:
        sess = self.sessions.get(doc_id)
        if not sess:
            raise KeyError(f"Documento no encontrado: {doc_id}")
        return sess

    def open_pdf(self, filename: str, data: bytes, password: Optional[str] = None) -> Dict[str, Any]:
        doc = pymupdf.open(stream=data, filetype="pdf")
        if doc.needs_pass:
            if not password:
                raise PermissionError("PASSWORD_REQUIRED")
            if not doc.authenticate(password):
                raise PermissionError("INVALID_PASSWORD")
        # Normalize to unprotected in-memory working copy while remembering password settings if user wants to keep them
        clean_bytes = doc.tobytes(garbage=1, deflate=True)
        doc.close()

        doc_id = str(uuid.uuid4())
        sess = DocSession(
            doc_id=doc_id,
            filename=filename or "Documento.pdf",
            pdf_bytes=clean_bytes,
            user_password=password,
            dirty=False,
        )
        self.sessions[doc_id] = sess
        return self.get_doc_info(doc_id)

    def create_blank_pdf(
        self,
        filename: str = "Nuevo_Documento.pdf",
        page_size: str = "A4",
        orientation: str = "portrait",
        num_pages: int = 1,
        template: str = "blank",
        custom_width: Optional[float] = None,
        custom_height: Optional[float] = None,
    ) -> Dict[str, Any]:
        w, h = PAGE_SIZES_PT.get(page_size, PAGE_SIZES_PT["A4"])
        if page_size == "Custom" and custom_width and custom_height:
            w, h = float(custom_width), float(custom_height)
        if orientation == "landscape" and w < h:
            w, h = h, w
        elif orientation == "portrait" and w > h:
            w, h = h, w

        doc = pymupdf.open()
        for _ in range(max(1, min(num_pages, 50))):
            page = doc.new_page(width=w, height=h)
            _draw_page_template(page, template)

        data = doc.tobytes(garbage=2, deflate=True)
        doc.close()

        doc_id = str(uuid.uuid4())
        self.sessions[doc_id] = DocSession(
            doc_id=doc_id,
            filename=filename if filename.lower().endswith(".pdf") else f"{filename}.pdf",
            pdf_bytes=data,
            dirty=True,
        )
        return self.get_doc_info(doc_id)

    def create_from_images(self, filename: str, images: List[bytes]) -> Dict[str, Any]:
        doc = pymupdf.open()
        for img_bytes in images:
            with Image.open(io.BytesIO(img_bytes)) as im:
                iw, ih = im.size
                # Convert to PDF points assuming 96 DPI capped comfortably to A4-ish scale if huge
                w_pt = iw * 72.0 / 96.0
                h_pt = ih * 72.0 / 96.0
                if w_pt > 1200:
                    ratio = 841.89 / max(w_pt, h_pt)
                    w_pt *= ratio
                    h_pt *= ratio
            page = doc.new_page(width=w_pt, height=h_pt)
            page.insert_image(page.rect, stream=img_bytes)

        data = doc.tobytes(garbage=2, deflate=True)
        doc.close()
        doc_id = str(uuid.uuid4())
        self.sessions[doc_id] = DocSession(
            doc_id=doc_id,
            filename=filename if filename.lower().endswith(".pdf") else f"{filename}.pdf",
            pdf_bytes=data,
            dirty=True,
        )
        return self.get_doc_info(doc_id)

    def create_from_html(
        self,
        filename: str,
        html_content: str,
        page_size: str = "A4",
        orientation: str = "portrait",
        font_family: str = "Calibri",
        font_size: float = 11.5,
        margin: float = 54.0,
    ) -> Dict[str, Any]:
        w, h = PAGE_SIZES_PT.get(page_size, PAGE_SIZES_PT["A4"])
        if orientation == "landscape" and w < h:
            w, h = h, w
        css = _build_font_css(
            font_family, font_size, "#1e293b", "left", 1.45,
            extra_families=_extract_html_fonts(html_content),
        )
        body_html = _sanitize_html_for_story(html_content) or "<p></p>"

        buf = io.BytesIO()
        writer = pymupdf.DocumentWriter(buf)
        story = pymupdf.Story(html=body_html, user_css=css)
        mediabox = pymupdf.Rect(0, 0, w, h)
        where = pymupdf.Rect(margin, margin, w - margin, h - margin)

        more = True
        while more:
            dev = writer.begin_page(mediabox)
            more, _ = story.place(where)
            story.draw(dev)
            writer.end_page()
        writer.close()

        doc = pymupdf.open(stream=buf.getvalue(), filetype="pdf")
        try:
            doc.subset_fonts()
        except Exception:
            pass
        data = doc.tobytes(garbage=2, deflate=True)
        doc.close()
        doc_id = str(uuid.uuid4())
        self.sessions[doc_id] = DocSession(
            doc_id=doc_id,
            filename=filename if filename.lower().endswith(".pdf") else f"{filename}.pdf",
            pdf_bytes=data,
            dirty=True,
        )
        return self.get_doc_info(doc_id)

    def get_doc_info(self, doc_id: str) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        pages = []
        for idx in range(doc.page_count):
            page = doc[idx]
            r = page.rect
            pages.append(
                {
                    "index": idx,
                    "width": round(r.width, 2),
                    "height": round(r.height, 2),
                    "rotation": page.rotation,
                }
            )
        meta = doc.metadata or {}
        toc = [{"level": lvl, "title": title, "page": pno} for lvl, title, pno in doc.get_toc()]
        info = {
            "doc_id": sess.doc_id,
            "filename": sess.filename,
            "page_count": doc.page_count,
            "pages": pages,
            "metadata": {
                "title": meta.get("title", ""),
                "author": meta.get("author", ""),
                "subject": meta.get("subject", ""),
                "keywords": meta.get("keywords", ""),
                "creator": meta.get("creator", ""),
                "producer": meta.get("producer", ""),
            },
            "toc": toc,
            "file_size": len(sess.pdf_bytes),
            "dirty": sess.dirty,
            "can_undo": len(sess.undo_stack) > 0,
            "can_redo": len(sess.redo_stack) > 0,
            "undo_label": sess.undo_stack[-1][0] if sess.undo_stack else None,
            "redo_label": sess.redo_stack[-1][0] if sess.redo_stack else None,
            "has_password": bool(sess.user_password or sess.owner_password),
        }
        doc.close()
        return info

    def render_page_png(
        self,
        doc_id: str,
        page_idx: int,
        scale: float = 2.0,
        exclude_rects: Optional[List[List[float]]] = None,
        exclude_mode: str = "text",
    ) -> bytes:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        if page_idx < 0 or page_idx >= doc.page_count:
            doc.close()
            raise IndexError("Página fuera de rango")
        page = doc[page_idx]
        if exclude_rects:
            for rbox in exclude_rects:
                if len(rbox) == 4:
                    rr = pymupdf.Rect(rbox)
                    if exclude_mode == "text" and rr.height > 4:
                        rr = pymupdf.Rect(rr.x0, rr.y0 + 0.3, rr.x1, rr.y1 - 0.3)
                    page.add_redact_annot(rr, fill=None)
            if exclude_mode == "image":
                page.apply_redactions(
                    images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
                    graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                    text=pymupdf.PDF_REDACT_TEXT_NONE,
                )
            else:
                page.apply_redactions(
                    images=pymupdf.PDF_REDACT_IMAGE_NONE,
                    graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                )
        clamped_scale = max(0.2, min(scale, 4.0))
        pix = page.get_pixmap(matrix=pymupdf.Matrix(clamped_scale, clamped_scale), alpha=False)
        out = pix.tobytes("png")
        doc.close()
        return out

    def get_page_elements(self, doc_id: str, page_idx: int) -> Dict[str, Any]:
        """Extract editable text blocks (with Word-like styling), images, links, and annotations."""
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]
        text_dict = page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)
        blocks_out: List[Dict[str, Any]] = []

        for b_idx, block in enumerate(text_dict.get("blocks", [])):
            if block.get("type") != 0:
                continue
            lines = block.get("lines", [])
            if not lines:
                continue

            bx0, by0, bx1, by1 = block["bbox"]
            line_bboxes: List[List[float]] = []
            plain_lines: List[str] = []
            line_htmls: List[str] = []

            font_votes: Dict[str, float] = {}
            size_votes: Dict[float, float] = {}
            color_votes: Dict[str, float] = {}
            bold_weight = 0.0
            italic_weight = 0.0
            total_chars = 0.0

            line_x_starts: List[float] = []
            line_x_ends: List[float] = []
            first_origin_y: Optional[float] = None

            for line in lines:
                spans = line.get("spans", [])
                if not spans:
                    continue
                lx0, ly0, lx1, ly1 = line["bbox"]

                span_htmls: List[str] = []
                line_plain_parts: List[str] = []
                prev_sp_x1: Optional[float] = None

                for sp in spans:
                    txt = sp.get("text", "").replace("\xa0", " ")
                    txt = (
                        txt.replace("\ufb01", "fi")
                        .replace("\ufb02", "fl")
                        .replace("\ufb00", "ff")
                        .replace("\ufb03", "ffi")
                        .replace("\ufb04", "ffl")
                    )
                    if not txt:
                        continue

                    if first_origin_y is None and sp.get("origin"):
                        first_origin_y = float(sp["origin"][1])

                    finfo = match_pdf_font(sp.get("font", ""))
                    flags = sp.get("flags", 0)
                    is_bold = bool(finfo["bold"]) or bool(flags & 16)
                    is_italic = bool(finfo["italic"]) or bool(flags & 2)
                    fsize = round(float(sp.get("size", 11.0)), 1)
                    fcol = int_color_to_hex(int(sp.get("color", 0)))
                    ffam = str(finfo["family"])

                    # Preserve visual horizontal gap between spans on the same line
                    sp_bbox = sp.get("bbox")
                    if sp_bbox and prev_sp_x1 is not None:
                        gap = sp_bbox[0] - prev_sp_x1
                        if gap > max(1.5, fsize * 0.22):
                            prev_ended_space = line_plain_parts and line_plain_parts[-1].endswith(" ")
                            cur_starts_space = txt.startswith(" ")
                            if not prev_ended_space and not cur_starts_space:
                                spaces_count = max(1, min(12, round(gap / max(2.5, fsize * 0.28))))
                                spacer = " " * spaces_count
                                line_plain_parts.append(spacer)
                                span_htmls.append(spacer)
                    if sp_bbox:
                        prev_sp_x1 = sp_bbox[2]

                    char_len = max(1, len(txt.strip()))
                    font_votes[ffam] = font_votes.get(ffam, 0.0) + char_len
                    size_votes[fsize] = size_votes.get(fsize, 0.0) + char_len
                    color_votes[fcol] = color_votes.get(fcol, 0.0) + char_len
                    if is_bold:
                        bold_weight += char_len
                    if is_italic:
                        italic_weight += char_len
                    total_chars += char_len

                    line_plain_parts.append(txt)
                    escaped = html_lib.escape(txt)
                    style_bits = f"font-family:'{ffam}';font-size:{fsize}pt;color:{fcol};"
                    inner = f'<span style="{style_bits}">{escaped}</span>'
                    if is_bold:
                        inner = f"<b>{inner}</b>"
                    if is_italic:
                        inner = f"<i>{inner}</i>"
                    span_htmls.append(inner)

                line_text = "".join(line_plain_parts)
                if not line_text.strip():
                    continue
                line_bboxes.append([round(lx0, 2), round(ly0, 2), round(lx1, 2), round(ly1, 2)])
                line_x_starts.append(lx0)
                line_x_ends.append(lx1)
                plain_lines.append(line_text)
                line_htmls.append("".join(span_htmls))

            if not plain_lines:
                continue

            dom_font = max(font_votes, key=font_votes.get) if font_votes else "Arial"
            dom_size = max(size_votes, key=size_votes.get) if size_votes else 11.0
            dom_color = max(color_votes, key=color_votes.get) if color_votes else "#000000"
            dom_bold = (bold_weight / max(1.0, total_chars)) > 0.6
            dom_italic = (italic_weight / max(1.0, total_chars)) > 0.6

            # Infer alignment across multi-line block
            align = "left"
            if len(line_x_starts) >= 2:
                block_w = max(1.0, bx1 - bx0)
                left_diffs = [abs(x - bx0) for x in line_x_starts]
                right_diffs = [abs(bx1 - x) for x in line_x_ends]
                centers = [(s + e) / 2.0 for s, e in zip(line_x_starts, line_x_ends)]
                block_center = (bx0 + bx1) / 2.0
                center_diffs = [abs(c - block_center) for c in centers]
                if max(center_diffs) < 4.0 and max(left_diffs) > 3.0 and max(right_diffs) > 3.0:
                    align = "center"
                elif max(right_diffs) < 3.0 and max(left_diffs) > 4.0:
                    align = "right"
                elif block_w > 120 and sum(1 for d in right_diffs[:-1] if d < 4.0) >= max(1, len(right_diffs) - 1) and max(left_diffs) < 3.0:
                    align = "justify"

            # Estimate line height accurately from line-to-line vertical pitch
            est_lh = 1.25
            if len(line_bboxes) >= 2:
                gaps = [line_bboxes[i + 1][1] - line_bboxes[i][1] for i in range(len(line_bboxes) - 1)]
                positive_gaps = [g for g in gaps if g > dom_size * 0.7]
                if positive_gaps and dom_size > 0:
                    med_gap = sorted(positive_gaps)[len(positive_gaps) // 2]
                    if 0.9 <= (med_gap / dom_size) <= 2.4:
                        est_lh = round(med_gap / dom_size, 2)

            # Group lines cleanly using <br/> inside <p> (adding extra <br/> for blank-line gaps)
            html_segments: List[str] = [line_htmls[0]]
            for i in range(1, len(line_htmls)):
                pitch = line_bboxes[i][1] - line_bboxes[i - 1][1]
                expected_pitch = dom_size * est_lh
                if expected_pitch > 0 and pitch > expected_pitch * 1.6:
                    extra_breaks = max(1, min(4, round(pitch / expected_pitch) - 1))
                    html_segments.append("<br/>" * extra_breaks)
                html_segments.append(line_htmls[i])
            block_html = f'<p>{"<br/>".join(html_segments)}</p>'.replace("<br/><br/>", "<br/>") if False else "<p>"
            # Build accurately with explicit separator list
            parts_with_breaks: List[str] = [line_htmls[0]]
            for i in range(1, len(line_htmls)):
                pitch = line_bboxes[i][1] - line_bboxes[i - 1][1]
                expected_pitch = max(6.0, dom_size * est_lh)
                if pitch > expected_pitch * 1.55:
                    parts_with_breaks.append("<br/>")
                parts_with_breaks.append("<br/>" + line_htmls[i])
            block_html = f'<p>{"".join(parts_with_breaks)}</p>'

            # Compute exact Story rect.y0 calibrated to the original baseline
            ideal_y0 = by0
            if first_origin_y is not None:
                ideal_y0 = round(first_origin_y - (0.80 + 0.11 * est_lh) * dom_size, 2)

            blocks_out.append(
                {
                    "id": f"p{page_idx}_b{b_idx}",
                    "bbox": [round(bx0, 2), round(by0, 2), round(bx1, 2), round(by1, 2)],
                    "ideal_y0": ideal_y0,
                    "line_bboxes": line_bboxes,
                    "text": "\n".join(plain_lines),
                    "html": block_html,
                    "font_family": dom_font,
                    "font_size": dom_size,
                    "color": dom_color,
                    "bold": dom_bold,
                    "italic": dom_italic,
                    "align": align,
                    "line_height": est_lh,
                }
            )

        # Annotations
        annots_out: List[Dict[str, Any]] = []
        for annot in page.annots() or []:
            info = annot.info or {}
            colors = annot.colors or {}
            stroke = colors.get("stroke")
            hex_col = "#facc15"
            if stroke and len(stroke) >= 3:
                hex_col = "#{:02x}{:02x}{:02x}".format(int(stroke[0] * 255), int(stroke[1] * 255), int(stroke[2] * 255))
            r = annot.rect
            annots_out.append(
                {
                    "xref": annot.xref,
                    "type": annot.type[1],
                    "bbox": [round(r.x0, 2), round(r.y0, 2), round(r.x1, 2), round(r.y1, 2)],
                    "content": info.get("content", ""),
                    "title": info.get("title", ""),
                    "color": hex_col,
                }
            )

        # Images metadata (exclude 1x1 deleted dummies or xref=0 placeholders)
        images_out: List[Dict[str, Any]] = []
        for img_idx, img in enumerate(page.get_image_info(xrefs=True)):
            xref = int(img.get("xref", 0) or 0)
            iw = int(img.get("width", 0) or 0)
            ih = int(img.get("height", 0) or 0)
            if xref <= 0 or (iw <= 1 and ih <= 1):
                continue
            r = img.get("bbox", (0, 0, 0, 0))
            if (r[2] - r[0]) < 2 or (r[3] - r[1]) < 2:
                continue
            images_out.append(
                {
                    "id": f"p{page_idx}_img{img_idx}_{xref}",
                    "index": img_idx,
                    "xref": xref,
                    "bbox": [round(r[0], 2), round(r[1], 2), round(r[2], 2), round(r[3], 2)],
                    "width": iw,
                    "height": ih,
                }
            )

        links_out: List[Dict[str, Any]] = []
        for lnk in page.get_links():
            r = lnk.get("from", pymupdf.Rect(0, 0, 0, 0))
            links_out.append(
                {
                    "bbox": [round(r.x0, 2), round(r.y0, 2), round(r.x1, 2), round(r.y1, 2)],
                    "uri": lnk.get("uri", ""),
                    "page": lnk.get("page"),
                }
            )

        doc_rect = page.rect
        doc.close()
        return {
            "page_index": page_idx,
            "width": round(doc_rect.width, 2),
            "height": round(doc_rect.height, 2),
            "text_blocks": blocks_out,
            "annotations": annots_out,
            "images": images_out,
            "links": links_out,
        }

    def edit_text_block(self, doc_id: str, page_idx: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        Surgically remove the original text glyphs (preserving background images & vector art)
        and insert Word-formatted rich HTML text in target_bbox at exact scale (scale_low=1.0).
        """
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]

        orig_bbox = payload.get("original_bbox")
        line_bboxes = payload.get("line_bboxes") or []
        target_bbox = payload.get("target_bbox") or orig_bbox
        html_content = payload.get("html_content", "")
        plain_text = payload.get("plain_text", "")
        delete_only = bool(payload.get("delete_only", False))

        # Step 1: Non-destructive text-only redaction
        if line_bboxes:
            for lb in line_bboxes:
                r = pymupdf.Rect(lb)
                if r.height > 4:
                    r = pymupdf.Rect(r.x0, r.y0 + 0.3, r.x1, r.y1 - 0.3)
                page.add_redact_annot(r, fill=None)
        elif orig_bbox:
            r = pymupdf.Rect(orig_bbox)
            if r.height > 4:
                r = pymupdf.Rect(r.x0, r.y0 + 0.3, r.x1, r.y1 - 0.3)
            page.add_redact_annot(r, fill=None)

        page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_NONE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
        )

        # Step 2: Insert updated styled text without shrinking or shifting
        if not delete_only and (plain_text.strip() or html_content.strip()):
            rect = pymupdf.Rect(target_bbox)
            if rect.width < 20:
                rect.x1 = rect.x0 + 120
            if rect.height < 16:
                rect.y1 = rect.y0 + 24

            font_family = payload.get("font_family", "Calibri")
            font_size = float(payload.get("font_size", 11.0))
            color = payload.get("color", "#000000")
            align = payload.get("align", "left")
            line_height = float(payload.get("line_height", 1.25))
            bg_color = payload.get("bg_color")
            border_color = payload.get("border_color")
            border_width = float(payload.get("border_width", 0.0))
            padding = float(payload.get("padding", 0.0))

            has_box = (bg_color and bg_color != "transparent") or (border_color and border_width > 0)
            if bg_color and bg_color != "transparent":
                page.draw_rect(
                    rect,
                    fill=hex_to_rgb01(bg_color),
                    color=hex_to_rgb01(border_color) if border_color and border_width > 0 else None,
                    width=border_width,
                )
            elif border_color and border_width > 0:
                page.draw_rect(rect, color=hex_to_rgb01(border_color), width=border_width)

            sanitized = _sanitize_html_for_story(html_content)
            if not sanitized.strip():
                sanitized = f"<p>{html_lib.escape(plain_text).replace(chr(10), '<br/>')}</p>"

            css = _build_font_css(
                font_family, font_size, color, align, line_height, None, padding,
                extra_families=_extract_html_fonts(sanitized),
            )
            # When no visible box is drawn, allow vertical room so text never shrinks or clips
            draw_rect = rect if has_box else pymupdf.Rect(rect.x0, rect.y0, rect.x1, max(rect.y1, page.rect.height - 8))
            page.insert_htmlbox(draw_rect, sanitized, css=css, scale_low=1.0, overlay=True)

        sess.commit_doc(doc, "Editar bloque de texto")
        doc.close()
        return self.get_doc_info(doc_id)

    def edit_image_object(self, doc_id: str, page_idx: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Move, resize, replace, or delete an existing embedded PDF image non-destructively."""
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]

        action = payload.get("action", "transform")  # 'transform' | 'replace' | 'delete'
        xref = int(payload.get("xref", 0))
        orig_bbox = payload["original_bbox"]
        target_bbox = payload.get("target_bbox") or orig_bbox
        new_image_bytes: Optional[bytes] = payload.get("image_bytes")

        # Resolve actual image xref at original_bbox in case xrefs shifted after earlier edits
        r_orig = pymupdf.Rect(orig_bbox)
        best_xref = xref
        best_iou = 0.0
        for im in page.get_image_info(xrefs=True):
            ixref = int(im.get("xref", 0) or 0)
            if ixref <= 0:
                continue
            ir = pymupdf.Rect(im.get("bbox", (0, 0, 0, 0)))
            inter = ir & r_orig
            if not inter.is_empty:
                area = inter.get_area()
                if area > best_iou:
                    best_iou = area
                    best_xref = ixref
        xref = best_xref

        # Extract existing image bytes (preserving alpha mask) if moving/resizing
        if action == "transform" and new_image_bytes is None and xref > 0:
            try:
                base_pix = pymupdf.Pixmap(doc, xref)
                smask_xref = 0
                try:
                    smask_val = doc.xref_get_key(xref, "SMask")
                    if smask_val[0] == "xref":
                        smask_xref = int(smask_val[1].split()[0])
                except Exception:
                    smask_xref = 0
                if smask_xref > 0:
                    mask_pix = pymupdf.Pixmap(doc, smask_xref)
                    rgb_pix = pymupdf.Pixmap(pymupdf.csRGB, base_pix) if base_pix.colorspace and base_pix.colorspace.n != 3 else base_pix
                    combined = pymupdf.Pixmap(rgb_pix, mask_pix)
                    new_image_bytes = combined.tobytes("png")
                    mask_pix = None
                    combined = None
                else:
                    if base_pix.colorspace and base_pix.colorspace.n > 3:
                        base_pix = pymupdf.Pixmap(pymupdf.csRGB, base_pix)
                    new_image_bytes = base_pix.tobytes("png")
                base_pix = None
            except Exception:
                try:
                    extracted = doc.extract_image(xref)
                    new_image_bytes = extracted.get("image") if extracted else None
                except Exception:
                    pix_clip = page.get_pixmap(clip=r_orig, dpi=200, alpha=False)
                    new_image_bytes = pix_clip.tobytes("png")

        # Remove original image pixels cleanly while preserving text and vector line art
        page.add_redact_annot(r_orig, fill=None)
        page.apply_redactions(
            images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
            graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
            text=pymupdf.PDF_REDACT_TEXT_NONE,
        )

        if action != "delete" and new_image_bytes:
            r_target = pymupdf.Rect(target_bbox)
            page.insert_image(
                r_target,
                stream=new_image_bytes,
                keep_proportion=(action == "replace"),
                overlay=True,
            )

        label_map = {"delete": "Eliminar imagen", "replace": "Reemplazar imagen", "transform": "Mover/redimensionar imagen"}
        sess.commit_doc(doc, label_map.get(action, "Editar imagen"))
        doc.close()
        return self.get_doc_info(doc_id)

    def insert_text_box(self, doc_id: str, page_idx: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]

        rect = pymupdf.Rect(payload["bbox"])
        font_family = payload.get("font_family", "Calibri")
        font_size = float(payload.get("font_size", 12.0))
        color = payload.get("color", "#000000")
        align = payload.get("align", "left")
        line_height = float(payload.get("line_height", 1.3))
        bg_color = payload.get("bg_color")
        border_color = payload.get("border_color")
        border_width = float(payload.get("border_width", 0.0))
        opacity = float(payload.get("opacity", 1.0))
        padding = float(payload.get("padding", 4.0))
        rotate = int(payload.get("rotate", 0))

        if (bg_color and bg_color != "transparent") or (border_color and border_width > 0):
            page.draw_rect(
                rect,
                fill=hex_to_rgb01(bg_color) if bg_color and bg_color != "transparent" else None,
                color=hex_to_rgb01(border_color) if border_color and border_width > 0 else None,
                width=border_width if border_width > 0 else 0,
                fill_opacity=opacity,
                stroke_opacity=opacity,
            )

        html_content = _sanitize_html_for_story(payload.get("html_content", ""))
        if not html_content.strip():
            plain = payload.get("plain_text", "Texto")
            html_content = f"<p>{html_lib.escape(plain).replace(chr(10), '<br/>')}</p>"

        css = _build_font_css(
            font_family, font_size, color, align, line_height, None, padding,
            extra_families=_extract_html_fonts(html_content),
        )
        has_box = (bg_color and bg_color != "transparent") or (border_color and border_width > 0)
        draw_rect = rect if has_box else pymupdf.Rect(rect.x0, rect.y0, rect.x1, max(rect.y1, page.rect.height - 8))
        page.insert_htmlbox(draw_rect, html_content, css=css, scale_low=1.0, rotate=rotate, overlay=True)

        sess.commit_doc(doc, "Insertar cuadro de texto")
        doc.close()
        return self.get_doc_info(doc_id)

    def insert_image(
        self,
        doc_id: str,
        page_idx: int,
        bbox: List[float],
        image_bytes: bytes,
        opacity: float = 1.0,
        rotate: int = 0,
        keep_proportion: bool = True,
    ) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]
        rect = pymupdf.Rect(bbox)

        if opacity < 0.99:
            with Image.open(io.BytesIO(image_bytes)).convert("RGBA") as im:
                alpha = im.split()[3].point(lambda p: int(p * max(0.05, min(1.0, opacity))))
                im.putalpha(alpha)
                buf = io.BytesIO()
                im.save(buf, format="PNG")
                image_bytes = buf.getvalue()

        page.insert_image(rect, stream=image_bytes, keep_proportion=keep_proportion, rotate=rotate, overlay=True)
        sess.commit_doc(doc, "Insertar imagen")
        doc.close()
        return self.get_doc_info(doc_id)

    def insert_shape(self, doc_id: str, page_idx: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]

        shape_type = payload.get("shape_type", "rect")
        stroke_color = hex_to_rgb01(payload.get("stroke_color", "#E35205")) if payload.get("stroke_color") != "transparent" else None
        fill_raw = payload.get("fill_color")
        fill_color = hex_to_rgb01(fill_raw) if fill_raw and fill_raw != "transparent" else None
        stroke_width = float(payload.get("stroke_width", 2.0))
        opacity = float(payload.get("opacity", 1.0))
        dash = "[4 3]" if payload.get("dashed") else None

        shape = page.new_shape()
        bbox = payload.get("bbox")
        rect = pymupdf.Rect(bbox) if bbox else None

        if shape_type == "rect" and rect:
            shape.draw_rect(rect)
        elif shape_type == "rounded_rect" and rect:
            shape.draw_rect(rect, radius=0.12)
        elif shape_type == "ellipse" and rect:
            shape.draw_oval(rect)
        elif shape_type == "highlight_rect" and rect:
            shape.draw_rect(rect)
            stroke_color = None
            fill_color = hex_to_rgb01(fill_raw or "#facc15")
            opacity = float(payload.get("opacity", 0.35))
        elif shape_type in ("line", "arrow"):
            pts = payload.get("points") or [[rect.x0, rect.y0], [rect.x1, rect.y1]]
            p1 = pymupdf.Point(pts[0])
            p2 = pymupdf.Point(pts[-1])
            shape.draw_line(p1, p2)
            if shape_type == "arrow":
                angle = math.atan2(p2.y - p1.y, p2.x - p1.x)
                head_len = max(10.0, stroke_width * 4.0)
                a1 = pymupdf.Point(
                    p2.x - head_len * math.cos(angle - math.pi / 6),
                    p2.y - head_len * math.sin(angle - math.pi / 6),
                )
                a2 = pymupdf.Point(
                    p2.x - head_len * math.cos(angle + math.pi / 6),
                    p2.y - head_len * math.sin(angle + math.pi / 6),
                )
                shape.draw_line(p2, a1)
                shape.draw_line(p2, a2)
        elif shape_type == "ink":
            pts = payload.get("points") or []
            if len(pts) >= 2:
                shape.draw_polyline([pymupdf.Point(pt) for pt in pts])
            fill_color = None

        shape.finish(
            color=stroke_color,
            fill=fill_color,
            width=stroke_width,
            stroke_opacity=opacity,
            fill_opacity=opacity,
            dashes=dash,
            lineCap=1,
            lineJoin=1,
        )
        shape.commit(overlay=True)

        sess.commit_doc(doc, f"Dibujar {shape_type}")
        doc.close()
        return self.get_doc_info(doc_id)

    def add_annotation(self, doc_id: str, page_idx: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]

        atype = payload.get("annot_type", "sticky_note")
        rect = pymupdf.Rect(payload["bbox"])
        color = hex_to_rgb01(payload.get("color", "#facc15"))
        text = payload.get("text", "")
        author = payload.get("author", "Usuario")

        if atype == "sticky_note":
            annot = page.add_text_annot(rect.tl, text or "Nota", icon="Note")
            annot.set_info(title=author, content=text)
            annot.set_colors(stroke=color)
            annot.update()
        elif atype == "highlight":
            annot = page.add_highlight_annot(rect)
            annot.set_colors(stroke=color)
            if text:
                annot.set_info(title=author, content=text)
            annot.update()
        elif atype == "underline":
            annot = page.add_underline_annot(rect)
            annot.set_colors(stroke=color)
            annot.update()
        elif atype == "strikeout":
            annot = page.add_strikeout_annot(rect)
            annot.set_colors(stroke=color)
            annot.update()
        elif atype == "stamp":
            label = payload.get("stamp_label", "APROBADO")
            stamp_col = hex_to_rgb01(payload.get("color", "#16a34a"))
            shape = page.new_shape()
            shape.draw_rect(rect, radius=0.14)
            shape.finish(color=stamp_col, fill=stamp_col, fill_opacity=0.10, width=2.4)
            shape.commit(overlay=True)
            css = _build_font_css("Arial", max(11.0, min(22.0, rect.height * 0.45)), payload.get("color", "#16a34a"), "center", 1.1)
            page.insert_htmlbox(rect, f"<p style='font-weight:bold;letter-spacing:1.2pt;'>{html_lib.escape(label)}</p>", css=css, overlay=True)
        elif atype == "link":
            uri = payload.get("uri", "")
            if uri:
                page.insert_link({"kind": pymupdf.LINK_URI, "from": rect, "uri": uri})

        sess.commit_doc(doc, f"Agregar {atype}")
        doc.close()
        return self.get_doc_info(doc_id)

    def delete_annotation(self, doc_id: str, page_idx: int, xref: int) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]
        for annot in page.annots() or []:
            if annot.xref == xref:
                page.delete_annot(annot)
                break
        sess.commit_doc(doc, "Eliminar anotación")
        doc.close()
        return self.get_doc_info(doc_id)

    def apply_redaction_area(self, doc_id: str, page_idx: int, bbox: List[float], fill_color: str = "#000000") -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        page = doc[page_idx]
        rect = pymupdf.Rect(bbox)
        page.add_redact_annot(rect, fill=hex_to_rgb01(fill_color))
        page.apply_redactions()
        sess.commit_doc(doc, "Censurar contenido")
        doc.close()
        return self.get_doc_info(doc_id)

    def search_text(self, doc_id: str, query: str, match_case: bool = False) -> List[Dict[str, Any]]:
        if not query:
            return []
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        flags = pymupdf.TEXT_DEHYPHENATE
        results: List[Dict[str, Any]] = []
        for pno in range(doc.page_count):
            page = doc[pno]
            rects = page.search_for(query, flags=flags)
            for idx, r in enumerate(rects):
                if match_case:
                    snippet = page.get_textbox(r)
                    if query not in snippet:
                        continue
                results.append(
                    {
                        "page": pno,
                        "index": idx,
                        "bbox": [round(r.x0, 2), round(r.y0, 2), round(r.x1, 2), round(r.y1, 2)],
                    }
                )
        doc.close()
        return results

    def find_and_replace(
        self,
        doc_id: str,
        query: str,
        replacement: str,
        match_case: bool = False,
        page_idx: Optional[int] = None,
    ) -> Dict[str, Any]:
        if not query:
            raise ValueError("Texto de búsqueda vacío")
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        target_pages = [page_idx] if page_idx is not None else list(range(doc.page_count))
        replaced_count = 0

        for pno in target_pages:
            page = doc[pno]
            text_dict = page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)
            rects = page.search_for(query)
            if not rects:
                continue

            for r in rects:
                if match_case:
                    snippet = page.get_textbox(r)
                    if query not in snippet:
                        continue
                # Find matching span styling
                matched_font = "Arial"
                matched_size = max(8.0, round(r.height * 0.78, 1))
                matched_color = "#000000"
                matched_bold = False
                matched_italic = False
                for blk in text_dict.get("blocks", []):
                    for ln in blk.get("lines", []):
                        for sp in ln.get("spans", []):
                            sr = pymupdf.Rect(sp["bbox"])
                            if sr.intersects(r):
                                fi = match_pdf_font(sp.get("font", ""))
                                matched_font = str(fi["family"])
                                matched_size = round(float(sp.get("size", matched_size)), 1)
                                matched_color = int_color_to_hex(int(sp.get("color", 0)))
                                matched_bold = bool(fi["bold"])
                                matched_italic = bool(fi["italic"])
                                break

                page.add_redact_annot(r, fill=None)
                page.apply_redactions(
                    images=pymupdf.PDF_REDACT_IMAGE_NONE,
                    graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                )
                if replacement:
                    # Expand right slightly if replacement is longer
                    ins_rect = pymupdf.Rect(r.x0, r.y0 - 1, max(r.x1 + 80, r.x0 + len(replacement) * matched_size * 0.65), r.y1 + 4)
                    inner = html_lib.escape(replacement)
                    if matched_bold:
                        inner = f"<b>{inner}</b>"
                    if matched_italic:
                        inner = f"<i>{inner}</i>"
                    css = _build_font_css(matched_font, matched_size, matched_color, "left", 1.15)
                    page.insert_htmlbox(ins_rect, f"<p>{inner}</p>", css=css, overlay=True)
                replaced_count += 1

        if replaced_count > 0:
            sess.commit_doc(doc, f"Reemplazar '{query}' ({replaced_count})")
        doc.close()
        info = self.get_doc_info(doc_id)
        info["replaced_count"] = replaced_count
        return info

    def rotate_pages(self, doc_id: str, page_indices: List[int], angle: int) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        for idx in page_indices:
            if 0 <= idx < doc.page_count:
                page = doc[idx]
                page.set_rotation((page.rotation + angle) % 360)
        sess.commit_doc(doc, f"Rotar página(s) {angle}°")
        doc.close()
        return self.get_doc_info(doc_id)

    def insert_blank_page(
        self,
        doc_id: str,
        at_index: int,
        page_size: str = "Match",
        orientation: str = "portrait",
        template: str = "blank",
    ) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        ref_rect = doc[min(max(0, at_index - 1), doc.page_count - 1)].rect if doc.page_count > 0 else pymupdf.Rect(0, 0, 595.28, 841.89)
        if page_size == "Match":
            w, h = ref_rect.width, ref_rect.height
        else:
            w, h = PAGE_SIZES_PT.get(page_size, PAGE_SIZES_PT["A4"])
            if orientation == "landscape" and w < h:
                w, h = h, w
            elif orientation == "portrait" and w > h:
                w, h = h, w

        insert_pos = max(0, min(at_index, doc.page_count))
        page = doc.new_page(pno=insert_pos, width=w, height=h)
        _draw_page_template(page, template)
        sess.commit_doc(doc, "Insertar página en blanco")
        doc.close()
        return self.get_doc_info(doc_id)

    def duplicate_page(self, doc_id: str, page_idx: int) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        if 0 <= page_idx < doc.page_count:
            doc.fullcopy_page(page_idx, page_idx + 1)
            sess.commit_doc(doc, f"Duplicar página {page_idx + 1}")
        doc.close()
        return self.get_doc_info(doc_id)

    def delete_pages(self, doc_id: str, page_indices: List[int]) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        valid = sorted({i for i in page_indices if 0 <= i < doc.page_count}, reverse=True)
        if len(valid) >= doc.page_count:
            doc.close()
            raise ValueError("No puedes eliminar todas las páginas del documento.")
        for idx in valid:
            doc.delete_page(idx)
        sess.commit_doc(doc, "Eliminar página(s)")
        doc.close()
        return self.get_doc_info(doc_id)

    def reorder_pages(self, doc_id: str, new_order: List[int]) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        if sorted(new_order) != list(range(doc.page_count)):
            doc.close()
            raise ValueError("El nuevo orden de páginas no es válido.")
        doc.select(new_order)
        sess.commit_doc(doc, "Reordenar páginas")
        doc.close()
        return self.get_doc_info(doc_id)

    def merge_pdf(self, doc_id: str, other_bytes: bytes, insert_at: Optional[int] = None) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        other = pymupdf.open(stream=other_bytes, filetype="pdf")
        if insert_at is None or insert_at >= doc.page_count:
            doc.insert_pdf(other)
        else:
            doc.insert_pdf(other, start_at=max(0, insert_at))
        other.close()
        sess.commit_doc(doc, "Combinar PDF")
        doc.close()
        return self.get_doc_info(doc_id)

    def extract_pages(self, doc_id: str, page_indices: List[int]) -> bytes:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        out = pymupdf.open()
        for idx in page_indices:
            if 0 <= idx < doc.page_count:
                out.insert_pdf(doc, from_page=idx, to_page=idx)
        data = out.tobytes(garbage=3, deflate=True)
        out.close()
        doc.close()
        return data

    def split_pdf_zip(self, doc_id: str, pages_per_chunk: int = 1) -> bytes:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        chunk = max(1, pages_per_chunk)
        buf = io.BytesIO()
        base = sess.filename.rsplit(".", 1)[0]
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for start in range(0, doc.page_count, chunk):
                end = min(doc.page_count - 1, start + chunk - 1)
                part = pymupdf.open()
                part.insert_pdf(doc, from_page=start, to_page=end)
                part_bytes = part.tobytes(garbage=3, deflate=True)
                part.close()
                label = f"{base}_pag_{start + 1}.pdf" if start == end else f"{base}_pags_{start + 1}-{end + 1}.pdf"
                zf.writestr(label, part_bytes)
        doc.close()
        return buf.getvalue()

    def add_watermark(
        self,
        doc_id: str,
        text: str,
        font_family: str = "Arial",
        font_size: float = 48.0,
        color: str = "#94a3b8",
        opacity: float = 0.28,
        angle: float = -40.0,
        page_indices: Optional[List[int]] = None,
    ) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        targets = page_indices if page_indices else list(range(doc.page_count))
        entry = resolve_font_entry(font_family)
        font_path = entry["paths"].get("bold") or entry["paths"].get("regular") if entry else None
        font_obj = pymupdf.Font(fontfile=font_path) if font_path else pymupdf.Font("helv")
        rgb = hex_to_rgb01(color)

        for idx in targets:
            if not (0 <= idx < doc.page_count):
                continue
            page = doc[idx]
            r = page.rect
            tw = pymupdf.TextWriter(r, opacity=opacity, color=rgb)
            text_len = font_obj.text_length(text, fontsize=font_size)
            center = pymupdf.Point(r.width / 2.0, r.height / 2.0)
            origin = pymupdf.Point(center.x - text_len / 2.0, center.y + font_size * 0.35)
            tw.append(origin, text, font=font_obj, fontsize=font_size)
            tw.write_text(page, morph=(center, pymupdf.Matrix(angle)), overlay=True)

        sess.commit_doc(doc, "Agregar marca de agua")
        doc.close()
        return self.get_doc_info(doc_id)

    def add_header_footer(
        self,
        doc_id: str,
        header_left: str = "",
        header_center: str = "",
        header_right: str = "",
        footer_left: str = "",
        footer_center: str = "",
        footer_right: str = "",
        font_family: str = "Calibri",
        font_size: float = 9.5,
        color: str = "#475569",
        margin: float = 36.0,
        page_indices: Optional[List[int]] = None,
    ) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        total = doc.page_count
        targets = page_indices if page_indices else list(range(total))

        def _fmt(tpl: str, pno: int) -> str:
            return tpl.replace("{page}", str(pno + 1)).replace("{total}", str(total))

        for idx in targets:
            if not (0 <= idx < total):
                continue
            page = doc[idx]
            w, h = page.rect.width, page.rect.height
            col_w = (w - margin * 2) / 3.0
            slots = [
                (header_left, pymupdf.Rect(margin, 14, margin + col_w, 38), "left"),
                (header_center, pymupdf.Rect(margin + col_w, 14, margin + col_w * 2, 38), "center"),
                (header_right, pymupdf.Rect(margin + col_w * 2, 14, w - margin, 38), "right"),
                (footer_left, pymupdf.Rect(margin, h - 38, margin + col_w, h - 14), "left"),
                (footer_center, pymupdf.Rect(margin + col_w, h - 38, margin + col_w * 2, h - 14), "center"),
                (footer_right, pymupdf.Rect(margin + col_w * 2, h - 38, w - margin, h - 14), "right"),
            ]
            for raw_txt, rect, align in slots:
                txt = _fmt(raw_txt, idx).strip()
                if not txt:
                    continue
                css = _build_font_css(font_family, font_size, color, align, 1.1)
                page.insert_htmlbox(rect, f"<p>{html_lib.escape(txt)}</p>", css=css, overlay=True)

        sess.commit_doc(doc, "Encabezado y pie de página")
        doc.close()
        return self.get_doc_info(doc_id)

    def set_metadata(self, doc_id: str, title: str, author: str, subject: str, keywords: str) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        doc.set_metadata(
            {
                "title": title,
                "author": author,
                "subject": subject,
                "keywords": keywords,
                "creator": "NitroWeb PDF Pro",
            }
        )
        sess.commit_doc(doc, "Actualizar propiedades")
        doc.close()
        return self.get_doc_info(doc_id)

    def set_security(
        self,
        doc_id: str,
        user_password: Optional[str],
        owner_password: Optional[str],
        allow_print: bool = True,
        allow_copy: bool = True,
        allow_modify: bool = True,
    ) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        sess.user_password = user_password or None
        sess.owner_password = owner_password or None
        sess.permissions = {
            "print": allow_print,
            "copy": allow_copy,
            "modify": allow_modify,
        }
        sess.dirty = True
        return self.get_doc_info(doc_id)

    def save_pdf_bytes(self, doc_id: str, optimize: bool = False) -> Tuple[str, bytes]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        try:
            doc.subset_fonts()
        except Exception:
            pass
        encrypt_kw: Dict[str, Any] = {}
        if sess.user_password or sess.owner_password:
            perms = pymupdf.PDF_PERM_ACCESSIBILITY
            p = sess.permissions or {"print": True, "copy": True, "modify": True}
            if p.get("print", True):
                perms |= pymupdf.PDF_PERM_PRINT
            if p.get("copy", True):
                perms |= pymupdf.PDF_PERM_COPY
            if p.get("modify", True):
                perms |= pymupdf.PDF_PERM_MODIFY | pymupdf.PDF_PERM_ANNOTATE
            encrypt_kw = {
                "encryption": pymupdf.PDF_ENCRYPT_AES_256,
                "user_pw": sess.user_password or "",
                "owner_pw": sess.owner_password or sess.user_password or "owner",
                "permissions": perms,
            }

        if optimize:
            out_bytes = doc.tobytes(garbage=4, deflate=True, clean=True, **encrypt_kw)
        else:
            out_bytes = doc.tobytes(garbage=2, deflate=True, **encrypt_kw)
        doc.close()
        sess.dirty = False
        return sess.filename, out_bytes

    def export_images_zip(self, doc_id: str, fmt: str = "png", dpi: int = 150) -> Tuple[str, bytes, str]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        scale = max(72, min(dpi, 300)) / 72.0
        base = sess.filename.rsplit(".", 1)[0]
        ext = "jpg" if fmt.lower() in ("jpg", "jpeg") else "png"

        if doc.page_count == 1:
            pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            data = pix.tobytes(ext)
            doc.close()
            mime = "image/jpeg" if ext == "jpg" else "image/png"
            return f"{base}.{ext}", data, mime

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for idx in range(doc.page_count):
                pix = doc[idx].get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                zf.writestr(f"{base}_pagina_{idx + 1}.{ext}", pix.tobytes(ext))
        doc.close()
        return f"{base}_imagenes.zip", buf.getvalue(), "application/zip"

    def export_text(self, doc_id: str) -> Tuple[str, str]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        chunks = [f"--- Página {i + 1} ---\n{doc[i].get_text('text')}" for i in range(doc.page_count)]
        doc.close()
        base = sess.filename.rsplit(".", 1)[0]
        return f"{base}.txt", "\n\n".join(chunks)

    def export_html(self, doc_id: str) -> Tuple[str, str]:
        sess = self.get_session(doc_id)
        doc = sess.open_doc()
        pages_html = [f"<section class='pdf-page'><h3>Página {i + 1}</h3>{doc[i].get_text('html')}</section>" for i in range(doc.page_count)]
        doc.close()
        base = sess.filename.rsplit(".", 1)[0]
        full = f"<!doctype html><html lang='es'><head><meta charset='utf-8'><title>{html_lib.escape(base)}</title></head><body>{''.join(pages_html)}</body></html>"
        return f"{base}.html", full

    def undo(self, doc_id: str) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        if not sess.undo_stack:
            return self.get_doc_info(doc_id)
        label, prev_bytes = sess.undo_stack.pop()
        sess.redo_stack.append((label, sess.pdf_bytes))
        sess.pdf_bytes = prev_bytes
        sess.dirty = True
        return self.get_doc_info(doc_id)

    def redo(self, doc_id: str) -> Dict[str, Any]:
        sess = self.get_session(doc_id)
        if not sess.redo_stack:
            return self.get_doc_info(doc_id)
        label, next_bytes = sess.redo_stack.pop()
        sess.undo_stack.append((label, sess.pdf_bytes))
        sess.pdf_bytes = next_bytes
        sess.dirty = True
        return self.get_doc_info(doc_id)

    def close_doc(self, doc_id: str) -> None:
        self.sessions.pop(doc_id, None)
