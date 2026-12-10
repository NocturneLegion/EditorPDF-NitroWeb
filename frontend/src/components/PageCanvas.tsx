import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, ImagePlus, Move, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type {
  ActiveTool,
  DrawStyleState,
  PageElements,
  PageImage,
  SearchMatch,
  TextBlock,
  WordStyleState,
} from '../types';

export interface ActiveTextEdit {
  mode: 'existing' | 'new';
  blockId?: string;
  originalBbox?: number[];
  lineBboxes?: number[][];
  bbox: [number, number, number, number];
  initialHtml: string;
}

export interface ActiveImageEdit {
  image: PageImage;
  bbox: [number, number, number, number];
  dirty: boolean;
}

export interface PageCanvasHandle {
  execWordCommand: (cmd: string, value?: string) => void;
  commitActiveEdit: () => Promise<void>;
  cancelActiveEdit: () => void;
  isEditing: () => boolean;
}

interface PageCanvasProps {
  docId: string;
  pageIdx: number;
  pageWidthPt: number;
  pageHeightPt: number;
  zoom: number;
  renderVersion: number;
  elements: PageElements | null;
  activeTool: ActiveTool;
  showTextGuides: boolean;
  wordStyle: WordStyleState;
  onSyncWordStyle: (patch: Partial<WordStyleState>) => void;
  drawStyle: DrawStyleState;
  searchMatches: SearchMatch[];
  pendingPlacement: { kind: 'image' | 'signature'; dataUrl: string; aspect: number } | null;
  onClearPendingPlacement: () => void;
  onCommitEditText: (payload: {
    mode: 'existing' | 'new';
    original_bbox?: number[];
    line_bboxes?: number[][];
    target_bbox: number[];
    html_content: string;
    plain_text: string;
    delete_only?: boolean;
  }) => Promise<void>;
  onEditImageObject: (payload: {
    action: 'transform' | 'replace' | 'delete';
    xref: number;
    original_bbox: number[];
    target_bbox?: number[];
    image_data_url?: string;
  }) => Promise<void>;
  onInsertShape: (payload: {
    shape_type: string;
    bbox?: number[];
    points?: number[][];
  }) => Promise<void>;
  onAddAnnotation: (payload: {
    annot_type: string;
    bbox: number[];
    text?: string;
    color?: string;
    stamp_label?: string;
    uri?: string;
  }) => Promise<void>;
  onRedactArea: (bbox: number[]) => Promise<void>;
  onInsertImageAt: (bbox: number[], dataUrl: string) => Promise<void>;
  onEditingStateChange: (editing: boolean) => void;
}

