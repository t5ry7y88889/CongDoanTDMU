# -*- coding: utf-8 -*-
"""
Universal Document Text + Embedded Image Extractor & MarkItDown CLI Bridge
for TDMU Trade Union Document Ingestion Pipeline.

Modes:
1. Legacy MarkItDown mode:
     python convert_to_markdown.py <file_path>
   Outputs: { "success": true, "markdown": "...", "title": "...", "char_count": 123 }

2. Universal Extraction mode (Text + Real Embedded Images):
     python convert_to_markdown.py <file_path> --extract-images <output_dir> [--max-images 20]
     python convert_to_markdown.py <file_path> --json <output_dir> [--max-images 20]
   Outputs:
     {
       "success": true,
       "text": "...",
       "markdown": "...",
       "images": [
         {
           "filePath": "...",
           "filename": "...",
           "width": 1200,
           "height": 800,
           "context": "...",
           "sourceType": "pdf|pptx|docx|xlsx|zip_image|...",
           "pageOrSlide": 1,
           "sourceFile": "example.pdf",
           "sha256": "...",
           "isPortraitScan": false
         }
       ],
       "scannedPageFiles": [...],
       "metadata": {
         "format": "pdf",
         "pageCount": 5,
         "slideCount": null,
         "sheetCount": null,
         "imageCount": 3,
         "warnings": []
       }
     }
"""

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

# Ensure UTF-8 output even in Windows cmd/powershell
if sys.stdout.encoding != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
if sys.stderr.encoding != 'utf-8':
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

MIN_IMG_WIDTH = 180
MIN_IMG_HEIGHT = 140
MAX_ASPECT_RATIO = 6.0
DEFAULT_MAX_IMAGES = 20
MAX_ZIP_FILES = 25
MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024  # 50 MB
MAX_XLSX_ROWS_PER_SHEET = 300
MAX_SCANNED_RENDER_PAGES = 8

SKIP_IMAGE_EXTS = {'.emf', '.wmf', '.svg', '.eps', '.ico', '.cur'}
STANDALONE_IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif'}
TEXT_EXTS = {'.txt', '.md', '.csv', '.log', '.json'}
DOC_EXTS = {'.pdf', '.docx', '.pptx', '.xlsx', '.xls', '.doc', '.ppt', '.html', '.htm'}


def clean_context(text, max_len=220):
    if not text:
        return ""
    collapsed = re.sub(r'\s+', ' ', str(text)).strip()
    if len(collapsed) <= max_len:
        return collapsed
    return collapsed[:max_len - 1].rstrip() + "…"


def escape_md_cell(val):
    if val is None:
        return ""
    s = str(val).replace('\r\n', ' ').replace('\n', ' ').replace('\r', ' ').strip()
    return s.replace('|', '\\|')


def rows_to_markdown_table(rows):
    if not rows:
        return ""
    cleaned = [[escape_md_cell(c) for c in r] for r in rows]
    max_cols = max((len(r) for r in cleaned), default=0)
    if max_cols == 0:
        return ""
    normalized = [r + [""] * (max_cols - len(r)) for r in cleaned]
    header = [c if c else "-" for c in normalized[0]]
    lines = [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join(["---"] * max_cols) + " |"
    ]
    for r in normalized[1:]:
        lines.append("| " + " | ".join(r) + " |")
    return "\n".join(lines)


