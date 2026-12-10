from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Dict, List, Optional

WINDOWS_FONTS_DIR = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"

# Curated Microsoft Word / Nitro Pro font catalog mapped to Windows font files
FONT_CATALOG: List[Dict] = [
    {
        "id": "Calibri",
        "name": "Calibri",
        "category": "Sans-Serif (Office)",
        "files": {
            "regular": "calibri.ttf",
            "bold": "calibrib.ttf",
            "italic": "calibrii.ttf",
            "bold_italic": "calibriz.ttf",
        },
    },
    {
        "id": "Arial",
        "name": "Arial",
        "category": "Sans-Serif",
        "files": {
            "regular": "arial.ttf",
            "bold": "arialbd.ttf",
            "italic": "ariali.ttf",
            "bold_italic": "arialbi.ttf",
        },
    },
    {
        "id": "Times New Roman",
        "name": "Times New Roman",
        "category": "Serif",
        "files": {
            "regular": "times.ttf",
            "bold": "timesbd.ttf",
            "italic": "timesi.ttf",
            "bold_italic": "timesbi.ttf",
        },
    },
    {
        "id": "Segoe UI",
        "name": "Segoe UI",
        "category": "Sans-Serif (Moderno)",
        "files": {
            "regular": "segoeui.ttf",
            "bold": "segoeuib.ttf",
            "italic": "segoeuii.ttf",
            "bold_italic": "segoeuiz.ttf",
        },
    },
    {
        "id": "Cambria",
        "name": "Cambria",
        "category": "Serif (Office)",
        "files": {
            "regular": "cambria.ttc",
            "bold": "cambriab.ttf",
            "italic": "cambriai.ttf",
            "bold_italic": "cambriaz.ttf",
        },
    },
    {
        "id": "Georgia",
        "name": "Georgia",
        "category": "Serif",
        "files": {
            "regular": "georgia.ttf",
            "bold": "georgiab.ttf",
            "italic": "georgiai.ttf",
            "bold_italic": "georgiaz.ttf",
        },
    },
    {
        "id": "Verdana",
        "name": "Verdana",
        "category": "Sans-Serif",
        "files": {
            "regular": "verdana.ttf",
            "bold": "verdanab.ttf",
            "italic": "verdanai.ttf",
            "bold_italic": "verdanaz.ttf",
        },
    },
    {
        "id": "Tahoma",
        "name": "Tahoma",
        "category": "Sans-Serif",
        "files": {
            "regular": "tahoma.ttf",
            "bold": "tahomabd.ttf",
        },
    },
    {
        "id": "Trebuchet MS",
        "name": "Trebuchet MS",
        "category": "Sans-Serif",
        "files": {
            "regular": "trebuc.ttf",
            "bold": "trebucbd.ttf",
            "italic": "trebucit.ttf",
            "bold_italic": "trebucbi.ttf",
        },
    },
    {
        "id": "Garamond",
        "name": "Garamond",
        "category": "Serif (Editorial)",
        "files": {
            "regular": "GARA.TTF",
            "bold": "GARABD.TTF",
            "italic": "GARAIT.TTF",
        },
    },
    {
        "id": "Palatino Linotype",
        "name": "Palatino Linotype",
        "category": "Serif (Editorial)",
        "files": {
            "regular": "pala.ttf",
            "bold": "palab.ttf",
            "italic": "palai.ttf",
            "bold_italic": "palabi.ttf",
        },
    },
    {
        "id": "Candara",
        "name": "Candara",
        "category": "Sans-Serif (Office)",
        "files": {
            "regular": "Candara.ttf",
            "bold": "Candarab.ttf",
            "italic": "Candarai.ttf",
            "bold_italic": "Candaraz.ttf",
        },
    },
    {
        "id": "Constantia",
        "name": "Constantia",
        "category": "Serif (Office)",
        "files": {
            "regular": "constan.ttf",
            "bold": "constanb.ttf",
            "italic": "constani.ttf",
            "bold_italic": "constanz.ttf",
        },
    },
    {
        "id": "Corbel",
        "name": "Corbel",
        "category": "Sans-Serif (Office)",
        "files": {
            "regular": "corbel.ttf",
            "bold": "corbelb.ttf",
            "italic": "corbeli.ttf",
            "bold_italic": "corbelz.ttf",
        },
    },
    {
        "id": "Courier New",
        "name": "Courier New",
        "category": "Monospace",
        "files": {
            "regular": "cour.ttf",
            "bold": "courbd.ttf",
            "italic": "couri.ttf",
            "bold_italic": "courbi.ttf",
        },
    },
    {
        "id": "Consolas",
        "name": "Consolas",
        "category": "Monospace (Código)",
        "files": {
            "regular": "consola.ttf",
            "bold": "consolab.ttf",
            "italic": "consolai.ttf",
            "bold_italic": "consolaz.ttf",
        },
    },
    {
        "id": "Lucida Console",
        "name": "Lucida Console",
        "category": "Monospace",
        "files": {
            "regular": "lucon.ttf",
        },
    },
    {
        "id": "Comic Sans MS",
        "name": "Comic Sans MS",
        "category": "Decorativa",
        "files": {
            "regular": "comic.ttf",
            "bold": "comicbd.ttf",
            "italic": "comici.ttf",
            "bold_italic": "comicz.ttf",
        },
    },
    {
        "id": "Impact",
        "name": "Impact",
        "category": "Display",
        "files": {
            "regular": "impact.ttf",
        },
    },
]

# Built-in PDF base14 fallback aliases
PDF_BUILTIN_FONTS = {
    "Helvetica": "Arial",
    "Times-Roman": "Times New Roman",
    "Times": "Times New Roman",
    "Courier": "Courier New",
}


