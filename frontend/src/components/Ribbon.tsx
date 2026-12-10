import React from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowRight,
  Bold,
  BookOpen,
  CheckSquare,
  Circle,
  CopyPlus,
  Droplets,
  Eraser,
  Eye,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Hand,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Lock,
  Maximize2,
  Merge,
  Minus,
  MousePointerClick,
  PenTool,
  Printer,
  Replace,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Search,
  ShieldAlert,
  Square,
  Stamp,
  StickyNote,
  Strikethrough,
  Subscript,
  Superscript,
  Trash2,
  Type,
  Underline,
  ZoomIn,
  ZoomOut,
  FileStack,
  PanelLeft,
  LayoutGrid,
} from 'lucide-react';
import type { ActiveTool, DocInfo, DrawStyleState, FontOption, RibbonTab, WordStyleState } from '../types';

interface RibbonProps {
  activeTab: RibbonTab;
  setActiveTab: (tab: RibbonTab) => void;
  activeTool: ActiveTool;
  setActiveTool: (t: ActiveTool) => void;
  doc: DocInfo | null;
  fonts: FontOption[];
  wordStyle: WordStyleState;
  onWordCommand: (cmd: string, value?: string) => void;
  onWordStylePatch: (patch: Partial<WordStyleState>) => void;
  drawStyle: DrawStyleState;
  onDrawStylePatch: (patch: Partial<DrawStyleState>) => void;
  zoom: number;
  setZoom: (z: number) => void;
  showTextGuides: boolean;
  setShowTextGuides: (v: boolean) => void;
  showSidebar: boolean;
  setShowSidebar: (v: boolean) => void;
  isEditingText: boolean;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onOpenModal: (modal: string) => void;
  onRotateCurrent: (angle: number) => void;
  onInsertBlankPage: () => void;
  onDuplicatePage: () => void;
  onDeleteCurrentPage: () => void;
  onInsertImagePrompt: () => void;
  onMergePdfPrompt: () => void;
  onToggleFind: () => void;
  onPrint: () => void;
}

const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72];
const STAMPS = [
  { label: 'APROBADO', color: '#16a34a' },
  { label: 'CONFIDENCIAL', color: '#dc2626' },
  { label: 'BORRADOR', color: '#64748b' },
  { label: 'REVISADO', color: '#2563eb' },
  { label: 'URGENTE', color: '#ea580c' },
  { label: 'PAGADO', color: '#0d9488' },
];