class ImageCollector:
    """Validates, normalizes via PIL, deduplicates, and caps extracted images."""

    def __init__(self, output_dir, max_images=DEFAULT_MAX_IMAGES):
        self.output_dir = output_dir
        self.max_images = max(1, int(max_images or DEFAULT_MAX_IMAGES))
        os.makedirs(self.output_dir, exist_ok=True)
        self.seen_raw_hashes = set()
        self.seen_out_hashes = set()
        self.items = []
        self._counter = 0

    def add_image_bytes(
        self,
        raw_bytes,
        orig_ext="",
        source_type="doc",
        page_or_slide=None,
        context="",
        source_file="",
        prefix="img"
    ):
        if not raw_bytes or len(raw_bytes) < 512:
            return None

        ext_norm = ("." + orig_ext.lower().lstrip(".")) if orig_ext else ""
        if ext_norm in SKIP_IMAGE_EXTS:
            return None

        raw_hash = hashlib.sha256(raw_bytes).hexdigest()
        if raw_hash in self.seen_raw_hashes:
            return None

        try:
            from PIL import Image
            with Image.open(io.BytesIO(raw_bytes)) as img:
                img.load()
                width, height = img.size
                if width < MIN_IMG_WIDTH or height < MIN_IMG_HEIGHT:
                    return None
                aspect = max(width / float(height), height / float(width))
                if aspect > MAX_ASPECT_RATIO:
                    return None

                orig_format = (img.format or "").upper()
                has_alpha = False

                if img.mode in ("RGBA", "LA", "PA"):
                    img = img.convert("RGBA")
                    has_alpha = True
                elif img.mode == "P":
                    if "transparency" in img.info:
                        img = img.convert("RGBA")
                        has_alpha = True
                    else:
                        img = img.convert("RGB")
                elif img.mode in ("CMYK", "YCbCr", "LAB", "HSV", "1", "I", "F", "I;16"):
                    img = img.convert("RGB")
                elif img.mode != "RGB":
                    img = img.convert("RGB")

                out_buf = io.BytesIO()
                if has_alpha or orig_format == "PNG" or ext_norm == ".png":
                    out_ext = "png"
                    img.save(out_buf, format="PNG", optimize=True)
                else:
                    out_ext = "jpg"
                    if img.mode != "RGB":
                        img = img.convert("RGB")
                    img.save(out_buf, format="JPEG", quality=90, optimize=True)

                out_bytes = out_buf.getvalue()
        except Exception:
            return None

        out_hash = hashlib.sha256(out_bytes).hexdigest()
        if out_hash in self.seen_out_hashes:
            self.seen_raw_hashes.add(raw_hash)
            return None

        self.seen_raw_hashes.add(raw_hash)
        self.seen_out_hashes.add(out_hash)
        self._counter += 1

        safe_prefix = re.sub(r'[^a-zA-Z0-9_-]', '', prefix or 'img')[:12] or 'img'
        filename = f"{safe_prefix}_{self._counter:03d}_{out_hash[:12]}.{out_ext}"
        file_path = os.path.join(self.output_dir, filename)
        with open(file_path, "wb") as f:
            f.write(out_bytes)

        is_portrait_scan = bool(
            (height / float(width) >= 1.25) and width >= 650 and height >= 900
        )

        item = {
            "filePath": file_path,
            "filename": filename,
            "width": int(width),
            "height": int(height),
            "context": clean_context(context, 220),
            "sourceType": source_type,
            "pageOrSlide": page_or_slide,
            "sourceFile": source_file,
            "sha256": out_hash,
            "isPortraitScan": is_portrait_scan,
            "_order": self._counter,
            "_area": int(width) * int(height)
        }
        self.items.append(item)
        return item

    def finalize(self):
        if len(self.items) > self.max_images:
            # Pick highest-resolution unique images, then restore document order
            ranked = sorted(self.items, key=lambda x: (-x["_area"], x["_order"]))
            kept = ranked[:self.max_images]
            dropped = ranked[self.max_images:]
            for d in dropped:
                try:
                    if os.path.exists(d["filePath"]):
                        os.remove(d["filePath"])
                except Exception:
                    pass
            kept.sort(key=lambda x: x["_order"])
            selected = kept
        else:
            selected = self.items

        result = []
        for it in selected:
            clean_item = {k: v for k, v in it.items() if not k.startswith("_")}
            result.append(clean_item)
        return result