def _resolve_font_path(filename: str) -> Optional[str]:
    if not filename:
        return None
    candidate = WINDOWS_FONTS_DIR / filename
    if candidate.exists():
        return str(candidate)
    # Case-insensitive fallback scan
    lower = filename.lower()
    if WINDOWS_FONTS_DIR.exists():
        for entry in WINDOWS_FONTS_DIR.iterdir():
            if entry.name.lower() == lower:
                return str(entry)
    return None


def get_available_fonts() -> List[Dict]:
    """Return available fonts verified on the host system."""
    result: List[Dict] = []
    for item in FONT_CATALOG:
        resolved = {}
        for style, fname in item["files"].items():
            p = _resolve_font_path(fname)
            if p:
                resolved[style] = p
        if resolved:
            result.append(
                {
                    "id": item["id"],
                    "name": item["name"],
                    "category": item["category"],
                    "styles": list(resolved.keys()),
                    "paths": resolved,
                }
            )
    # Always ensure PDF base14 virtual entries work via mapped fonts or built-ins
    return result


_FONT_MAP_CACHE: Optional[Dict[str, Dict]] = None


def get_font_map() -> Dict[str, Dict]:
    global _FONT_MAP_CACHE
    if _FONT_MAP_CACHE is None:
        _FONT_MAP_CACHE = {f["id"].lower(): f for f in get_available_fonts()}
    return _FONT_MAP_CACHE


def resolve_font_entry(family: str) -> Optional[Dict]:
    """Find best matching font entry for a given font family name."""
    if not family:
        return get_font_map().get("calibri") or get_font_map().get("arial")
    clean = family.strip().strip('"').strip("'")
    # Handle comma-separated CSS font lists
    for part in clean.split(","):
        token = part.strip().strip('"').strip("'")
        if token in PDF_BUILTIN_FONTS:
            token = PDF_BUILTIN_FONTS[token]
        fmap = get_font_map()
        if token.lower() in fmap:
            return fmap[token.lower()]
    return get_font_map().get("arial") or next(iter(get_font_map().values()), None)


def match_pdf_font(pdf_font_name: str) -> Dict[str, object]:
    """
    Map an internal PDF font name (e.g. 'BCDFEE+Calibri-BoldItalic', 'ArialMT', 'Helvetica')
    to our friendly Word font family plus detected bold/italic flags.
    """
    raw = pdf_font_name or ""
    # Strip subset tag like ABCDEF+
    stripped = re.sub(r"^[A-Z]{6}\+", "", raw)
    lower = stripped.lower()

    is_bold = any(k in lower for k in ("bold", "-bd", "demi", "black", "heavy", "semibold"))
    is_italic = any(k in lower for k in ("italic", "oblique", "-it", "slant"))

    # Ordered heuristic mapping
    rules = [
        ("calibri", "Calibri"),
        ("cambria", "Cambria"),
        ("candara", "Candara"),
        ("consola", "Consolas"),
        ("constantia", "Constantia"),
        ("corbel", "Corbel"),
        ("segoe", "Segoe UI"),
        ("arial", "Arial"),
        ("helvetica", "Arial"),
        ("nimbus", "Arial"),
        ("liberation sans", "Arial"),
        ("times", "Times New Roman"),
        ("liberation serif", "Times New Roman"),
        ("georgia", "Georgia"),
        ("garamond", "Garamond"),
        ("palatino", "Palatino Linotype"),
        ("verdana", "Verdana"),
        ("tahoma", "Tahoma"),
        ("trebuchet", "Trebuchet MS"),
        ("courier", "Courier New"),
        ("liberation mono", "Courier New"),
        ("lucida", "Lucida Console"),
        ("comic", "Comic Sans MS"),
        ("impact", "Impact"),
    ]
    matched_family = "Arial"
    for needle, target in rules:
        if needle in lower:
            matched_family = target
            break

    return {
        "family": matched_family,
        "bold": is_bold,
        "italic": is_italic,
        "original": raw,
    }


def build_story_font_css(families: Optional[List[str]] = None) -> str:
    """
    Build @font-face CSS rules pointing to Windows TTF files for PyMuPDF Story/insert_htmlbox.
    """
    fmap = get_font_map()
    targets = []
    if families:
        seen = set()
        for fam in families:
            entry = resolve_font_entry(fam)
            if entry and entry["id"] not in seen:
                seen.add(entry["id"])
                targets.append(entry)
    else:
        targets = list(fmap.values())

    css_parts: List[str] = []
    for entry in targets:
        fam_name = entry["id"]
        paths: Dict[str, str] = entry["paths"]
        regular_path = paths.get("regular") or next(iter(paths.values()), None)
        if not regular_path:
            continue

        def _url(p: str) -> str:
            return p.replace("\\", "/")

        css_parts.append(
            f'@font-face {{ font-family: "{fam_name}"; src: url("{_url(regular_path)}"); font-weight: normal; font-style: normal; }}'
        )
        if "bold" in paths:
            css_parts.append(
                f'@font-face {{ font-family: "{fam_name}"; src: url("{_url(paths["bold"])}"); font-weight: bold; font-style: normal; }}'
            )
        if "italic" in paths:
            css_parts.append(
                f'@font-face {{ font-family: "{fam_name}"; src: url("{_url(paths["italic"])}"); font-weight: normal; font-style: italic; }}'
            )
        if "bold_italic" in paths:
            css_parts.append(
                f'@font-face {{ font-family: "{fam_name}"; src: url("{_url(paths["bold_italic"])}"); font-weight: bold; font-style: italic; }}'
            )
    return "\n".join(css_parts)
