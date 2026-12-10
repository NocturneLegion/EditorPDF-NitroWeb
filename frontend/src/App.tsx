import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileImage,
  FilePlus,
  FileText,
  FolderOpen,
  Printer,
  Redo2,
  Save,
  Search,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from './api';
import { BackstageFileMenu } from './components/BackstageFileMenu';
import { Modals } from './components/Modals';
import { PageCanvas, type PageCanvasHandle } from './components/PageCanvas';
import { Ribbon } from './components/Ribbon';
import { Sidebar } from './components/Sidebar';
import type {
  ActiveTool,
  DocInfo,
  DrawStyleState,
  FontOption,
  PageElements,
  RibbonTab,
  SearchMatch,
  WordStyleState,
} from './types';

declare global {
  interface Window {
    showOpenFilePicker?: (opts?: any) => Promise<any[]>;
    showSaveFilePicker?: (opts?: any) => Promise<any>;
  }
}

export function App() {
  const [fonts, setFonts] = useState<FontOption[]>([]);
  const [doc, setDoc] = useState<DocInfo | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [renderVersion, setRenderVersion] = useState(1);
  const [elements, setElements] = useState<PageElements | null>(null);

  const [activeTab, setActiveTab] = useState<RibbonTab>('inicio');
  const [activeTool, setActiveTool] = useState<ActiveTool>('edit-text');
  const [zoom, setZoom] = useState(1.1);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showTextGuides, setShowTextGuides] = useState(true);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [isEditingText, setIsEditingText] = useState(false);

  const [wordStyle, setWordStyle] = useState<WordStyleState>({
    fontFamily: 'Segoe UI',
    fontSize: 11.5,
    color: '#0f172a',
    highlightColor: 'transparent',
    bgColor: 'transparent',
    borderColor: '#cbd5e1',
    borderWidth: 0,
    align: 'left',
    lineHeight: 1.25,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
  });

  const [drawStyle, setDrawStyle] = useState<DrawStyleState>({
    strokeColor: '#e35205',
    fillColor: 'transparent',
    strokeWidth: 2,
    opacity: 1,
    dashed: false,
    stampLabel: 'APROBADO',
    stampColor: '#16a34a',
  });

  const [pendingPlacement, setPendingPlacement] = useState<{
    kind: 'image' | 'signature';
    dataUrl: string;
    aspect: number;
  } | null>(null);

  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [matchIdx, setMatchIdx] = useState(0);

  const [toast, setToast] = useState<string | null>(null);
  const [recentFiles, setRecentFiles] = useState<{ name: string; date: string; size: number }[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('nitroweb_recents') || '[]');
    } catch {
      return [];
    }
  });

  const fileHandleRef = useRef<any>(null);
  const pageCanvasRef = useRef<PageCanvasHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imagesToPdfInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    api.listFonts().then((d) => setFonts(d.fonts)).catch(() => {});
  }, []);

  const refreshPageElements = useCallback(async (docId: string, pageIdx: number) => {
    try {
      const el = await api.getPageElements(docId, pageIdx);
      setElements(el);
    } catch {
      setElements(null);
    }
  }, []);

  const recordRecent = useCallback((d: DocInfo) => {
    setRecentFiles((prev) => {
      const filtered = prev.filter((x) => x.name !== d.filename);
      const next = [{ name: d.filename, date: new Date().toLocaleString(), size: d.file_size }, ...filtered].slice(0, 10);
      localStorage.setItem('nitroweb_recents', JSON.stringify(next));
      return next;
    });
  }, []);

  const handleDocUpdated = useCallback(
    (updated: DocInfo, msg?: string) => {
      setDoc(updated);
      setRenderVersion((v) => v + 1);
      setCurrentPage((prev) => Math.min(prev, Math.max(0, updated.page_count - 1)));
      if (msg) notify(msg);
    },
    [notify]
  );

  useEffect(() => {
    if (doc) {
      const safePage = Math.min(currentPage, Math.max(0, doc.page_count - 1));
      refreshPageElements(doc.doc_id, safePage);
    } else {
      setElements(null);
    }
  }, [doc, currentPage, renderVersion, refreshPageElements]);

  const openPdfFileObject = async (file: File) => {
    try {
      const info = await api.openPdf(file);
      setCurrentPage(0);
      handleDocUpdated(info, `Abierto: ${info.filename}`);
      recordRecent(info);
      setActiveTab('editar');
      setActiveTool('edit-text');
    } catch (err: any) {
      if (err?.message === 'PASSWORD_REQUIRED' || err?.message === 'INVALID_PASSWORD') {
        const pw = window.prompt('Este PDF está protegido. Ingresa la contraseña para abrirlo:');
        if (pw !== null) {
          try {
            const info = await api.openPdf(file, pw);
            setCurrentPage(0);
            handleDocUpdated(info, `Abierto: ${info.filename}`);
            recordRecent(info);
          } catch {
            notify('Contraseña incorrecta.');
          }
        }
      } else {
        notify(err?.message || 'Error al abrir el PDF');
      }
    }
  };

  const handleOpenFile = async () => {
    if (window.showOpenFilePicker) {
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'Documentos PDF', accept: { 'application/pdf': ['.pdf'] } }],
          multiple: false,
        });
        fileHandleRef.current = handle;
        const file = await handle.getFile();
        await openPdfFileObject(file);
        return;
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
      }
    }
    fileHandleRef.current = null;
    fileInputRef.current?.click();
  };

  const handleSaveAs = async (optimize = false) => {
    if (!doc) return;
    try {
      const blob = await api.fetchPdfBlob(doc.doc_id, optimize);
      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: doc.filename,
            types: [{ description: 'Documento PDF', accept: { 'application/pdf': ['.pdf'] } }],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          fileHandleRef.current = handle;
          const renamed = await api.renameDoc(doc.doc_id, handle.name || doc.filename);
          setDoc({ ...renamed, dirty: false });
          notify(`Guardado en ${handle.name}`);
          return;
        } catch (e: any) {
          if (e?.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.filename;
      a.click();
      URL.revokeObjectURL(url);
      setDoc({ ...doc, dirty: false });
      notify(`Descargado: ${doc.filename}`);
    } catch (err: any) {
      notify(err?.message || 'Error al guardar');
    }
  };

  const handleSaveDirect = async () => {
    if (!doc) return;
    if (fileHandleRef.current?.createWritable) {
      try {
        const blob = await api.fetchPdfBlob(doc.doc_id, false);
        const writable = await fileHandleRef.current.createWritable();
        await writable.write(blob);
        await writable.close();
        setDoc({ ...doc, dirty: false });
        notify(`Cambios guardados en ${doc.filename}`);
        return;
      } catch {
        // fallback to Save As
      }
    }
    await handleSaveAs(false);
  };

  const handlePrint = async () => {
    if (!doc) return;
    try {
      const blob = await api.fetchPdfBlob(doc.doc_id, false);
      const url = URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      };
    } catch {
      notify('No se pudo preparar la impresión');
    }
  };

  const handleUndo = async () => {
    if (!doc?.can_undo) return;
    const updated = await api.undo(doc.doc_id);
    handleDocUpdated(updated, 'Acción deshecha');
  };

  const handleRedo = async () => {
    if (!doc?.can_redo) return;
    const updated = await api.redo(doc.doc_id);
    handleDocUpdated(updated, 'Acción rehacer');
  };

  const handleCloseDocument = async () => {
    if (!doc) return;
    if (doc.dirty) {
      const ok = window.confirm(`"${doc.filename}" tiene cambios sin guardar.\n¿Deseas cerrarlo de todas formas y volver al inicio?`);
      if (!ok) return;
    }
    const idToClose = doc.doc_id;
    fileHandleRef.current = null;
    setDoc(null);
    setElements(null);
    setCurrentPage(0);
    setSearchMatches([]);
    setShowFind(false);
    setPendingPlacement(null);
    setActiveTab('inicio');
    api.closeDoc(idToClose).catch(() => {});
    notify('Documento cerrado');
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFile();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveDirect();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (doc) setShowFind((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        if (doc) setActiveModal('find-replace');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isEditingText) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !isEditingText) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const runSearch = async (q: string) => {
    setFindQuery(q);
    if (!doc || !q.trim()) {
      setSearchMatches([]);
      return;
    }
    const res = await api.searchText(doc.doc_id, q);
    setSearchMatches(res.matches);
    setMatchIdx(0);
    if (res.matches.length > 0) {
      setCurrentPage(res.matches[0].page);
    }
  };

  const pageMeta = doc?.pages[currentPage];

  return (
    <div
      className="app-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f && f.name.toLowerCase().endsWith('.pdf')) {
          fileHandleRef.current = null;
          await openPdfFileObject(f);
        }
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await openPdfFileObject(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            const url = String(reader.result);
            const img = new Image();
            img.onload = () => {
              setPendingPlacement({ kind: 'image', dataUrl: url, aspect: img.width / Math.max(1, img.height) });
            };
            img.src = url;
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imagesToPdfInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const list = Array.from(e.target.files || []);
          if (list.length > 0) {
            const created = await api.createFromImages(list, 'Imagenes_a_PDF.pdf');
            handleDocUpdated(created, 'PDF creado desde imágenes');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept=".pdf,application/pdf"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f && doc) {
            const updated = await api.mergePdf(doc.doc_id, f);
            handleDocUpdated(updated, `Combinado con ${f.name}`);
          }
          e.target.value = '';
        }}
      />

      {/* Quick Access Top Bar */}
      <header className="qat-bar">
        <div className="qat-left">
          <div className="app-brand">
            <span className="brand-badge">PDF</span>
            <span>NitroWeb PDF Pro</span>
          </div>
          <div className="qat-divider" />
          <button className="qat-btn" onClick={handleOpenFile} title="Abrir PDF (Ctrl+O)">
            <FolderOpen size={15} />
          </button>
          <button className="qat-btn" disabled={!doc} onClick={handleSaveDirect} title="Guardar (Ctrl+S)">
            <Save size={15} />
          </button>
          <button className="qat-btn" disabled={!doc} onClick={handlePrint} title="Imprimir (Ctrl+P)">
            <Printer size={15} />
          </button>
          <div className="qat-divider" />
          <button
            className="qat-btn"
            disabled={!doc?.can_undo}
            onClick={handleUndo}
            title={doc?.undo_label ? `Deshacer: ${doc.undo_label} (Ctrl+Z)` : 'Deshacer (Ctrl+Z)'}
          >
            <Undo2 size={15} />
          </button>
          <button
            className="qat-btn"
            disabled={!doc?.can_redo}
            onClick={handleRedo}
            title={doc?.redo_label ? `Rehacer: ${doc.redo_label} (Ctrl+Y)` : 'Rehacer (Ctrl+Y)'}
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="doc-title-pill">
          <span className="doc-title-name">{doc ? doc.filename : 'Sin documento abierto'}</span>
          {doc?.dirty && <span className="dirty-dot" title="Cambios sin guardar">●</span>}
          {doc && (
            <>
              <span style={{ color: '#94a3b8', fontSize: 11 }}>
                ({doc.page_count} pág.)
              </span>
              <button
                className="qat-btn"
                style={{ height: 20, minWidth: 20, padding: '0 4px', marginLeft: 2, color: '#cbd5e1' }}
                onClick={handleCloseDocument}
                title="Cerrar documento y volver al inicio"
              >
                <X size={13} />
              </button>
            </>
          )}
        </div>

        <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
          Edición Profesional de PDF
        </div>
      </header>

      {/* Nitro Pro Style Ribbon */}
      <Ribbon
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activeTool={activeTool}
        setActiveTool={setActiveTool}
        doc={doc}
        fonts={fonts}
        wordStyle={wordStyle}
        onWordCommand={(cmd, val) => pageCanvasRef.current?.execWordCommand(cmd, val)}
        onWordStylePatch={(patch) => setWordStyle((prev) => ({ ...prev, ...patch }))}
        drawStyle={drawStyle}
        onDrawStylePatch={(patch) => setDrawStyle((prev) => ({ ...prev, ...patch }))}
        zoom={zoom}
        setZoom={setZoom}
        showTextGuides={showTextGuides}
        setShowTextGuides={setShowTextGuides}
        showSidebar={showSidebar}
        setShowSidebar={setShowSidebar}
        isEditingText={isEditingText}
        onOpenFile={handleOpenFile}
        onSaveFile={handleSaveDirect}
        onOpenModal={setActiveModal}
        onRotateCurrent={async (angle) => {
          if (!doc) return;
          const updated = await api.rotatePages(doc.doc_id, [currentPage], angle);
          handleDocUpdated(updated, `Página rotada ${angle}°`);
        }}
        onInsertBlankPage={async () => {
          if (!doc) return;
          const updated = await api.insertBlankPage(doc.doc_id, currentPage + 1);
          setCurrentPage(currentPage + 1);
          handleDocUpdated(updated, 'Página en blanco insertada');
        }}
        onDuplicatePage={async () => {
          if (!doc) return;
          const updated = await api.duplicatePage(doc.doc_id, currentPage);
          setCurrentPage(currentPage + 1);
          handleDocUpdated(updated, 'Página duplicada');
        }}
        onDeleteCurrentPage={async () => {
          if (!doc) return;
          if (doc.page_count <= 1) {
            notify('El documento debe tener al menos una página.');
            return;
          }
          const updated = await api.deletePages(doc.doc_id, [currentPage]);
          handleDocUpdated(updated, 'Página eliminada');
        }}
        onInsertImagePrompt={() => imageInputRef.current?.click()}
        onMergePdfPrompt={() => mergeInputRef.current?.click()}
        onToggleFind={() => setShowFind((v) => !v)}
        onPrint={handlePrint}
      />

      {/* Backstage File Menu */}
      {activeTab === 'archivo' && (
        <BackstageFileMenu
          doc={doc}
          recentFiles={recentFiles}
          onClose={() => setActiveTab('inicio')}
          onOpenFile={handleOpenFile}
          onOpenSample={async () => {
            fileHandleRef.current = null;
            const info = await api.createSample();
            setCurrentPage(0);
            handleDocUpdated(info, 'PDF de muestra cargado');
            setActiveTab('editar');
            setActiveTool('edit-text');
          }}
          onOpenImagesToPdf={() => imagesToPdfInputRef.current?.click()}
          onOpenModal={setActiveModal}
          onSaveDirect={handleSaveDirect}
          onSaveAs={() => handleSaveAs(false)}
          onSaveOptimized={() => handleSaveAs(true)}
          onPrint={handlePrint}
          onCloseDocument={handleCloseDocument}
        />
      )}

      {/* Main Workspace */}
      {!doc ? (
        <div className="welcome-screen">
          <div className="welcome-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <span className="brand-badge" style={{ fontSize: 13, padding: '4px 10px' }}>NitroWeb PDF Pro</span>
              <h1 style={{ margin: 0, fontSize: 22 }}>Suite Profesional de Creación y Edición PDF</h1>
            </div>
            <p style={{ color: '#475569', marginTop: 4, fontSize: 14 }}>
              Edita texto directamente dentro de tus archivos PDF con fuentes, tamaños y alineaciones tipo Microsoft Word,
              conservando imágenes, tablas y diseño original. También puedes arrastrar un archivo PDF aquí.
            </p>

            <div className="bs-card-grid">
              <button className="bs-action-card" onClick={handleOpenFile}>
                <FolderOpen size={28} color="#e35205" />
                <strong>Abrir Archivo PDF</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Selecciona un PDF desde tu equipo para visualizarlo y editarlo.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={async () => {
                  fileHandleRef.current = null;
                  const info = await api.createSample();
                  setCurrentPage(0);
                  handleDocUpdated(info, 'PDF de muestra abierto');
                  setActiveTab('editar');
                  setActiveTool('edit-text');
                }}
              >
                <Sparkles size={28} color="#2563eb" />
                <strong>Probar PDF Editable</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Abre un documento de muestra para probar la edición de texto en vivo.</span>
              </button>

              <button className="bs-action-card" onClick={() => setActiveModal('word-composer')}>
                <FileText size={28} color="#0f766e" />
                <strong>Redactor Tipo Word</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Escribe un documento con formato Word y conviértelo a PDF al instante.</span>
              </button>

              <button className="bs-action-card" onClick={() => setActiveModal('new-blank')}>
                <FilePlus size={28} color="#7c3aed" />
                <strong>PDF en Blanco / Plantilla</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Crea páginas A4, Carta u Oficio en blanco, rayadas o cuadriculadas.</span>
              </button>

              <button className="bs-action-card" onClick={() => imagesToPdfInputRef.current?.click()}>
                <FileImage size={28} color="#0284c7" />
                <strong>Imágenes a PDF</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Convierte fotos o escaneos PNG/JPG en un archivo PDF multipágina.</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="workspace-body">
          {showSidebar && (
            <Sidebar
              doc={doc}
              currentPage={currentPage}
              renderVersion={renderVersion}
              annotations={elements?.annotations || []}
              onSelectPage={(idx) => setCurrentPage(idx)}
              onReorderPages={async (order) => {
                const updated = await api.reorderPages(doc.doc_id, order);
                handleDocUpdated(updated, 'Orden de páginas actualizado');
              }}
              onDeleteAnnotation={async (xref) => {
                const updated = await api.deleteAnnotation(doc.doc_id, currentPage, xref);
                handleDocUpdated(updated, 'Anotación eliminada');
              }}
            />
          )}

          <main className="viewer-viewport">
            {showFind && (
              <div className="find-bar">
                <Search size={15} color="#64748b" />
                <input
                  className="form-input"
                  style={{ width: 200, padding: '4px 8px' }}
                  placeholder="Buscar en el PDF..."
                  value={findQuery}
                  onChange={(e) => runSearch(e.target.value)}
                  autoFocus
                />
                <span style={{ fontSize: 12, color: '#475569' }}>
                  {searchMatches.length > 0 ? `${matchIdx + 1}/${searchMatches.length}` : '0'}
                </span>
                <button
                  className="r-btn-sm"
                  disabled={searchMatches.length === 0}
                  onClick={() => {
                    const next = (matchIdx - 1 + searchMatches.length) % searchMatches.length;
                    setMatchIdx(next);
                    setCurrentPage(searchMatches[next].page);
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  className="r-btn-sm"
                  disabled={searchMatches.length === 0}
                  onClick={() => {
                    const next = (matchIdx + 1) % searchMatches.length;
                    setMatchIdx(next);
                    setCurrentPage(searchMatches[next].page);
                  }}
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  className="r-btn-sm"
                  onClick={() => {
                    setShowFind(false);
                    setSearchMatches([]);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {pageMeta && (
              <PageCanvas
                ref={pageCanvasRef}
                docId={doc.doc_id}
                pageIdx={currentPage}
                pageWidthPt={pageMeta.width}
                pageHeightPt={pageMeta.height}
                zoom={zoom}
                renderVersion={renderVersion}
                elements={elements}
                activeTool={activeTool}
                showTextGuides={showTextGuides}
                wordStyle={wordStyle}
                onSyncWordStyle={(patch) => setWordStyle((prev) => ({ ...prev, ...patch }))}
                drawStyle={drawStyle}
                searchMatches={searchMatches}
                pendingPlacement={pendingPlacement}
                onClearPendingPlacement={() => setPendingPlacement(null)}
                onEditingStateChange={setIsEditingText}
                onCommitEditText={async (payload) => {
                  const base = {
                    html_content: payload.html_content,
                    plain_text: payload.plain_text,
                    font_family: wordStyle.fontFamily,
                    font_size: wordStyle.fontSize,
                    color: wordStyle.color,
                    align: wordStyle.align,
                    line_height: wordStyle.lineHeight,
                    bg_color: wordStyle.bgColor,
                    border_color: wordStyle.borderColor,
                    border_width: wordStyle.borderWidth,
                  };
                  if (payload.mode === 'existing') {
                    const updated = await api.editTextBlock(doc.doc_id, currentPage, {
                      ...base,
                      original_bbox: payload.original_bbox,
                      line_bboxes: payload.line_bboxes,
                      target_bbox: payload.target_bbox,
                      delete_only: payload.delete_only,
                    });
                    handleDocUpdated(updated, payload.delete_only ? 'Texto eliminado del PDF' : 'Texto actualizado en el PDF');
                  } else {
                    const updated = await api.insertTextBox(doc.doc_id, currentPage, {
                      ...base,
                      bbox: payload.target_bbox,
                      padding: 2,
                    });
                    handleDocUpdated(updated, 'Cuadro de texto insertado');
                  }
                }}
                onInsertShape={async (payload) => {
                  const updated = await api.insertShape(doc.doc_id, currentPage, {
                    ...payload,
                    stroke_color: drawStyle.strokeColor,
                    fill_color: drawStyle.fillColor,
                    stroke_width: drawStyle.strokeWidth,
                    opacity: drawStyle.opacity,
                    dashed: drawStyle.dashed,
                  });
                  handleDocUpdated(updated);
                }}
                onAddAnnotation={async (payload) => {
                  const updated = await api.addAnnotation(doc.doc_id, currentPage, payload);
                  handleDocUpdated(updated, 'Anotación agregada');
                }}
                onRedactArea={async (bbox) => {
                  const updated = await api.redactArea(doc.doc_id, currentPage, bbox);
                  handleDocUpdated(updated, 'Área censurada permanentemente');
                }}
                onInsertImageAt={async (bbox, dataUrl) => {
                  const updated = await api.insertImage(doc.doc_id, currentPage, { bbox, image_data_url: dataUrl });
                  handleDocUpdated(updated, 'Imagen/Firma insertada en el PDF');
                }}
                onEditImageObject={async (payload) => {
                  const updated = await api.editImageObject(doc.doc_id, currentPage, payload);
                  const msgs = {
                    delete: 'Imagen eliminada del PDF',
                    replace: 'Imagen reemplazada en el PDF',
                    transform: 'Imagen actualizada en el PDF',
                  };
                  handleDocUpdated(updated, msgs[payload.action]);
                }}
              />
            )}
          </main>
        </div>
      )}

      {/* Status Bar */}
      <footer className="status-bar">
        <div className="status-group">
          {doc && pageMeta ? (
            <>
              <button className="r-btn-sm" disabled={currentPage <= 0} onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}>
                <ChevronLeft size={14} />
              </button>
              <span>
                Página <strong>{currentPage + 1}</strong> de <strong>{doc.page_count}</strong>
              </span>
              <button
                className="r-btn-sm"
                disabled={currentPage >= doc.page_count - 1}
                onClick={() => setCurrentPage((p) => Math.min(doc.page_count - 1, p + 1))}
              >
                <ChevronRight size={14} />
              </button>
              <span style={{ color: '#94a3b8' }}>|</span>
              <span>
                {Math.round((pageMeta.width * 25.4) / 72)} × {Math.round((pageMeta.height * 25.4) / 72)} mm
              </span>
            </>
          ) : (
            <span>Listo</span>
          )}
        </div>

        <div className="status-group">
          <span>
            Herramienta: <strong>{activeTool === 'edit-text' ? 'Editar Textos e Imágenes (clic sobre cualquier cuadro)' : activeTool}</strong>
          </span>
          {doc && (
            <>
              <span style={{ color: '#94a3b8' }}>|</span>
              <button className="r-btn-sm" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}>
                <ZoomOut size={13} />
              </button>
              <span style={{ minWidth: 42, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
              <button className="r-btn-sm" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(2)))}>
                <ZoomIn size={13} />
              </button>
            </>
          )}
        </div>
      </footer>

      <Modals
        activeModal={activeModal}
        doc={doc}
        fonts={fonts}
        renderVersion={renderVersion}
        onClose={() => setActiveModal(null)}
        onDocUpdated={(d, m) => {
          handleDocUpdated(d, m);
          recordRecent(d);
        }}
        onPlaceSignature={(dataUrl, aspect) => {
          setPendingPlacement({ kind: 'signature', dataUrl, aspect });
        }}
      />

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
export default App;