def extract_pdf(file_path, collector, source_file, warnings, output_dir):
    import fitz

    doc = fitz.open(file_path)
    page_count = len(doc)
    page_texts = []
    seen_xrefs = set()
    scanned_page_files = []

    try:
        for page_idx in range(page_count):
            page_num = page_idx + 1
            page = doc[page_idx]
            raw_page_text = (page.get_text("text") or "").strip()
            if raw_page_text:
                page_texts.append(raw_page_text)

            page_context = clean_context(raw_page_text, 220) or f"Trang {page_num} tài liệu {source_file}"

            try:
                img_list = page.get_images(full=True)
            except Exception as e:
                warnings.append(f"PDF page {page_num} image list warning: {e}")
                img_list = []

            for img_info in img_list:
                xref = img_info[0]
                smask = img_info[1] if len(img_info) > 1 else 0
                if xref in seen_xrefs:
                    continue
                seen_xrefs.add(xref)

                extracted_ok = False
                try:
                    base_img = doc.extract_image(xref)
                    img_bytes = base_img.get("image") if base_img else None
                    img_ext = base_img.get("ext", "png") if base_img else "png"
                    if img_bytes:
                        added = collector.add_image_bytes(
                            img_bytes,
                            orig_ext=img_ext,
                            source_type="pdf",
                            page_or_slide=page_num,
                            context=page_context,
                            source_file=source_file,
                            prefix="pdf"
                        )
                        if added is not None:
                            extracted_ok = True
                        else:
                            # Could have been rejected for size/duplicate, check if PIL readable
                            try:
                                from PIL import Image
                                with Image.open(io.BytesIO(img_bytes)) as test_im:
                                    test_im.verify()
                                extracted_ok = True
                            except Exception:
                                extracted_ok = False
                except Exception:
                    extracted_ok = False

                # Fallback via fitz.Pixmap for CMYK / masked / unusual PDF stream filters
                if not extracted_ok:
                    try:
                        pix = fitz.Pixmap(doc, xref)
                        if smask and smask > 0:
                            try:
                                mask_pix = fitz.Pixmap(doc, smask)
                                if pix.n - pix.alpha > 3:
                                    pix = fitz.Pixmap(fitz.csRGB, pix)
                                pix = fitz.Pixmap(pix, mask_pix)
                            except Exception:
                                if pix.n - pix.alpha > 3:
                                    pix = fitz.Pixmap(fitz.csRGB, pix)
                        elif pix.n - pix.alpha > 3:
                            pix = fitz.Pixmap(fitz.csRGB, pix)

                        png_bytes = pix.tobytes("png")
                        collector.add_image_bytes(
                            png_bytes,
                            orig_ext="png",
                            source_type="pdf",
                            page_or_slide=page_num,
                            context=page_context,
                            source_file=source_file,
                            prefix="pdf"
                        )
                    except Exception as pix_err:
                        warnings.append(f"PDF xref {xref} decode skipped: {pix_err}")

        full_text = "\n\n".join(page_texts).strip()

        # If scanned PDF (very little text layer) and we need crisp rendered pages for OCR
        if len(full_text) < 250 and page_count > 0:
            render_limit = min(page_count, MAX_SCANNED_RENDER_PAGES)
            for p_idx in range(render_limit):
                try:
                    page = doc[p_idx]
                    pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False)
                    scan_name = f"scan_page_{p_idx + 1:02d}.png"
                    scan_path = os.path.join(output_dir, scan_name)
                    pix.save(scan_path)
                    scanned_page_files.append({
                        "filePath": scan_path,
                        "filename": scan_name,
                        "pageOrSlide": p_idx + 1,
                        "width": pix.width,
                        "height": pix.height,
                        "sourceFile": source_file
                    })
                except Exception as ren_err:
                    warnings.append(f"Scanned page {p_idx + 1} render failed: {ren_err}")
    finally:
        doc.close()

    return {
        "text": full_text,
        "pageCount": page_count,
        "scannedPageFiles": scanned_page_files
    }


def _iter_pptx_shapes(shapes):
    from pptx.enum.shapes import MSO_SHAPE_TYPE
    for shape in shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from _iter_pptx_shapes(shape.shapes)
        else:
            yield shape