export const Ribbon: React.FC<RibbonProps> = ({
  activeTab,
  setActiveTab,
  activeTool,
  setActiveTool,
  doc,
  fonts,
  wordStyle,
  onWordCommand,
  onWordStylePatch,
  drawStyle,
  onDrawStylePatch,
  zoom,
  setZoom,
  showTextGuides,
  setShowTextGuides,
  showSidebar,
  setShowSidebar,
  onOpenFile,
  onSaveFile,
  onOpenModal,
  onRotateCurrent,
  onInsertBlankPage,
  onDuplicatePage,
  onDeleteCurrentPage,
  onInsertImagePrompt,
  onMergePdfPrompt,
  onToggleFind,
  onPrint,
}) => {
  const preventFocusLoss = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const disabled = !doc;

  return (
    <div className="ribbon-wrapper">
      <div className="ribbon-tabs">
        <button
          className={`ribbon-tab file-tab ${activeTab === 'archivo' ? 'active' : ''}`}
          onClick={() => setActiveTab('archivo')}
        >
          Archivo
        </button>
        <button className={`ribbon-tab ${activeTab === 'inicio' ? 'active' : ''}`} onClick={() => setActiveTab('inicio')}>
          Inicio
        </button>
        <button className={`ribbon-tab ${activeTab === 'editar' ? 'active' : ''}`} onClick={() => setActiveTab('editar')}>
          Editar (Estilo Word)
        </button>
        <button className={`ribbon-tab ${activeTab === 'insertar' ? 'active' : ''}`} onClick={() => setActiveTab('insertar')}>
          Insertar y Dibujar
        </button>
        <button className={`ribbon-tab ${activeTab === 'pagina' ? 'active' : ''}`} onClick={() => setActiveTab('pagina')}>
          Diseño de Página
        </button>
        <button className={`ribbon-tab ${activeTab === 'revisar' ? 'active' : ''}`} onClick={() => setActiveTab('revisar')}>
          Revisar y Proteger
        </button>
        <button className={`ribbon-tab ${activeTab === 'ver' ? 'active' : ''}`} onClick={() => setActiveTab('ver')}>
          Ver
        </button>
      </div>

      {activeTab !== 'archivo' && (
        <div className="ribbon-body">
          {/* INICIO TAB */}
          {activeTab === 'inicio' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" onClick={onOpenFile} title="Abrir archivo PDF (Ctrl+O)">
                    <FolderOpen size={20} color="#e35205" />
                    <span>Abrir</span>
                  </button>
                  <button className="r-btn-lg" onClick={() => onOpenModal('new-blank')} title="Crear nuevo PDF en blanco">
                    <FilePlus size={20} color="#2563eb" />
                    <span>Nuevo PDF</span>
                  </button>
                  <button className="r-btn-lg" onClick={() => onOpenModal('word-composer')} title="Redactar documento completo estilo Word">
                    <FileText size={20} color="#1d4ed8" />
                    <span>Redactor Word</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onSaveFile} title="Guardar PDF (Ctrl+S)">
                    <Save size={20} color="#0f766e" />
                    <span>Guardar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onPrint} title="Imprimir PDF (Ctrl+P)">
                    <Printer size={20} color="#475569" />
                    <span>Imprimir</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Archivo</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button
                    className={`r-btn-lg ${activeTool === 'hand' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('hand')}
                    title="Herramienta Mano (Desplazar documento)"
                  >
                    <Hand size={20} />
                    <span>Mano</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'edit-text' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('edit-text')}
                    title="Editar texto existente e imágenes del PDF (clic en cualquier cuadro)"
                  >
                    <MousePointerClick size={20} />
                    <span>Editar Objetos</span>
                  </button>
                  <button
                    className={`r-btn-lg ${showTextGuides ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setShowTextGuides(!showTextGuides)}
                    title="Mostrar siempre los cuadros de selección de textos e imágenes"
                  >
                    <Eye size={20} />
                    <span>Cuadros</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'add-textbox' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => {
                      setActiveTool('add-textbox');
                      setActiveTab('editar');
                    }}
                    title="Agregar nuevo cuadro de texto"
                  >
                    <Type size={20} />
                    <span>Añadir Texto</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Herramientas</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={onInsertImagePrompt} title="Insertar imagen en la página">
                    <ImagePlus size={20} color="#0284c7" />
                    <span>Imagen</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('signature')} title="Crear e insertar firma">
                    <PenTool size={20} color="#7c3aed" />
                    <span>Firmar</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'shape-highlight' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('shape-highlight')}
                    title="Resaltar área en amarillo"
                  >
                    <Highlighter size={20} color="#ca8a04" />
                    <span>Resaltar</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'stamp' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('stamp')}
                    title="Insertar sello en el PDF"
                  >
                    <Stamp size={20} color="#16a34a" />
                    <span>Sello</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Edición Rápida</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onRotateCurrent(-90)} title="Rotar página actual 90° izquierda">
                    <RotateCcw size={20} />
                    <span>Rotar Izq.</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onRotateCurrent(90)} title="Rotar página actual 90° derecha">
                    <RotateCw size={20} />
                    <span>Rotar Der.</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onInsertBlankPage} title="Insertar página en blanco después de la actual">
                    <CopyPlus size={20} />
                    <span>Insertar Pág.</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onMergePdfPrompt} title="Combinar otro archivo PDF">
                    <Merge size={20} color="#e35205" />
                    <span>Combinar</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Páginas</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={onToggleFind} title="Buscar texto en el PDF (Ctrl+F)">
                    <Search size={20} />
                    <span>Buscar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('find-replace')} title="Buscar y reemplazar texto (Ctrl+H)">
                    <Replace size={20} />
                    <span>Reemplazar</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Búsqueda</div>
              </div>
            </>
          )}

          {/* EDITAR (MICROSOFT WORD STYLE) */}
          {activeTab === 'editar' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button
                    className={`r-btn-lg ${activeTool === 'edit-text' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('edit-text')}
                    title="Modo Editar Texto: haz clic sobre cualquier texto existente del PDF para editarlo"
                  >
                    <MousePointerClick size={20} />
                    <span>Editar Texto</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'add-textbox' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('add-textbox')}
                    title="Arrastra en la página para crear un nuevo cuadro de texto"
                  >
                    <Type size={20} />
                    <span>Nuevo Cuadro</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Modo</div>
              </div>

              {/* WORD FONT GROUP */}
              <div className="ribbon-group">
                <div className="ribbon-group-stack">
                  <div className="ribbon-row">
                    <select
                      className="r-select"
                      style={{ width: 155, fontFamily: wordStyle.fontFamily }}
                      value={wordStyle.fontFamily}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const fam = e.target.value;
                        onWordStylePatch({ fontFamily: fam });
                        onWordCommand('fontName', fam);
                      }}
                      title="Tipografía"
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.id} style={{ fontFamily: f.id }}>
                          {f.name}
                        </option>
                      ))}
                    </select>

                    <select
                      className="r-select"
                      style={{ width: 62 }}
                      value={wordStyle.fontSize}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const sz = Number(e.target.value);
                        onWordStylePatch({ fontSize: sz });
                        onWordCommand('fontSizePt', String(sz));
                      }}
                      title="Tamaño de fuente (pt)"
                    >
                      {!FONT_SIZES.includes(wordStyle.fontSize) && (
                        <option value={wordStyle.fontSize}>{wordStyle.fontSize}</option>
                      )}
                      {FONT_SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        const next = Math.min(96, +(wordStyle.fontSize + 1).toFixed(1));
                        onWordStylePatch({ fontSize: next });
                        onWordCommand('fontSizePt', String(next));
                      }}
                      title="Aumentar tamaño de fuente"
                    >
                      <span style={{ fontWeight: 700, fontSize: 13 }}>A▲</span>
                    </button>
                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        const next = Math.max(6, +(wordStyle.fontSize - 1).toFixed(1));
                        onWordStylePatch({ fontSize: next });
                        onWordCommand('fontSizePt', String(next));
                      }}
                      title="Disminuir tamaño de fuente"
                    >
                      <span style={{ fontWeight: 700, fontSize: 11 }}>A▼</span>
                    </button>
                  </div>

                  <div className="ribbon-row">
                    <button
                      className={`r-btn-sm ${wordStyle.bold ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ bold: !wordStyle.bold });
                        onWordCommand('bold');
                      }}
                      title="Negrita (Ctrl+B)"
                    >
                      <Bold size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.italic ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ italic: !wordStyle.italic });
                        onWordCommand('italic');
                      }}
                      title="Cursiva (Ctrl+I)"
                    >
                      <Italic size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.underline ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ underline: !wordStyle.underline });
                        onWordCommand('underline');
                      }}
                      title="Subrayado (Ctrl+U)"
                    >
                      <Underline size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.strike ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ strike: !wordStyle.strike });
                        onWordCommand('strikeThrough');
                      }}
                      title="Tachado"
                    >
                      <Strikethrough size={15} />
                    </button>
                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => onWordCommand('subscript')}
                      title="Subíndice"
                    >
                      <Subscript size={14} />
                    </button>
                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => onWordCommand('superscript')}
                      title="Superíndice"
                    >
                      <Superscript size={14} />
                    </button>

                    <label className="color-pill-btn" title="Color de texto">
                      <span style={{ fontWeight: 800, fontSize: 12 }}>A</span>
                      <span className="color-swatch-bar" style={{ background: wordStyle.color }} />
                      <input
                        type="color"
                        value={wordStyle.color}
                        onChange={(e) => {
                          onWordStylePatch({ color: e.target.value });
                          onWordCommand('foreColor', e.target.value);
                        }}
                        style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer', left: 0 }}
                      />
                    </label>

                    <label className="color-pill-btn" title="Color de resaltado del texto">
                      <Highlighter size={13} />
                      <span className="color-swatch-bar" style={{ background: wordStyle.highlightColor === 'transparent' ? '#fef08a' : wordStyle.highlightColor }} />
                      <input
                        type="color"
                        value={wordStyle.highlightColor === 'transparent' ? '#fef08a' : wordStyle.highlightColor}
                        onChange={(e) => {
                          onWordStylePatch({ highlightColor: e.target.value });
                          onWordCommand('hiliteColor', e.target.value);
                        }}
                        style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer', left: 0 }}
                      />
                    </label>

                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => onWordCommand('removeFormat')}
                      title="Borrar formato de la selección"
                    >
                      <Eraser size={14} />
                    </button>
                  </div>
                </div>
                <div className="ribbon-group-label">Fuente (Estilo Word)</div>
              </div>

              {/* WORD PARAGRAPH GROUP */}
              <div className="ribbon-group">
                <div className="ribbon-group-stack">
                  <div className="ribbon-row">
                    <button
                      className={`r-btn-sm ${wordStyle.align === 'left' ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ align: 'left' });
                        onWordCommand('justifyLeft');
                      }}
                      title="Alinear a la izquierda"
                    >
                      <AlignLeft size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.align === 'center' ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ align: 'center' });
                        onWordCommand('justifyCenter');
                      }}
                      title="Centrar"
                    >
                      <AlignCenter size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.align === 'right' ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ align: 'right' });
                        onWordCommand('justifyRight');
                      }}
                      title="Alinear a la derecha"
                    >
                      <AlignRight size={15} />
                    </button>
                    <button
                      className={`r-btn-sm ${wordStyle.align === 'justify' ? 'active' : ''}`}
                      onMouseDown={preventFocusLoss}
                      onClick={() => {
                        onWordStylePatch({ align: 'justify' });
                        onWordCommand('justifyFull');
                      }}
                      title="Justificar"
                    >
                      <AlignJustify size={15} />
                    </button>

                    <div style={{ width: 1, height: 18, background: '#cbd5e1', margin: '0 2px' }} />

                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => onWordCommand('insertUnorderedList')}
                      title="Lista con viñetas"
                    >
                      <List size={15} />
                    </button>
                    <button
                      className="r-btn-sm"
                      onMouseDown={preventFocusLoss}
                      onClick={() => onWordCommand('insertOrderedList')}
                      title="Lista numerada"
                    >
                      <ListOrdered size={15} />
                    </button>
                  </div>

                  <div className="ribbon-row">
                    <span style={{ fontSize: 11, color: '#64748b' }}>Interlineado:</span>
                    <select
                      className="r-select"
                      style={{ width: 62 }}
                      value={wordStyle.lineHeight}
                      onChange={(e) => onWordStylePatch({ lineHeight: Number(e.target.value) })}
                      title="Espaciado entre líneas"
                    >
                      {[1.0, 1.15, 1.25, 1.4, 1.5, 1.75, 2.0].map((lh) => (
                        <option key={lh} value={lh}>
                          {lh}
                        </option>
                      ))}
                    </select>

                    <span style={{ fontSize: 11, color: '#64748b', marginLeft: 4 }}>Fondo caja:</span>
                    <select
                      className="r-select"
                      style={{ width: 96 }}
                      value={wordStyle.bgColor}
                      onChange={(e) => onWordStylePatch({ bgColor: e.target.value })}
                    >
                      <option value="transparent">Transparente</option>
                      <option value="#ffffff">Blanco</option>
                      <option value="#fef9c3">Amarillo suave</option>
                      <option value="#eff6ff">Azul suave</option>
                      <option value="#f1f5f9">Gris claro</option>
                    </select>
                  </div>
                </div>
                <div className="ribbon-group-label">Párrafo y Caja</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button
                    className={`r-btn-lg ${showTextGuides ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setShowTextGuides(!showTextGuides)}
                    title="Mostrar guías alrededor de todos los bloques de texto detectados"
                  >
                    <Eye size={19} />
                    <span>Ver Bloques</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('find-replace')} title="Buscar y reemplazar texto">
                    <Replace size={19} />
                    <span>Reemplazar</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Asistente</div>
              </div>
            </>
          )}

          {/* INSERTAR Y DIBUJAR */}
          {activeTab === 'insertar' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button
                    className={`r-btn-lg ${activeTool === 'add-textbox' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('add-textbox')}
                  >
                    <Type size={20} />
                    <span>Cuadro Texto</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onInsertImagePrompt}>
                    <ImagePlus size={20} color="#0284c7" />
                    <span>Imagen</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('signature')}>
                    <PenTool size={20} color="#7c3aed" />
                    <span>Firma</span>
                  </button>
                  <button
                    className={`r-btn-lg ${activeTool === 'link' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('link')}
                  >
                    <Link2 size={20} color="#2563eb" />
                    <span>Vínculo</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Contenido</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className={`r-btn-lg ${activeTool === 'shape-rect' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('shape-rect')}>
                    <Square size={19} />
                    <span>Rectángulo</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'shape-ellipse' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('shape-ellipse')}>
                    <Circle size={19} />
                    <span>Elipse</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'shape-line' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('shape-line')}>
                    <Minus size={19} />
                    <span>Línea</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'shape-arrow' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('shape-arrow')}>
                    <ArrowRight size={19} />
                    <span>Flecha</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'ink' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('ink')}>
                    <PenTool size={19} color="#e35205" />
                    <span>Pluma Libre</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Formas y Dibujo</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-stack">
                  <div className="ribbon-row">
                    <label className="color-pill-btn" title="Color de trazo">
                      <span>Trazo</span>
                      <span className="color-swatch-bar" style={{ background: drawStyle.strokeColor }} />
                      <input
                        type="color"
                        value={drawStyle.strokeColor}
                        onChange={(e) => onDrawStylePatch({ strokeColor: e.target.value })}
                        style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer', left: 0 }}
                      />
                    </label>
                    <label className="color-pill-btn" title="Color de relleno">
                      <span>Relleno</span>
                      <span className="color-swatch-bar" style={{ background: drawStyle.fillColor === 'transparent' ? '#ffffff' : drawStyle.fillColor }} />
                      <input
                        type="color"
                        value={drawStyle.fillColor === 'transparent' ? '#ffffff' : drawStyle.fillColor}
                        onChange={(e) => onDrawStylePatch({ fillColor: e.target.value })}
                        style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer', left: 0 }}
                      />
                    </label>
                    <button
                      className={`r-btn-sm ${drawStyle.fillColor === 'transparent' ? 'active' : ''}`}
                      onClick={() => onDrawStylePatch({ fillColor: drawStyle.fillColor === 'transparent' ? '#fef08a' : 'transparent' })}
                    >
                      Sin relleno
                    </button>
                  </div>
                  <div className="ribbon-row">
                    <span style={{ fontSize: 11, color: '#64748b' }}>Grosor:</span>
                    <select
                      className="r-select"
                      value={drawStyle.strokeWidth}
                      onChange={(e) => onDrawStylePatch({ strokeWidth: Number(e.target.value) })}
                    >
                      {[1, 1.5, 2, 3, 4, 6, 8].map((w) => (
                        <option key={w} value={w}>{w} pt</option>
                      ))}
                    </select>
                    <span style={{ fontSize: 11, color: '#64748b', marginLeft: 4 }}>Opacidad:</span>
                    <select
                      className="r-select"
                      value={drawStyle.opacity}
                      onChange={(e) => onDrawStylePatch({ opacity: Number(e.target.value) })}
                    >
                      {[1, 0.8, 0.6, 0.4, 0.25].map((o) => (
                        <option key={o} value={o}>{Math.round(o * 100)}%</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="ribbon-group-label">Estilo de Forma</div>
              </div>
            </>
          )}

          {/* DISEÑO DE PÁGINA */}
          {activeTab === 'pagina' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('organizer')}>
                    <LayoutGrid size={20} color="#e35205" />
                    <span>Organizar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onInsertBlankPage}>
                    <FilePlus size={20} color="#2563eb" />
                    <span>Insertar Pág.</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onDuplicatePage}>
                    <CopyPlus size={20} />
                    <span>Duplicar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={onDeleteCurrentPage}>
                    <Trash2 size={20} color="#dc2626" />
                    <span>Eliminar Pág.</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Páginas</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onRotateCurrent(-90)}>
                    <RotateCcw size={20} />
                    <span>Rotar 90° Izq</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onRotateCurrent(90)}>
                    <RotateCw size={20} />
                    <span>Rotar 90° Der</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onRotateCurrent(180)}>
                    <RotateCw size={20} />
                    <span>Rotar 180°</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Orientación</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={onMergePdfPrompt}>
                    <Merge size={20} color="#e35205" />
                    <span>Combinar PDF</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('split-extract')}>
                    <Scissors size={20} />
                    <span>Dividir / Extraer</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Ensamblaje</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('watermark')}>
                    <Droplets size={20} color="#0284c7" />
                    <span>Marca de Agua</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('header-footer')}>
                    <FileSpreadsheet size={20} color="#475569" />
                    <span>Encabezado / Pie</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Diseño Profesional</div>
              </div>
            </>
          )}

          {/* REVISAR Y PROTEGER */}
          {activeTab === 'revisar' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className={`r-btn-lg ${activeTool === 'shape-highlight' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('shape-highlight')}>
                    <Highlighter size={20} color="#ca8a04" />
                    <span>Resaltar</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'sticky-note' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('sticky-note')}>
                    <StickyNote size={20} color="#eab308" />
                    <span>Nota Adhesiva</span>
                  </button>
                  <button className={`r-btn-lg ${activeTool === 'stamp' ? 'active' : ''}`} disabled={disabled} onClick={() => setActiveTool('stamp')}>
                    <Stamp size={20} color="#16a34a" />
                    <span>Sello</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Comentarios</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-stack">
                  <div className="ribbon-row">
                    <span style={{ fontSize: 11, color: '#64748b' }}>Sello activo:</span>
                    <select
                      className="r-select"
                      value={drawStyle.stampLabel}
                      onChange={(e) => {
                        const found = STAMPS.find((s) => s.label === e.target.value);
                        onDrawStylePatch({
                          stampLabel: e.target.value,
                          stampColor: found?.color || '#16a34a',
                        });
                        setActiveTool('stamp');
                      }}
                    >
                      {STAMPS.map((s) => (
                        <option key={s.label} value={s.label}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="ribbon-row">
                    <span style={{ fontSize: 11, color: '#64748b' }}>Color sello:</span>
                    <input
                      type="color"
                      value={drawStyle.stampColor}
                      onChange={(e) => onDrawStylePatch({ stampColor: e.target.value })}
                      style={{ height: 22, width: 34, border: 'none', background: 'transparent', cursor: 'pointer' }}
                    />
                  </div>
                </div>
                <div className="ribbon-group-label">Personalizar Sello</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button
                    className={`r-btn-lg ${activeTool === 'redact' ? 'active' : ''}`}
                    disabled={disabled}
                    onClick={() => setActiveTool('redact')}
                    title="Censura permanente: borra irreversiblemente el texto o área seleccionada"
                  >
                    <ShieldAlert size={20} color="#dc2626" />
                    <span>Censurar Área</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('security')}>
                    <Lock size={20} color="#0f766e" />
                    <span>Contraseña PDF</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => onOpenModal('metadata')}>
                    <BookOpen size={20} color="#475569" />
                    <span>Propiedades</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Seguridad</div>
              </div>
            </>
          )}

          {/* VER */}
          {activeTab === 'ver' && (
            <>
              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className="r-btn-lg" disabled={disabled} onClick={() => setZoom(Math.max(0.4, +(zoom - 0.15).toFixed(2)))}>
                    <ZoomOut size={20} />
                    <span>Alejar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => setZoom(1.0)}>
                    <Maximize2 size={20} />
                    <span>100%</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => setZoom(Math.min(2.5, +(zoom + 0.15).toFixed(2)))}>
                    <ZoomIn size={20} />
                    <span>Acercar</span>
                  </button>
                  <button className="r-btn-lg" disabled={disabled} onClick={() => setZoom(1.25)}>
                    <FileStack size={20} />
                    <span>Ancho Cómodo</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Zoom ({Math.round(zoom * 100)}%)</div>
              </div>

              <div className="ribbon-group">
                <div className="ribbon-group-controls">
                  <button className={`r-btn-lg ${showSidebar ? 'active' : ''}`} onClick={() => setShowSidebar(!showSidebar)}>
                    <PanelLeft size={20} />
                    <span>Panel Lateral</span>
                  </button>
                  <button className={`r-btn-lg ${showTextGuides ? 'active' : ''}`} disabled={disabled} onClick={() => setShowTextGuides(!showTextGuides)}>
                    <CheckSquare size={20} />
                    <span>Guías de Texto</span>
                  </button>
                </div>
                <div className="ribbon-group-label">Interfaz</div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