function rgbToHex(rgb: string): string | null {
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  const r = Number(m[1]).toString(16).padStart(2, '0');
  const g = Number(m[2]).toString(16).padStart(2, '0');
  const b = Number(m[3]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

export const PageCanvas = React.forwardRef<PageCanvasHandle, PageCanvasProps>(
  (
    {
      docId,
      pageIdx,
      pageWidthPt,
      pageHeightPt,
      zoom,
      renderVersion,
      elements,
      activeTool,
      showTextGuides,
      wordStyle,
      onSyncWordStyle,
      drawStyle,
      searchMatches,
      pendingPlacement,
      onClearPendingPlacement,
      onCommitEditText,
      onEditImageObject,
      onInsertShape,
      onAddAnnotation,
      onRedactArea,
      onInsertImageAt,
      onEditingStateChange,
    },
    ref
  ) => {
    const pxPerPt = (96 / 72) * zoom;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const renderScale = pxPerPt * dpr;

    const stageW = Math.round(pageWidthPt * pxPerPt);
    const stageH = Math.round(pageHeightPt * pxPerPt);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const editorRef = useRef<HTMLDivElement | null>(null);
    const replaceImgInputRef = useRef<HTMLInputElement | null>(null);

    const [activeEdit, setActiveEdit] = useState<ActiveTextEdit | null>(null);
    const [activeImage, setActiveImage] = useState<ActiveImageEdit | null>(null);
    const [dragRect, setDragRect] = useState<[number, number, number, number] | null>(null);
    const [inkPoints, setInkPoints] = useState<number[][]>([]);
    const isDrawingRef = useRef(false);
    const dragStartPtRef = useRef<[number, number] | null>(null);

    useEffect(() => {
      setActiveEdit(null);
      setActiveImage(null);
      onEditingStateChange(false);
    }, [docId, pageIdx]);

    useEffect(() => {
      onEditingStateChange(Boolean(activeEdit || activeImage));
    }, [activeEdit, activeImage]);

    useEffect(() => {
      if (activeEdit && editorRef.current) {
        editorRef.current.innerHTML = activeEdit.initialHtml;
        editorRef.current.focus();
      }
    }, [activeEdit?.blockId, activeEdit?.mode, activeEdit?.initialHtml]);

    const syncToolbarFromCursor = () => {
      if (!editorRef.current) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      let node: Node | null = sel.anchorNode;
      if (!node || !editorRef.current.contains(node)) return;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const el = node as HTMLElement | null;
      if (!el) return;
      const cs = window.getComputedStyle(el);
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const px = parseFloat(cs.fontSize);
      const pt = !isNaN(px) ? Math.round((px * 72) / 96 * 2) / 2 : undefined;
      const hex = rgbToHex(cs.color);
      const isBold = cs.fontWeight === 'bold' || Number(cs.fontWeight) >= 600;
      const isItalic = cs.fontStyle === 'italic';
      const isUnderline = cs.textDecorationLine.includes('underline');
      const isStrike = cs.textDecorationLine.includes('line-through');
      onSyncWordStyle({
        ...(fam ? { fontFamily: fam } : {}),
        ...(pt ? { fontSize: pt } : {}),
        ...(hex ? { color: hex } : {}),
        bold: isBold,
        italic: isItalic,
        underline: isUnderline,
        strike: isStrike,
      });
    };

    const applyStyleSpanToSelection = (styleProp: keyof CSSStyleDeclaration, styleVal: string) => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
      const range = sel.getRangeAt(0);
      if (!editorRef.current || !editorRef.current.contains(range.commonAncestorContainer)) return false;

      const span = document.createElement('span');
      (span.style as unknown as Record<string, string>)[styleProp as string] = styleVal;
      try {
        span.appendChild(range.extractContents());
        // Clean inner conflicting inline style for that property so outer span wins cleanly
        const cssKey = String(styleProp).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        span.querySelectorAll<HTMLElement>(`[style*="${cssKey}"]`).forEach((child) => {
          (child.style as unknown as Record<string, string>)[styleProp as string] = '';
        });
        range.insertNode(span);
        sel.removeAllRanges();
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.addRange(newRange);
      } catch {
        return false;
      }
      return true;
    };

    const execWordCommand = (cmd: string, value?: string) => {
      if (!editorRef.current) return;
      editorRef.current.focus();

      if (cmd === 'fontSizePt' && value) {
        const applied = applyStyleSpanToSelection('fontSize', `${value}pt`);
        if (!applied) {
          editorRef.current.querySelectorAll<HTMLElement>('[style*="font-size"]').forEach((el) => {
            el.style.fontSize = `${value}pt`;
          });
        }
        return;
      }

      if (cmd === 'fontName' && value) {
        const applied = applyStyleSpanToSelection('fontFamily', `"${value}"`);
        if (!applied) {
          editorRef.current.querySelectorAll<HTMLElement>('[style*="font-family"]').forEach((el) => {
            el.style.fontFamily = `"${value}"`;
          });
        }
        return;
      }

      if (cmd === 'foreColor' && value) {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) {
          applyStyleSpanToSelection('color', value);
        } else {
          editorRef.current.querySelectorAll<HTMLElement>('[style*="color"]').forEach((el) => {
            el.style.color = value;
          });
        }
        return;
      }

      if (cmd === 'hiliteColor' && value) {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) {
          applyStyleSpanToSelection('backgroundColor', value);
        }
        return;
      }

      if (cmd === 'justifyLeft' || cmd === 'justifyCenter' || cmd === 'justifyRight' || cmd === 'justifyFull') {
        const alignMap: Record<string, string> = {
          justifyLeft: 'left',
          justifyCenter: 'center',
          justifyRight: 'right',
          justifyFull: 'justify',
        };
        const a = alignMap[cmd];
        editorRef.current.querySelectorAll<HTMLElement>('p, div').forEach((el) => {
          el.style.textAlign = a;
        });
        return;
      }

      document.execCommand(cmd, false, value);
    };

    const commitActiveEdit = async () => {
      if (activeEdit && editorRef.current) {
        const htmlContent = editorRef.current.innerHTML;
        const plainText = editorRef.current.innerText || '';
        const payload = {
          mode: activeEdit.mode,
          original_bbox: activeEdit.originalBbox,
          line_bboxes: activeEdit.lineBboxes,
          target_bbox: activeEdit.bbox,
          html_content: htmlContent,
          plain_text: plainText,
        };
        setActiveEdit(null);
        await onCommitEditText(payload);
        return;
      }
      if (activeImage && activeImage.dirty) {
        const img = activeImage.image;
        const target = activeImage.bbox;
        setActiveImage(null);
        await onEditImageObject({
          action: 'transform',
          xref: img.xref,
          original_bbox: img.bbox,
          target_bbox: target,
        });
      }
    };

    const deleteActiveBlock = async () => {
      if (!activeEdit) return;
      if (activeEdit.mode === 'existing' && activeEdit.originalBbox) {
        const payload = {
          mode: 'existing' as const,
          original_bbox: activeEdit.originalBbox,
          line_bboxes: activeEdit.lineBboxes,
          target_bbox: activeEdit.bbox,
          html_content: '',
          plain_text: '',
          delete_only: true,
        };
        setActiveEdit(null);
        await onCommitEditText(payload);
      } else {
        setActiveEdit(null);
      }
    };

    const cancelActiveEdit = () => {
      setActiveEdit(null);
      setActiveImage(null);
    };

    useImperativeHandle(ref, () => ({
      execWordCommand,
      commitActiveEdit,
      cancelActiveEdit,
      isEditing: () => Boolean(activeEdit || activeImage),
    }));

    const clientToPdfPt = (clientX: number, clientY: number): [number, number] => {
      const rect = stageRef.current!.getBoundingClientRect();
      const x = Math.max(0, Math.min(pageWidthPt, (clientX - rect.left) / pxPerPt));
      const y = Math.max(0, Math.min(pageHeightPt, (clientY - rect.top) / pxPerPt));
      return [Number(x.toFixed(2)), Number(y.toFixed(2))];
    };

    const startEditingBlock = (blk: TextBlock) => {
      setActiveImage(null);
      onSyncWordStyle({
        fontFamily: blk.font_family,
        fontSize: blk.font_size,
        color: blk.color,
        bold: blk.bold,
        italic: blk.italic,
        align: blk.align,
        lineHeight: blk.line_height,
        bgColor: 'transparent',
      });
      // Exact position calibrated to the original PDF baseline (ideal_y0) with minimal extra width buffer so lines don't wrap early
      const startY = blk.ideal_y0 !== undefined ? blk.ideal_y0 : blk.bbox[1];
      const exactBox: [number, number, number, number] = [
        blk.bbox[0],
        startY,
        Math.min(pageWidthPt - 6, Math.max(blk.bbox[2] + 4, blk.bbox[0] + 30)),
        Math.min(pageHeightPt - 6, Math.max(blk.bbox[3] + 2, startY + 18)),
      ];
      setActiveEdit({
        mode: 'existing',
        blockId: blk.id,
        originalBbox: blk.bbox,
        lineBboxes: blk.line_bboxes,
        bbox: exactBox,
        initialHtml: blk.html || `<p>${blk.text}</p>`,
      });
    };

    const startSelectingImage = (img: PageImage) => {
      setActiveEdit(null);
      setActiveImage({
        image: img,
        bbox: [...img.bbox] as [number, number, number, number],
        dirty: false,
      });
    };

    // Drag/Resize active text editor box
    const startMoveOrResizeText = (e: React.MouseEvent, kind: 'move' | 'e' | 's' | 'se' | 'w' | 'n' | 'nw' | 'ne' | 'sw') => {
      e.stopPropagation();
      e.preventDefault();
      if (!activeEdit) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const startBox = [...activeEdit.bbox] as [number, number, number, number];

      const onMove = (ev: MouseEvent) => {
        const dx = (ev.clientX - startX) / pxPerPt;
        const dy = (ev.clientY - startY) / pxPerPt;
        let [x0, y0, x1, y1] = startBox;
        if (kind === 'move') {
          const w = x1 - x0;
          const h = y1 - y0;
          x0 = Math.max(0, Math.min(pageWidthPt - w, x0 + dx));
          y0 = Math.max(0, Math.min(pageHeightPt - h, y0 + dy));
          x1 = x0 + w;
          y1 = y0 + h;
        } else {
          if (kind.includes('e')) x1 = Math.max(x0 + 30, Math.min(pageWidthPt, x1 + dx));
          if (kind.includes('w')) x0 = Math.max(0, Math.min(x1 - 30, x0 + dx));
          if (kind.includes('s')) y1 = Math.max(y0 + 16, Math.min(pageHeightPt, y1 + dy));
          if (kind.includes('n')) y0 = Math.max(0, Math.min(y1 - 16, y0 + dy));
        }
        setActiveEdit((prev) => (prev ? { ...prev, bbox: [x0, y0, x1, y1] } : null));
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    // Drag/Resize active image box
    const startMoveOrResizeImage = (e: React.MouseEvent, kind: 'move' | 'e' | 's' | 'se' | 'w' | 'n' | 'nw' | 'ne' | 'sw') => {
      e.stopPropagation();
      e.preventDefault();
      if (!activeImage) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const startBox = [...activeImage.bbox] as [number, number, number, number];

      const onMove = (ev: MouseEvent) => {
        const dx = (ev.clientX - startX) / pxPerPt;
        const dy = (ev.clientY - startY) / pxPerPt;
        let [x0, y0, x1, y1] = startBox;
        if (kind === 'move') {
          const w = x1 - x0;
          const h = y1 - y0;
          x0 = Math.max(0, Math.min(pageWidthPt - w, x0 + dx));
          y0 = Math.max(0, Math.min(pageHeightPt - h, y0 + dy));
          x1 = x0 + w;
          y1 = y0 + h;
        } else {
          if (kind.includes('e')) x1 = Math.max(x0 + 16, Math.min(pageWidthPt, x1 + dx));
          if (kind.includes('w')) x0 = Math.max(0, Math.min(x1 - 16, x0 + dx));
          if (kind.includes('s')) y1 = Math.max(y0 + 16, Math.min(pageHeightPt, y1 + dy));
          if (kind.includes('n')) y0 = Math.max(0, Math.min(y1 - 16, y0 + dy));
        }
        setActiveImage((prev) => (prev ? { ...prev, bbox: [x0, y0, x1, y1], dirty: true } : null));
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    // Canvas pointer interactions
    const handleStageMouseDown = (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      if (activeImage) {
        setActiveImage(null);
      }
      if (activeEdit) return;

      const isPlacement = Boolean(pendingPlacement);
      const drawableTools: ActiveTool[] = [
        'add-textbox',
        'shape-rect',
        'shape-rounded',
        'shape-ellipse',
        'shape-line',
        'shape-arrow',
        'shape-highlight',
        'ink',
        'sticky-note',
        'stamp',
        'redact',
        'link',
      ];
      if (!isPlacement && !drawableTools.includes(activeTool)) return;

      e.preventDefault();
      const pt = clientToPdfPt(e.clientX, e.clientY);
      isDrawingRef.current = true;
      dragStartPtRef.current = pt;

      if (activeTool === 'ink' && !isPlacement) {
        setInkPoints([pt]);
      } else {
        setDragRect([pt[0], pt[1], pt[0], pt[1]]);
      }
    };

    const handleStageMouseMove = (e: React.MouseEvent) => {
      if (!isDrawingRef.current || !dragStartPtRef.current) return;
      const pt = clientToPdfPt(e.clientX, e.clientY);
      if (activeTool === 'ink' && !pendingPlacement) {
        setInkPoints((prev) => [...prev, pt]);
      } else {
        const [sx, sy] = dragStartPtRef.current;
        setDragRect([sx, sy, pt[0], pt[1]]);
      }
    };

    const handleStageMouseUp = async (e: React.MouseEvent) => {
      if (!isDrawingRef.current || !dragStartPtRef.current) return;
      isDrawingRef.current = false;
      const endPt = clientToPdfPt(e.clientX, e.clientY);
      const [sx, sy] = dragStartPtRef.current;
      dragStartPtRef.current = null;

      const x0 = Math.min(sx, endPt[0]);
      const y0 = Math.min(sy, endPt[1]);
      const x1 = Math.max(sx, endPt[0]);
      const y1 = Math.max(sy, endPt[1]);
      const w = x1 - x0;
      const h = y1 - y0;

      if (pendingPlacement) {
        setDragRect(null);
        const box: [number, number, number, number] =
          w > 18 && h > 18
            ? [x0, y0, x1, y1]
            : [
                Math.min(pageWidthPt - 160, sx),
                Math.min(pageHeightPt - 100, sy),
                Math.min(pageWidthPt - 10, sx + 160),
                Math.min(pageHeightPt - 10, sy + Math.round(160 / Math.max(0.2, pendingPlacement.aspect))),
              ];
        const dataUrl = pendingPlacement.dataUrl;
        onClearPendingPlacement();
        await onInsertImageAt(box, dataUrl);
        return;
      }

      if (activeTool === 'ink') {
        const pts = inkPoints;
        setInkPoints([]);
        if (pts.length >= 2) {
          await onInsertShape({ shape_type: 'ink', points: pts });
        }
        return;
      }

      setDragRect(null);

      if (activeTool === 'add-textbox') {
        const box: [number, number, number, number] =
          w > 30 && h > 16
            ? [x0, y0, x1, y1]
            : [
                Math.min(pageWidthPt - 220, sx),
                Math.min(pageHeightPt - 60, sy),
                Math.min(pageWidthPt - 12, sx + 220),
                Math.min(pageHeightPt - 12, sy + 64),
              ];
        setActiveEdit({
          mode: 'new',
          blockId: `new_${Date.now()}`,
          bbox: box,
          initialHtml: '<p>Escribe aquí...</p>',
        });
        return;
      }

      if (activeTool === 'sticky-note') {
        const noteText = window.prompt('Escribe el comentario para la nota adhesiva:', 'Revisar este apartado');
        if (noteText !== null) {
          await onAddAnnotation({
            annot_type: 'sticky_note',
            bbox: [sx, sy, sx + 24, sy + 24],
            text: noteText,
            color: '#eab308',
          });
        }
        return;
      }

      if (activeTool === 'stamp') {
        const box: [number, number, number, number] =
          w > 40 && h > 20 ? [x0, y0, x1, y1] : [sx, sy, Math.min(pageWidthPt - 12, sx + 140), Math.min(pageHeightPt - 12, sy + 42)];
        await onAddAnnotation({
          annot_type: 'stamp',
          bbox: box,
          stamp_label: drawStyle.stampLabel,
          color: drawStyle.stampColor,
        });
        return;
      }

      if (activeTool === 'link') {
        if (w < 10 || h < 8) return;
        const url = window.prompt('URL de destino del vínculo:', 'https://');
        if (url) {
          await onAddAnnotation({
            annot_type: 'link',
            bbox: [x0, y0, x1, y1],
            uri: url,
          });
        }
        return;
      }

      if (activeTool === 'redact') {
        if (w < 8 || h < 6) return;
        await onRedactArea([x0, y0, x1, y1]);
        return;
      }

      if (activeTool === 'shape-line' || activeTool === 'shape-arrow') {
        if (Math.hypot(endPt[0] - sx, endPt[1] - sy) < 6) return;
        await onInsertShape({
          shape_type: activeTool === 'shape-arrow' ? 'arrow' : 'line',
          points: [[sx, sy], endPt],
        });
        return;
      }

      if (activeTool.startsWith('shape-')) {
        if (w < 6 || h < 6) return;
        const map: Record<string, string> = {
          'shape-rect': 'rect',
          'shape-rounded': 'rounded_rect',
          'shape-ellipse': 'ellipse',
          'shape-highlight': 'highlight_rect',
        };
        await onInsertShape({
          shape_type: map[activeTool] || 'rect',
          bbox: [x0, y0, x1, y1],
        });
      }
    };

    const cursorStyle = pendingPlacement
      ? 'crosshair'
      : activeTool === 'hand'
      ? 'grab'
      : activeTool === 'edit-text'
      ? 'default'
      : 'crosshair';

    // When editing an existing block transparently, hide ONLY that block's underlying glyphs from the PDF background image
    const excludeRects =
      activeEdit && activeEdit.mode === 'existing'
        ? activeEdit.lineBboxes && activeEdit.lineBboxes.length > 0
          ? activeEdit.lineBboxes
          : activeEdit.originalBbox
          ? [activeEdit.originalBbox]
          : undefined
        : undefined;

    const bgRenderUrl = api.renderPageUrl(docId, pageIdx, renderScale, renderVersion, excludeRects, 'text');

    const boxW_pt = activeEdit ? Math.max(30, activeEdit.bbox[2] - activeEdit.bbox[0]) : 100;
    const boxH_pt = activeEdit ? Math.max(16, activeEdit.bbox[3] - activeEdit.bbox[1]) : 24;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <input
          ref={replaceImgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f || !activeImage) return;
            const imgTarget = activeImage;
            const reader = new FileReader();
            reader.onload = async () => {
              const dataUrl = String(reader.result);
              setActiveImage(null);
              await onEditImageObject({
                action: 'replace',
                xref: imgTarget.image.xref,
                original_bbox: imgTarget.image.bbox,
                target_bbox: imgTarget.bbox,
                image_data_url: dataUrl,
              });
            };
            reader.readAsDataURL(f);
            e.target.value = '';
          }}
        />

        {pendingPlacement && (
          <div
            style={{
              background: '#1e293b',
              color: '#fff',
              padding: '6px 14px',
              borderRadius: 999,
              fontSize: 12.5,
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            }}
          >
            <span>
              Haz clic o arrastra sobre la página para colocar tu{' '}
              <strong>{pendingPlacement.kind === 'signature' ? 'firma' : 'imagen'}</strong>
            </span>
            <button
              onClick={onClearPendingPlacement}
              style={{ border: 'none', background: '#475569', color: '#fff', borderRadius: 4, padding: '2px 8px', cursor: 'pointer' }}
            >
              Cancelar
            </button>
          </div>
        )}

        <div
          ref={stageRef}
          className="page-stage"
          style={{ width: stageW, height: stageH, cursor: cursorStyle }}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleStageMouseMove}
          onMouseUp={handleStageMouseUp}
        >
          <img className="page-render-img" src={bgRenderUrl} alt={`Página ${pageIdx + 1}`} draggable={false} />

          {/* Search Highlights */}
          {searchMatches
            .filter((m) => m.page === pageIdx)
            .map((m, i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: m.bbox[0] * pxPerPt,
                  top: m.bbox[1] * pxPerPt,
                  width: (m.bbox[2] - m.bbox[0]) * pxPerPt,
                  height: (m.bbox[3] - m.bbox[1]) * pxPerPt,
                  background: 'rgba(250, 204, 21, 0.45)',
                  border: '1.5px solid #ca8a04',
                  pointerEvents: 'none',
                }}
              />
            ))}

          {/* Existing Editable Text Blocks (Always visible selection guides when showTextGuides is on) */}
          {!pendingPlacement &&
            elements?.text_blocks.map((blk) => {
              if (activeEdit?.blockId === blk.id) return null;
              if (!showTextGuides && activeTool !== 'edit-text') return null;
              return (
                <div
                  key={blk.id}
                  className={`text-block-hitbox ${showTextGuides ? 'show-guides' : ''}`}
                  style={{
                    left: blk.bbox[0] * pxPerPt,
                    top: blk.bbox[1] * pxPerPt,
                    width: Math.max(12, (blk.bbox[2] - blk.bbox[0]) * pxPerPt),
                    height: Math.max(10, (blk.bbox[3] - blk.bbox[1]) * pxPerPt),
                    pointerEvents: activeTool === 'edit-text' ? 'auto' : 'none',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditingBlock(blk);
                  }}
                  title={`Texto (${blk.font_family}, ${blk.font_size}pt) — Clic para editar`}
                >
                  <span className="edit-badge">Editar texto ({blk.font_family} {blk.font_size}pt)</span>
                </div>
              );
            })}

          {/* Existing Embedded Image Objects (Selectable, Movable, Resizable, Replaceable, Deletable) */}
          {!pendingPlacement &&
            elements?.images.map((img) => {
              if (activeImage?.image.id === img.id) return null;
              if (!showTextGuides && activeTool !== 'edit-text') return null;
              return (
                <div
                  key={img.id}
                  className={`image-block-hitbox ${showTextGuides ? 'show-guides' : ''}`}
                  style={{
                    left: img.bbox[0] * pxPerPt,
                    top: img.bbox[1] * pxPerPt,
                    width: Math.max(14, (img.bbox[2] - img.bbox[0]) * pxPerPt),
                    height: Math.max(14, (img.bbox[3] - img.bbox[1]) * pxPerPt),
                    pointerEvents: activeTool === 'edit-text' ? 'auto' : 'none',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    startSelectingImage(img);
                  }}
                  title={`Imagen (${img.width}×${img.height}) — Clic para seleccionar, mover, reemplazar o eliminar`}
                >
                  <span className="edit-badge">Imagen ({img.width}×{img.height})</span>
                </div>
              );
            })}

          {/* Active Selected Image Object */}
          {activeImage && (
            <div
              className="active-image-box"
              style={{
                left: activeImage.bbox[0] * pxPerPt,
                top: activeImage.bbox[1] * pxPerPt,
                width: Math.max(16, (activeImage.bbox[2] - activeImage.bbox[0]) * pxPerPt),
                height: Math.max(16, (activeImage.bbox[3] - activeImage.bbox[1]) * pxPerPt),
              }}
              onMouseDown={(e) => startMoveOrResizeImage(e, 'move')}
            >
              <div className="editor-floating-bar" onMouseDown={(e) => e.stopPropagation()}>
                {activeImage.dirty && (
                  <button
                    className="editor-floating-btn apply"
                    onClick={commitActiveEdit}
                    title="Aplicar nueva posición/tamaño de la imagen"
                  >
                    <Check size={12} /> Aplicar
                  </button>
                )}
                <button
                  className="editor-floating-btn replace"
                  onClick={() => replaceImgInputRef.current?.click()}
                  title="Reemplazar por otra imagen"
                >
                  <ImagePlus size={12} /> Reemplazar
                </button>
                <button
                  className="editor-floating-btn danger"
                  onClick={async () => {
                    const img = activeImage.image;
                    setActiveImage(null);
                    await onEditImageObject({
                      action: 'delete',
                      xref: img.xref,
                      original_bbox: img.bbox,
                    });
                  }}
                  title="Eliminar imagen del PDF"
                >
                  <Trash2 size={12} /> Eliminar
                </button>
                <button
                  className="editor-floating-btn cancel"
                  onClick={cancelActiveEdit}
                  title="Deseleccionar (Esc)"
                >
                  <X size={12} />
                </button>
              </div>

              <div className="resize-handle nw" onMouseDown={(e) => startMoveOrResizeImage(e, 'nw')} />
              <div className="resize-handle n" onMouseDown={(e) => startMoveOrResizeImage(e, 'n')} />
              <div className="resize-handle ne" onMouseDown={(e) => startMoveOrResizeImage(e, 'ne')} />
              <div className="resize-handle e" onMouseDown={(e) => startMoveOrResizeImage(e, 'e')} />
              <div className="resize-handle se" onMouseDown={(e) => startMoveOrResizeImage(e, 'se')} />
              <div className="resize-handle s" onMouseDown={(e) => startMoveOrResizeImage(e, 's')} />
              <div className="resize-handle sw" onMouseDown={(e) => startMoveOrResizeImage(e, 'sw')} />
              <div className="resize-handle w" onMouseDown={(e) => startMoveOrResizeImage(e, 'w')} />
            </div>
          )}

          {/* Active Transparent 1:1 Word-style Rich Text Editor */}
          {activeEdit && (
            <div
              className="active-editor-box"
              style={{
                left: activeEdit.bbox[0] * pxPerPt,
                top: activeEdit.bbox[1] * pxPerPt,
                width: boxW_pt * pxPerPt,
                minHeight: boxH_pt * pxPerPt,
                background: wordStyle.bgColor !== 'transparent' ? wordStyle.bgColor : 'transparent',
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="editor-floating-bar">
                <button
                  className="editor-floating-btn"
                  style={{ background: '#334155', color: '#fff', cursor: 'move' }}
                  onMouseDown={(e) => startMoveOrResizeText(e, 'move')}
                  title="Arrastrar para mover bloque"
                >
                  <Move size={12} />
                </button>
                <button
                  className="editor-floating-btn apply"
                  onClick={commitActiveEdit}
                  title="Aplicar cambios al PDF (Ctrl+Enter)"
                >
                  <Check size={12} /> Aplicar
                </button>
                <button
                  className="editor-floating-btn cancel"
                  onClick={cancelActiveEdit}
                  title="Cancelar (Esc)"
                >
                  <X size={12} />
                </button>
                {activeEdit.mode === 'existing' && (
                  <button
                    className="editor-floating-btn danger"
                    onClick={deleteActiveBlock}
                    title="Eliminar este bloque de texto del PDF"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                className="rich-editable-area"
                style={{
                  width: `${boxW_pt}pt`,
                  minHeight: `${boxH_pt}pt`,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  fontFamily: `"${wordStyle.fontFamily}", Arial, sans-serif`,
                  fontSize: `${wordStyle.fontSize}pt`,
                  color: wordStyle.color,
                  textAlign: wordStyle.align,
                  lineHeight: wordStyle.lineHeight,
                }}
                onMouseUp={syncToolbarFromCursor}
                onKeyUp={syncToolbarFromCursor}
                onInput={() => {
                  if (!editorRef.current || !activeEdit) return;
                  const neededPtH = Math.ceil((editorRef.current.scrollHeight * 72) / 96);
                  const curH = activeEdit.bbox[3] - activeEdit.bbox[1];
                  if (neededPtH > curH + 1) {
                    const nextY1 = Math.min(pageHeightPt - 4, activeEdit.bbox[1] + neededPtH);
                    setActiveEdit((prev) => (prev ? { ...prev, bbox: [prev.bbox[0], prev.bbox[1], prev.bbox[2], nextY1] } : null));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelActiveEdit();
                  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    commitActiveEdit();
                  }
                }}
              />

              <div className="resize-handle nw" onMouseDown={(e) => startMoveOrResizeText(e, 'nw')} />
              <div className="resize-handle ne" onMouseDown={(e) => startMoveOrResizeText(e, 'ne')} />
              <div className="resize-handle e" onMouseDown={(e) => startMoveOrResizeText(e, 'e')} />
              <div className="resize-handle s" onMouseDown={(e) => startMoveOrResizeText(e, 's')} />
              <div className="resize-handle se" onMouseDown={(e) => startMoveOrResizeText(e, 'se')} />
              <div className="resize-handle sw" onMouseDown={(e) => startMoveOrResizeText(e, 'sw')} />
              <div className="resize-handle w" onMouseDown={(e) => startMoveOrResizeText(e, 'w')} />
            </div>
          )}

          {/* Live SVG Drawing Preview */}
          {(dragRect || inkPoints.length > 1) && (
            <svg
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
              viewBox={`0 0 ${pageWidthPt} ${pageHeightPt}`}
            >
              {dragRect && (activeTool === 'shape-line' || activeTool === 'shape-arrow') && (
                <line
                  x1={dragRect[0]}
                  y1={dragRect[1]}
                  x2={dragRect[2]}
                  y2={dragRect[3]}
                  stroke={drawStyle.strokeColor}
                  strokeWidth={drawStyle.strokeWidth}
                />
              )}
              {dragRect && activeTool === 'shape-ellipse' && (
                <ellipse
                  cx={(dragRect[0] + dragRect[2]) / 2}
                  cy={(dragRect[1] + dragRect[3]) / 2}
                  rx={Math.abs(dragRect[2] - dragRect[0]) / 2}
                  ry={Math.abs(dragRect[3] - dragRect[1]) / 2}
                  stroke={drawStyle.strokeColor}
                  strokeWidth={drawStyle.strokeWidth}
                  fill={drawStyle.fillColor === 'transparent' ? 'none' : drawStyle.fillColor}
                  fillOpacity={drawStyle.opacity}
                />
              )}
              {dragRect && activeTool !== 'shape-line' && activeTool !== 'shape-arrow' && activeTool !== 'shape-ellipse' && (
                <rect
                  x={Math.min(dragRect[0], dragRect[2])}
                  y={Math.min(dragRect[1], dragRect[3])}
                  width={Math.abs(dragRect[2] - dragRect[0])}
                  height={Math.abs(dragRect[3] - dragRect[1])}
                  stroke={activeTool === 'redact' ? '#dc2626' : activeTool === 'add-textbox' ? '#2563eb' : drawStyle.strokeColor}
                  strokeWidth={activeTool === 'shape-highlight' ? 0 : 1.5}
                  strokeDasharray={activeTool === 'add-textbox' || pendingPlacement ? '4 3' : undefined}
                  fill={
                    activeTool === 'redact'
                      ? 'rgba(0,0,0,0.65)'
                      : activeTool === 'shape-highlight'
                      ? 'rgba(250,204,21,0.4)'
                      : drawStyle.fillColor === 'transparent'
                      ? 'rgba(37,99,235,0.06)'
                      : drawStyle.fillColor
                  }
                  fillOpacity={drawStyle.opacity}
                />
              )}
              {inkPoints.length > 1 && (
                <polyline
                  points={inkPoints.map((p) => `${p[0]},${p[1]}`).join(' ')}
                  fill="none"
                  stroke={drawStyle.strokeColor}
                  strokeWidth={drawStyle.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          )}
        </div>
      </div>
    );
  }
);