def extract_pptx(file_path, collector, source_file, warnings):
    from pptx import Presentation
    from pptx.enum.shapes import MSO_SHAPE_TYPE

    prs = Presentation(file_path)
    slide_count = len(prs.slides)
    sections = []

    for slide_idx, slide in enumerate(prs.slides, start=1):
        slide_title = ""
        try:
            if slide.shapes.title and slide.shapes.title.text:
                slide_title = slide.shapes.title.text.strip()
        except Exception:
            slide_title = ""

        body_blocks = []
        picture_shapes = []

        for shape in _iter_pptx_shapes(slide.shapes):
            try:
                if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                    picture_shapes.append(shape)
            except Exception:
                pass

            if getattr(shape, "has_text_frame", False):
                tf_lines = []
                for p in shape.text_frame.paragraphs:
                    line = "".join(run.text for run in p.runs).strip() or (p.text or "").strip()
                    if line:
                        tf_lines.append(line)
                block = "\n".join(tf_lines).strip()
                if block:
                    if not slide_title:
                        slide_title = tf_lines[0][:120]
                    elif block != slide_title:
                        body_blocks.append(block)

            if getattr(shape, "has_table", False):
                try:
                    t_rows = []
                    for row in shape.table.rows:
                        t_rows.append([cell.text.strip() for cell in row.cells])
                    md_tbl = rows_to_markdown_table(t_rows)
                    if md_tbl:
                        body_blocks.append(md_tbl)
                except Exception as tbl_err:
                    warnings.append(f"PPTX slide {slide_idx} table warning: {tbl_err}")

        notes_text = ""
        try:
            if slide.has_notes_slide and slide.notes_slide and slide.notes_slide.notes_text_frame:
                notes_text = (slide.notes_slide.notes_text_frame.text or "").strip()
        except Exception:
            notes_text = ""

        display_title = slide_title or f"Slide {slide_idx}"
        slide_parts = [f"## Slide {slide_idx}: {display_title}"]
        if body_blocks:
            slide_parts.append("\n\n".join(body_blocks))
        if notes_text:
            slide_parts.append(f"> Ghi chú thuyết trình: {notes_text}")

        sections.append("\n\n".join(slide_parts))

        context_source = f"Slide {slide_idx}: {display_title}"
        if body_blocks:
            context_source += " — " + " ".join(body_blocks)
        elif notes_text:
            context_source += " — " + notes_text
        slide_context = clean_context(context_source, 220)

        for pic_shape in picture_shapes:
            try:
                image = pic_shape.image
                collector.add_image_bytes(
                    image.blob,
                    orig_ext=image.ext or "",
                    source_type="pptx",
                    page_or_slide=slide_idx,
                    context=slide_context,
                    source_file=source_file,
                    prefix="pptx"
                )
            except Exception as pic_err:
                warnings.append(f"PPTX slide {slide_idx} picture warning: {pic_err}")

    # Fallback check ppt/media/* for background fills / blip fills missed by shape iteration
    try:
        with zipfile.ZipFile(file_path, "r") as zf:
            for name in sorted(zf.namelist()):
                if name.lower().startswith("ppt/media/") and not name.endswith("/"):
                    ext = os.path.splitext(name)[1].lower()
                    if ext in SKIP_IMAGE_EXTS:
                        continue
                    try:
                        blob = zf.read(name)
                        collector.add_image_bytes(
                            blob,
                            orig_ext=ext,
                            source_type="pptx",
                            page_or_slide=None,
                            context=f"Hình ảnh trong bài thuyết trình {source_file} ({os.path.basename(name)})",
                            source_file=source_file,
                            prefix="pptx"
                        )
                    except Exception:
                        pass
    except Exception:
        pass

    return {
        "text": "\n\n".join(sections).strip(),
        "slideCount": slide_count
    }


def _extract_rids_from_element(elem):
    """Find embedded image relationship IDs (a:blip r:embed or v:imagedata r:id) inside an XML node."""
    rids = []
    for node in elem.iter():
        tag = node.tag or ""
        if tag.endswith("}blip") or tag == "blip":
            for k, v in node.attrib.items():
                if k.endswith("}embed") or k == "embed":
                    if v and v not in rids:
                        rids.append(v)
        elif tag.endswith("}imagedata") or tag == "imagedata":
            for k, v in node.attrib.items():
                if k.endswith("}id") or k == "id":
                    if v and v not in rids:
                        rids.append(v)
    return rids


def extract_docx(file_path, collector, source_file, warnings):
    import docx
    from docx.document import Document as DocxDocument
    from docx.oxml.table import CT_Tbl
    from docx.oxml.text.paragraph import CT_P
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    doc = docx.Document(file_path)
    rels = doc.part.rels
    blocks = []
    last_non_empty_text = ""

    def _collect_rids(rids, ctx_text):
        for rid in rids:
            rel = rels.get(rid)
            if not rel:
                continue
            try:
                target_part = rel.target_part
                blob = getattr(target_part, "blob", None)
                partname = str(getattr(target_part, "partname", "") or "")
                ext = os.path.splitext(partname)[1].lower()
                if blob:
                    collector.add_image_bytes(
                        blob,
                        orig_ext=ext,
                        source_type="docx",
                        page_or_slide=None,
                        context=ctx_text or f"Hình ảnh trong tài liệu Word {source_file}",
                        source_file=source_file,
                        prefix="docx"
                    )
            except Exception as rel_err:
                warnings.append(f"DOCX rId {rid} image warning: {rel_err}")

    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, doc)
            text = (para.text or "").strip()
            style_name = (para.style.name if para.style else "") or ""

            if text:
                if style_name.startswith("Heading "):
                    level_str = style_name.replace("Heading ", "").strip()
                    level = int(level_str) if level_str.isdigit() else 2
                    level = max(1, min(4, level))
                    blocks.append(f"{'#' * level} {text}")
                else:
                    blocks.append(text)

            rids = _extract_rids_from_element(child)
            if rids:
                ctx = " — ".join(p for p in [last_non_empty_text, text] if p)
                _collect_rids(rids, ctx)

            if text:
                last_non_empty_text = text

        elif isinstance(child, CT_Tbl):
            tbl = Table(child, doc)
            t_rows = []
            for row in tbl.rows:
                row_vals = []
                for cell in row.cells:
                    cell_text = " ".join(p.text.strip() for p in cell.paragraphs if p.text.strip())
                    row_vals.append(cell_text)
                t_rows.append(row_vals)
            md_tbl = rows_to_markdown_table(t_rows)
            if md_tbl:
                blocks.append(md_tbl)

            rids = _extract_rids_from_element(child)
            if rids:
                row_preview = " | ".join(
                    " ".join(r).strip() for r in t_rows[:2] if any(r)
                )
                ctx = row_preview or last_non_empty_text
                _collect_rids(rids, ctx)

    # Fallback: extract any remaining word/media/* (e.g. headers, footers, text boxes)
    try:
        with zipfile.ZipFile(file_path, "r") as zf:
            for name in sorted(zf.namelist()):
                if name.lower().startswith("word/media/") and not name.endswith("/"):
                    ext = os.path.splitext(name)[1].lower()
                    if ext in SKIP_IMAGE_EXTS:
                        continue
                    try:
                        blob = zf.read(name)
                        collector.add_image_bytes(
                            blob,
                            orig_ext=ext,
                            source_type="docx",
                            page_or_slide=None,
                            context=f"Hình ảnh trong tài liệu Word {source_file} ({os.path.basename(name)})",
                            source_file=source_file,
                            prefix="docx"
                        )
                    except Exception:
                        pass
    except Exception:
        pass

    return {
        "text": "\n\n".join(blocks).strip()
    }


def _map_xlsx_media_to_sheets(zf, sheet_names):
    """Best-effort mapping of xl/media/* paths to worksheet names."""
    media_to_sheet = {}
    try:
        for idx, sheet_name in enumerate(sheet_names, start=1):
            sheet_rels_path = f"xl/worksheets/_rels/sheet{idx}.xml.rels"
            if sheet_rels_path not in zf.namelist():
                continue
            root = ET.fromstring(zf.read(sheet_rels_path))
            for rel in root:
                target = rel.attrib.get("Target", "")
                if "drawing" in target.lower():
                    drawing_file = os.path.basename(target)
                    drawing_rels_path = f"xl/drawings/_rels/{drawing_file}.rels"
                    if drawing_rels_path not in zf.namelist():
                        continue
                    d_root = ET.fromstring(zf.read(drawing_rels_path))
                    for d_rel in d_root:
                        d_target = d_rel.attrib.get("Target", "")
                        if "media/" in d_target.lower():
                            media_name = "xl/media/" + os.path.basename(d_target)
                            media_to_sheet[media_name.lower()] = sheet_name
    except Exception:
        pass
    return media_to_sheet


def extract_xlsx(file_path, collector, source_file, warnings):
    import openpyxl

    wb = openpyxl.load_workbook(file_path, data_only=True, read_only=True)
    sheet_names = list(wb.sheetnames)
    sections = []

    try:
        for s_name in sheet_names:
            ws = wb[s_name]
            non_empty_rows = []
            total_non_empty = 0

            for row in ws.iter_rows(values_only=True):
                if any(cell is not None and str(cell).strip() != "" for cell in row):
                    total_non_empty += 1
                    if len(non_empty_rows) < MAX_XLSX_ROWS_PER_SHEET:
                        non_empty_rows.append(["" if c is None else str(c).strip() for c in row])
                    elif total_non_empty == MAX_XLSX_ROWS_PER_SHEET + 1:
                        # Keep counting up to a reasonable limit or stop early
                        pass
                    if total_non_empty > MAX_XLSX_ROWS_PER_SHEET + 1000:
                        break

            if not non_empty_rows:
                continue

            md_tbl = rows_to_markdown_table(non_empty_rows)
            section = f"## Sheet: {s_name}\n\n{md_tbl}"
            if total_non_empty > MAX_XLSX_ROWS_PER_SHEET:
                section += f"\n\n*(Đã hiển thị {MAX_XLSX_ROWS_PER_SHEET}/{total_non_empty}+ dòng dữ liệu của bảng {s_name})*"
            sections.append(section)
    finally:
        wb.close()

    # Extract embedded images from xl/media/*
    try:
        with zipfile.ZipFile(file_path, "r") as zf:
            media_map = _map_xlsx_media_to_sheets(zf, sheet_names)
            for name in sorted(zf.namelist()):
                if name.lower().startswith("xl/media/") and not name.endswith("/"):
                    ext = os.path.splitext(name)[1].lower()
                    if ext in SKIP_IMAGE_EXTS:
                        continue
                    try:
                        blob = zf.read(name)
                        sheet_ctx = media_map.get(name.lower())
                        ctx = (
                            f"Hình ảnh/biểu đồ trong sheet '{sheet_ctx}' ({source_file})"
                            if sheet_ctx
                            else f"Hình ảnh/biểu đồ trong bảng tính {source_file} ({os.path.basename(name)})"
                        )
                        collector.add_image_bytes(
                            blob,
                            orig_ext=ext,
                            source_type="xlsx",
                            page_or_slide=sheet_ctx,
                            context=ctx,
                            source_file=source_file,
                            prefix="xlsx"
                        )
                    except Exception as img_err:
                        warnings.append(f"XLSX media {name} warning: {img_err}")
    except Exception as z_err:
        warnings.append(f"XLSX zip media scan warning: {z_err}")

    return {
        "text": "\n\n".join(sections).strip(),
        "sheetCount": len(sheet_names)
    }


def extract_with_markitdown(file_path, warnings):
    try:
        from markitdown import MarkItDown
        md = MarkItDown()
        res = md.convert(file_path)
        return (res.text_content or "").strip()
    except Exception as e:
        warnings.append(f"MarkItDown fallback warning: {e}")
        return ""


def _safe_unpack_zip(zip_path, dest_dir, warnings):
    """Unpack ZIP safely guarding against zip-slip, >25 files, and >50MB total uncompressed."""
    unpacked_files = []
    total_bytes = 0
    dest_real = os.path.realpath(dest_dir)

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue

            raw_name = info.filename.replace("\\", "/")
            # Skip macOS metadata / hidden junk
            parts = [p for p in raw_name.split("/") if p]
            if not parts:
                continue
            if any(p == "__MACOSX" or p.startswith("._") for p in parts):
                continue

            # Guard zip-slip path traversal
            if os.path.isabs(raw_name) or ".." in parts:
                warnings.append(f"Bỏ qua tệp không an toàn trong ZIP (zip-slip): {raw_name}")
                continue

            target_path = os.path.realpath(os.path.join(dest_real, *parts))
            try:
                if os.path.commonpath([dest_real, target_path]) != dest_real:
                    warnings.append(f"Bỏ qua đường dẫn vượt ngoài thư mục đích: {raw_name}")
                    continue
            except ValueError:
                warnings.append(f"Bỏ qua đường dẫn không hợp lệ trong ZIP: {raw_name}")
                continue

            if len(unpacked_files) >= MAX_ZIP_FILES:
                warnings.append(f"Gói ZIP vượt quá giới hạn {MAX_ZIP_FILES} tệp; các tệp còn lại được bỏ qua.")
                break

            if total_bytes + info.file_size > MAX_ZIP_UNCOMPRESSED_BYTES:
                warnings.append(f"Bỏ qua '{raw_name}' do vượt giới hạn giải nén 50MB.")
                continue

            os.makedirs(os.path.dirname(target_path), exist_ok=True)
            written = 0
            exceeded = False
            with zf.open(info, "r") as src, open(target_path, "wb") as dst:
                while True:
                    chunk = src.read(65536)
                    if not chunk:
                        break
                    written += len(chunk)
                    if total_bytes + written > MAX_ZIP_UNCOMPRESSED_BYTES:
                        exceeded = True
                        break
                    dst.write(chunk)

            if exceeded:
                try:
                    os.remove(target_path)
                except Exception:
                    pass
                warnings.append(f"Dừng giải nén '{raw_name}' do vượt giới hạn 50MB.")
                break

            total_bytes += written
            rel_display = "/".join(parts)
            unpacked_files.append((target_path, rel_display))

    return unpacked_files


def extract_zip(file_path, collector, source_file, warnings, output_dir, depth=0):
    if depth > 2:
        warnings.append(f"Bỏ qua ZIP lồng sâu quá 2 cấp: {source_file}")
        return {"text": "", "fileCount": 0, "scannedPageFiles": []}

    unpack_dir = tempfile.mkdtemp(prefix="tdmu_zip_")
    sections = []
    scanned_page_files = []
    processed_count = 0

    try:
        entries = _safe_unpack_zip(file_path, unpack_dir, warnings)
        for entry_path, rel_name in entries:
            ext = os.path.splitext(rel_name)[1].lower()
            processed_count += 1

            if ext in STANDALONE_IMAGE_EXTS:
                try:
                    with open(entry_path, "rb") as f:
                        blob = f.read()
                    collector.add_image_bytes(
                        blob,
                        orig_ext=ext,
                        source_type="zip_image",
                        page_or_slide=None,
                        context=f"Ảnh tư liệu trong gói ZIP: {rel_name}",
                        source_file=rel_name,
                        prefix="zip"
                    )
                except Exception as img_err:
                    warnings.append(f"ZIP image {rel_name} warning: {img_err}")
                continue

            if ext in TEXT_EXTS:
                try:
                    with open(entry_path, "r", encoding="utf-8", errors="replace") as f:
                        txt = f.read().strip()
                    if txt:
                        sections.append(f"## Tệp trong gói ZIP: {rel_name}\n\n{txt}")
                except Exception as t_err:
                    warnings.append(f"ZIP text {rel_name} warning: {t_err}")
                continue

            if ext == ".pdf":
                before_len = len(collector.items)
                res = extract_pdf(entry_path, collector, rel_name, warnings, output_dir)
                for it in collector.items[before_len:]:
                    it["sourceType"] = "zip_pdf"
                    it["context"] = clean_context(f"[{rel_name}] {it['context']}", 220)
                if res.get("text"):
                    sections.append(f"## Tệp PDF trong gói ZIP: {rel_name}\n\n{res['text']}")
                if res.get("scannedPageFiles"):
                    scanned_page_files.extend(res["scannedPageFiles"])
                continue

            if ext == ".docx":
                before_len = len(collector.items)
                res = extract_docx(entry_path, collector, rel_name, warnings)
                for it in collector.items[before_len:]:
                    it["sourceType"] = "zip_docx"
                    it["context"] = clean_context(f"[{rel_name}] {it['context']}", 220)
                if res.get("text"):
                    sections.append(f"## Tệp Word trong gói ZIP: {rel_name}\n\n{res['text']}")
                continue

            if ext == ".pptx":
                before_len = len(collector.items)
                res = extract_pptx(entry_path, collector, rel_name, warnings)
                for it in collector.items[before_len:]:
                    it["sourceType"] = "zip_pptx"
                    it["context"] = clean_context(f"[{rel_name}] {it['context']}", 220)
                if res.get("text"):
                    sections.append(f"## Tệp Slide trong gói ZIP: {rel_name}\n\n{res['text']}")
                continue

            if ext == ".xlsx":
                before_len = len(collector.items)
                res = extract_xlsx(entry_path, collector, rel_name, warnings)
                for it in collector.items[before_len:]:
                    it["sourceType"] = "zip_xlsx"
                    it["context"] = clean_context(f"[{rel_name}] {it['context']}", 220)
                if res.get("text"):
                    sections.append(f"## Tệp Excel trong gói ZIP: {rel_name}\n\n{res['text']}")
                continue

            if ext == ".zip":
                res = extract_zip(entry_path, collector, rel_name, warnings, output_dir, depth=depth + 1)
                if res.get("text"):
                    sections.append(f"## Gói ZIP con: {rel_name}\n\n{res['text']}")
                if res.get("scannedPageFiles"):
                    scanned_page_files.extend(res["scannedPageFiles"])
                continue

            if ext in DOC_EXTS:
                md_text = extract_with_markitdown(entry_path, warnings)
                if md_text:
                    sections.append(f"## Tệp trong gói ZIP: {rel_name}\n\n{md_text}")
    finally:
        shutil.rmtree(unpack_dir, ignore_errors=True)

    return {
        "text": "\n\n".join(sections).strip(),
        "fileCount": processed_count,
        "scannedPageFiles": scanned_page_files
    }


def extract_universal(file_path, output_dir, max_images=DEFAULT_MAX_IMAGES, display_name=None):
    if not os.path.exists(file_path):
        return {
            "success": False,
            "error": f"File not found: {file_path}"
        }

    source_file = display_name or os.path.basename(file_path)
    ext = os.path.splitext(source_file)[1].lower() or os.path.splitext(file_path)[1].lower()
    fmt = ext.lstrip(".") or "txt"
    warnings = []
    collector = ImageCollector(output_dir, max_images=max_images)

    text = ""
    page_count = None
    slide_count = None
    sheet_count = None
    scanned_page_files = []

    try:
        if ext == ".pdf":
            res = extract_pdf(file_path, collector, source_file, warnings, output_dir)
            text = res.get("text", "")
            page_count = res.get("pageCount")
            scanned_page_files = res.get("scannedPageFiles", [])

        elif ext == ".pptx":
            res = extract_pptx(file_path, collector, source_file, warnings)
            text = res.get("text", "")
            slide_count = res.get("slideCount")

        elif ext == ".docx":
            res = extract_docx(file_path, collector, source_file, warnings)
            text = res.get("text", "")

        elif ext == ".xlsx":
            res = extract_xlsx(file_path, collector, source_file, warnings)
            text = res.get("text", "")
            sheet_count = res.get("sheetCount")

        elif ext == ".zip":
            res = extract_zip(file_path, collector, source_file, warnings, output_dir, depth=0)
            text = res.get("text", "")
            page_count = res.get("fileCount")
            scanned_page_files = res.get("scannedPageFiles", [])

        elif ext in STANDALONE_IMAGE_EXTS:
            with open(file_path, "rb") as f:
                blob = f.read()
            collector.add_image_bytes(
                blob,
                orig_ext=ext,
                source_type="image",
                page_or_slide=1,
                context=f"Ảnh tư liệu: {source_file}",
                source_file=source_file,
                prefix="photo"
            )
            text = ""

        elif ext in TEXT_EXTS:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                text = f.read().strip()

        else:
            text = extract_with_markitdown(file_path, warnings)

    except Exception as e:
        warnings.append(f"Primary {fmt} extractor error: {e}")
        # Graceful fallback to MarkItDown for non-zip binary documents
        if ext != ".zip" and ext not in STANDALONE_IMAGE_EXTS and not text:
            text = extract_with_markitdown(file_path, warnings)
            if not text:
                return {
                    "success": False,
                    "error": f"Extraction failed for {source_file}: {str(e)}"
                }

    images = collector.finalize()
    if not text and not images and not scanned_page_files:
        warnings.append("Không trích xuất được văn bản hoặc hình ảnh từ tệp.")

    return {
        "success": True,
        "text": text,
        "markdown": text,
        "images": images,
        "scannedPageFiles": scanned_page_files,
        "metadata": {
            "format": fmt,
            "pageCount": page_count,
            "slideCount": slide_count,
            "sheetCount": sheet_count,
            "imageCount": len(images),
            "warnings": warnings
        }
    }


def convert_document(file_path):
    """Backward-compatible single-argument MarkItDown mode."""
    if not os.path.exists(file_path):
        return {
            "success": False,
            "error": f"File not found: {file_path}"
        }

    try:
        from markitdown import MarkItDown
        md = MarkItDown()
        result = md.convert(file_path)

        text_content = result.text_content or ""
        title = getattr(result, 'title', None) or ""

        return {
            "success": True,
            "markdown": text_content,
            "title": title,
            "char_count": len(text_content)
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"MarkItDown error: {str(e)}"
        }


def main():
    parser = argparse.ArgumentParser(
        description="Universal Document Text & Embedded Image Extractor"
    )
    parser.add_argument("file_path", nargs="?", help="Path to input file")
    parser.add_argument(
        "--extract-images",
        dest="extract_images_dir",
        default=None,
        help="Extract text + real embedded images into this directory and output rich JSON"
    )
    parser.add_argument(
        "--json",
        dest="json_output_dir",
        default=None,
        help="Alias for --extract-images <output_dir>"
    )
    parser.add_argument(
        "--max-images",
        type=int,
        default=DEFAULT_MAX_IMAGES,
        help="Maximum unique images to extract (default 20)"
    )
    parser.add_argument(
        "--original-name",
        dest="original_name",
        default=None,
        help="Original filename for context labeling"
    )

    args = parser.parse_args()

    if not args.file_path:
        output = {
            "success": False,
            "error": "Usage: convert_to_markdown.py <file_path> [--extract-images <output_dir>]"
        }
    else:
        out_dir = args.extract_images_dir or args.json_output_dir
        if out_dir:
            output = extract_universal(
                args.file_path,
                out_dir,
                max_images=args.max_images,
                display_name=args.original_name
            )
        else:
            output = convert_document(args.file_path)

    print(json.dumps(output, ensure_ascii=False))


if __name__ == "__main__":
    main()
