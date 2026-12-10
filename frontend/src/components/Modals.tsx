import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Eraser,
  Italic,
  List,
  ListOrdered,
  RotateCw,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { DocInfo, FontOption } from '../types';

interface ModalsProps {
  activeModal: string | null;
  doc: DocInfo | null;
  fonts: FontOption[];
  renderVersion: number;
  onClose: () => void;
  onDocUpdated: (doc: DocInfo, msg?: string) => void;
  onPlaceSignature: (dataUrl: string, aspect: number) => void;
}

export const Modals: React.FC<ModalsProps> = ({
  activeModal,
  doc,
  fonts,
  renderVersion,
  onClose,
  onDocUpdated,
  onPlaceSignature,
}) => {
  // New Blank PDF
  const [newName, setNewName] = useState('Nuevo_Documento.pdf');
  const [pageSize, setPageSize] = useState('A4');
  const [orientation, setOrientation] = useState('portrait');
  const [numPages, setNumPages] = useState(1);
  const [template, setTemplate] = useState('blank');

  // Word Composer
  const [compName, setCompName] = useState('Documento_Word.pdf');
  const [compFont, setCompFont] = useState('Calibri');
  const [compSize, setCompSize] = useState(11.5);
  const [compPageSize, setCompPageSize] = useState('A4');
  const compRef = useRef<HTMLDivElement | null>(null);

  // Signature
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [sigColor, setSigColor] = useState('#0f172a');
  const [sigText, setSigText] = useState('Nombre Apellido');
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigDrawingRef = useRef(false);

  // Watermark
  const [wmText, setWmText] = useState('CONFIDENCIAL');
  const [wmFont, setWmFont] = useState('Arial');
  const [wmSize, setWmSize] = useState(52);
  const [wmColor, setWmColor] = useState('#94a3b8');
  const [wmOpacity, setWmOpacity] = useState(0.28);
  const [wmAngle, setWmAngle] = useState(-40);

  // Header & Footer
  const [hfHL, setHfHL] = useState('');
  const [hfHC, setHfHC] = useState('');
  const [hfHR, setHfHR] = useState('');
  const [hfFL, setHfFL] = useState('');
  const [hfFC, setHfFC] = useState('Página {page} de {total}');
  const [hfFR, setHfFR] = useState('');
  const [hfFont, setHfFont] = useState('Calibri');
  const [hfColor, setHfColor] = useState('#475569');

  // Find & Replace
  const [frQuery, setFrQuery] = useState('');
  const [frReplace, setFrReplace] = useState('');
  const [frCase, setFrCase] = useState(false);

  // Split / Extract
  const [extractRange, setExtractRange] = useState('1');
  const [splitChunk, setSplitChunk] = useState(1);

  // Metadata
  const [metaTitle, setMetaTitle] = useState('');
  const [metaAuthor, setMetaAuthor] = useState('');
  const [metaSubject, setMetaSubject] = useState('');
  const [metaKeywords, setMetaKeywords] = useState('');

  // Security
  const [secUserPw, setSecUserPw] = useState('');
  const [secOwnerPw, setSecOwnerPw] = useState('');
  const [secPrint, setSecPrint] = useState(true);
  const [secCopy, setSecCopy] = useState(true);
  const [secModify, setSecModify] = useState(true);

  // Organizer drag
  const [orgDrag, setOrgDrag] = useState<number | null>(null);

  useEffect(() => {
    if (activeModal === 'metadata' && doc) {
      setMetaTitle(doc.metadata.title || '');
      setMetaAuthor(doc.metadata.author || '');
      setMetaSubject(doc.metadata.subject || '');
      setMetaKeywords(doc.metadata.keywords || '');
    }
    if (activeModal === 'signature' && sigCanvasRef.current) {
      const ctx = sigCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height);
    }
    if (activeModal === 'word-composer' && compRef.current && !compRef.current.innerHTML.trim()) {
      compRef.current.innerHTML =
        '<h2>Título del Documento</h2><p>Escribe o pega aquí tu texto con formato profesional. Puedes cambiar tipografías, tamaños, colores, alineaciones y listas tal como en Microsoft Word.</p>';
    }
  }, [activeModal, doc]);

  if (!activeModal) return null;

  const execComp = (cmd: string, val?: string) => {
    compRef.current?.focus();
    document.execCommand(cmd, false, val);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-panel ${activeModal === 'word-composer' || activeModal === 'organizer' ? 'wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* NEW BLANK PDF */}
        {activeModal === 'new-blank' && (
          <>
            <div className="modal-header">
              <span>Crear Nuevo Documento PDF</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label>Nombre del archivo</label>
                <input className="form-input" value={newName} onChange={(e) => setNewName(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-field">
                  <label>Tamaño de página</label>
                  <select className="form-select" value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="Letter">Carta / Letter (8.5 × 11 in)</option>
                    <option value="Legal">Oficio / Legal (8.5 × 14 in)</option>
                    <option value="A3">A3 (297 × 420 mm)</option>
                    <option value="A5">A5 (148 × 210 mm)</option>
                    <option value="Executive">Ejecutivo</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Orientación</label>
                  <select className="form-select" value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                    <option value="portrait">Vertical</option>
                    <option value="landscape">Horizontal</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-field">
                  <label>Número de páginas</label>
                  <input className="form-input" type="number" min={1} max={50} value={numPages} onChange={(e) => setNumPages(Number(e.target.value))} />
                </div>
                <div className="form-field">
                  <label>Plantilla</label>
                  <select className="form-select" value={template} onChange={(e) => setTemplate(e.target.value)}>
                    <option value="blank">Página en blanco</option>
                    <option value="lined">Hojas rayadas</option>
                    <option value="grid">Cuadrícula</option>
                    <option value="cornell">Notas Cornell</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const created = await api.createBlank({ filename: newName, page_size: pageSize, orientation, num_pages: numPages, template });
                  onDocUpdated(created, 'Nuevo PDF creado');
                  onClose();
                }}
              >
                Crear PDF
              </button>
            </div>
          </>
        )}

        {/* WORD COMPOSER */}
        {activeModal === 'word-composer' && (
          <>
            <div className="modal-header">
              <span>Redactor Profesional Estilo Word → PDF</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px 120px 90px', gap: 10 }}>
                <input className="form-input" value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Nombre del archivo" />
                <select className="form-select" value={compFont} onChange={(e) => setCompFont(e.target.value)}>
                  {fonts.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <select className="form-select" value={compPageSize} onChange={(e) => setCompPageSize(e.target.value)}>
                  <option value="A4">A4</option>
                  <option value="Letter">Carta</option>
                  <option value="Legal">Oficio</option>
                </select>
                <select className="form-select" value={compSize} onChange={(e) => setCompSize(Number(e.target.value))}>
                  {[10, 11, 11.5, 12, 14, 16, 18].map((s) => (
                    <option key={s} value={s}>{s} pt</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '6px 8px', background: '#f1f5f9', borderRadius: 6, border: '1px solid #cbd5e1' }}>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('formatBlock', 'h1')}>H1</button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('formatBlock', 'h2')}>H2</button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('formatBlock', 'p')}>Párrafo</button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('bold')}><Bold size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('italic')}><Italic size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('underline')}><Underline size={14} /></button>
                <input
                  type="color"
                  title="Color de texto"
                  onChange={(e) => execComp('foreColor', e.target.value)}
                  style={{ width: 28, height: 26, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('justifyLeft')}><AlignLeft size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('justifyCenter')}><AlignCenter size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('justifyRight')}><AlignRight size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('justifyFull')}><AlignJustify size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('insertUnorderedList')}><List size={14} /></button>
                <button className="r-btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => execComp('insertOrderedList')}><ListOrdered size={14} /></button>
              </div>

              <div
                ref={compRef}
                contentEditable
                suppressContentEditableWarning
                style={{
                  minHeight: 310,
                  maxHeight: 400,
                  overflowY: 'auto',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '22px 28px',
                  background: '#fff',
                  fontFamily: `"${compFont}", Arial, sans-serif`,
                  fontSize: `${compSize}pt`,
                  lineHeight: 1.45,
                  outline: 'none',
                  userSelect: 'text',
                }}
              />
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const html = compRef.current?.innerHTML || '<p></p>';
                  const created = await api.createFromHtml({
                    filename: compName,
                    html_content: html,
                    page_size: compPageSize,
                    orientation: 'portrait',
                    font_family: compFont,
                    font_size: compSize,
                  });
                  onDocUpdated(created, 'Documento Word convertido a PDF');
                  onClose();
                }}
              >
                Generar PDF
              </button>
            </div>
          </>
        )}

        {/* SIGNATURE */}
        {activeModal === 'signature' && (
          <>
            <div className="modal-header">
              <span>Crear Firma Manuscrita</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', gap: 8 }}>
                <button className={sigMode === 'draw' ? 'btn-primary' : 'btn-secondary'} onClick={() => setSigMode('draw')}>Dibujar Firma</button>
                <button className={sigMode === 'type' ? 'btn-primary' : 'btn-secondary'} onClick={() => setSigMode('type')}>Escribir Firma</button>
                <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                  Tinta:
                  <input type="color" value={sigColor} onChange={(e) => setSigColor(e.target.value)} />
                </label>
              </div>

              {sigMode === 'draw' ? (
                <div>
                  <canvas
                    ref={sigCanvasRef}
                    width={480}
                    height={170}
                    style={{ border: '1px dashed #94a3b8', borderRadius: 8, background: '#fff', width: '100%', cursor: 'crosshair' }}
                    onMouseDown={(e) => {
                      const canvas = sigCanvasRef.current!;
                      const rect = canvas.getBoundingClientRect();
                      const ctx = canvas.getContext('2d')!;
                      ctx.strokeStyle = sigColor;
                      ctx.lineWidth = 3;
                      ctx.lineCap = 'round';
                      ctx.lineJoin = 'round';
                      ctx.beginPath();
                      ctx.moveTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
                      sigDrawingRef.current = true;
                    }}
                    onMouseMove={(e) => {
                      if (!sigDrawingRef.current) return;
                      const canvas = sigCanvasRef.current!;
                      const rect = canvas.getBoundingClientRect();
                      const ctx = canvas.getContext('2d')!;
                      ctx.lineTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
                      ctx.stroke();
                    }}
                    onMouseUp={() => {
                      sigDrawingRef.current = false;
                    }}
                    onMouseLeave={() => {
                      sigDrawingRef.current = false;
                    }}
                  />
                  <button
                    className="btn-secondary"
                    style={{ marginTop: 8 }}
                    onClick={() => {
                      const c = sigCanvasRef.current!;
                      c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
                    }}
                  >
                    <Eraser size={14} /> Limpiar trazo
                  </button>
                </div>
              ) : (
                <div className="form-field">
                  <label>Texto de firma caligráfica</label>
                  <input className="form-input" value={sigText} onChange={(e) => setSigText(e.target.value)} />
                  <div
                    style={{
                      marginTop: 10,
                      padding: 20,
                      border: '1px dashed #94a3b8',
                      borderRadius: 8,
                      textAlign: 'center',
                      fontFamily: 'Georgia, "Times New Roman", serif',
                      fontStyle: 'italic',
                      fontSize: 34,
                      color: sigColor,
                    }}
                  >
                    {sigText || 'Firma'}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={() => {
                  if (sigMode === 'draw' && sigCanvasRef.current) {
                    const url = sigCanvasRef.current.toDataURL('image/png');
                    onPlaceSignature(url, 480 / 170);
                  } else {
                    const tmp = document.createElement('canvas');
                    tmp.width = 480;
                    tmp.height = 140;
                    const ctx = tmp.getContext('2d')!;
                    ctx.fillStyle = sigColor;
                    ctx.font = 'italic 48px Georgia, "Times New Roman", serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(sigText || 'Firma', 240, 70);
                    onPlaceSignature(tmp.toDataURL('image/png'), 480 / 140);
                  }
                  onClose();
                }}
              >
                Colocar en el PDF
              </button>
            </div>
          </>
        )}

        {/* WATERMARK */}
        {activeModal === 'watermark' && doc && (
          <>
            <div className="modal-header">
              <span>Agregar Marca de Agua</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label>Texto de la marca de agua</label>
                <input className="form-input" value={wmText} onChange={(e) => setWmText(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-field">
                  <label>Tipografía</label>
                  <select className="form-select" value={wmFont} onChange={(e) => setWmFont(e.target.value)}>
                    {fonts.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label>Tamaño (pt)</label>
                  <input className="form-input" type="number" value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} />
                </div>
                <div className="form-field">
                  <label>Color</label>
                  <input className="form-input" type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} style={{ height: 36 }} />
                </div>
                <div className="form-field">
                  <label>Ángulo (grados)</label>
                  <input className="form-input" type="number" value={wmAngle} onChange={(e) => setWmAngle(Number(e.target.value))} />
                </div>
              </div>
              <div className="form-field">
                <label>Opacidad: {Math.round(wmOpacity * 100)}%</label>
                <input type="range" min={0.05} max={0.9} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const updated = await api.addWatermark(doc.doc_id, {
                    text: wmText,
                    font_family: wmFont,
                    font_size: wmSize,
                    color: wmColor,
                    opacity: wmOpacity,
                    angle: wmAngle,
                  });
                  onDocUpdated(updated, 'Marca de agua aplicada');
                  onClose();
                }}
              >
                Aplicar a todas las páginas
              </button>
            </div>
          </>
        )}

        {/* HEADER / FOOTER */}
        {activeModal === 'header-footer' && doc && (
          <>
            <div className="modal-header">
              <span>Encabezado, Pie de Página y Numeración</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                Usa <code>{'{page}'}</code> para número de página y <code>{'{total}'}</code> para el total de páginas.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <input className="form-input" placeholder="Encab. Izquierda" value={hfHL} onChange={(e) => setHfHL(e.target.value)} />
                <input className="form-input" placeholder="Encab. Centro" value={hfHC} onChange={(e) => setHfHC(e.target.value)} />
                <input className="form-input" placeholder="Encab. Derecha" value={hfHR} onChange={(e) => setHfHR(e.target.value)} />
                <input className="form-input" placeholder="Pie Izquierda" value={hfFL} onChange={(e) => setHfFL(e.target.value)} />
                <input className="form-input" placeholder="Pie Centro" value={hfFC} onChange={(e) => setHfFC(e.target.value)} />
                <input className="form-input" placeholder="Pie Derecha" value={hfFR} onChange={(e) => setHfFR(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 10 }}>
                <select className="form-select" value={hfFont} onChange={(e) => setHfFont(e.target.value)}>
                  {fonts.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <input className="form-input" type="color" value={hfColor} onChange={(e) => setHfColor(e.target.value)} style={{ height: 34 }} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const updated = await api.addHeaderFooter(doc.doc_id, {
                    header_left: hfHL,
                    header_center: hfHC,
                    header_right: hfHR,
                    footer_left: hfFL,
                    footer_center: hfFC,
                    footer_right: hfFR,
                    font_family: hfFont,
                    font_size: 9.5,
                    color: hfColor,
                  });
                  onDocUpdated(updated, 'Encabezado y pie de página aplicados');
                  onClose();
                }}
              >
                Aplicar a todo el documento
              </button>
            </div>
          </>
        )}

        {/* FIND & REPLACE */}
        {activeModal === 'find-replace' && doc && (
          <>
            <div className="modal-header">
              <span>Buscar y Reemplazar en el PDF</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label>Texto a buscar</label>
                <input className="form-input" value={frQuery} onChange={(e) => setFrQuery(e.target.value)} placeholder="Ej. 2025" />
              </div>
              <div className="form-field">
                <label>Reemplazar con</label>
                <input className="form-input" value={frReplace} onChange={(e) => setFrReplace(e.target.value)} placeholder="Ej. 2026" />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={frCase} onChange={(e) => setFrCase(e.target.checked)} />
                Coincidir mayúsculas y minúsculas
              </label>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const res = await api.findAndReplace(doc.doc_id, frQuery, frReplace, frCase, null);
                  onDocUpdated(res, `Se reemplazaron ${res.replaced_count} coincidencia(s)`);
                  onClose();
                }}
              >
                Reemplazar todo
              </button>
            </div>
          </>
        )}

        {/* PAGE ORGANIZER GRID */}
        {activeModal === 'organizer' && doc && (
          <>
            <div className="modal-header">
              <span>Organizador Visual de Páginas (Arrastra para reordenar)</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 14 }}>
                {doc.pages.map((p) => (
                  <div
                    key={p.index}
                    draggable
                    onDragStart={() => setOrgDrag(p.index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async () => {
                      if (orgDrag === null || orgDrag === p.index) return;
                      const arr = Array.from({ length: doc.page_count }, (_, i) => i);
                      const [m] = arr.splice(orgDrag, 1);
                      arr.splice(p.index, 0, m);
                      setOrgDrag(null);
                      const updated = await api.reorderPages(doc.doc_id, arr);
                      onDocUpdated(updated, 'Páginas reordenadas');
                    }}
                    style={{
                      border: '1px solid #cbd5e1',
                      borderRadius: 8,
                      padding: 8,
                      background: '#f8fafc',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'grab',
                    }}
                  >
                    <img
                      src={api.renderPageUrl(doc.doc_id, p.index, 0.35, renderVersion)}
                      alt={`Pág ${p.index + 1}`}
                      style={{ maxWidth: '100%', maxHeight: 165, border: '1px solid #e2e8f0', background: '#fff' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', fontSize: 12 }}>
                      <strong>Pág. {p.index + 1}</strong>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button
                          className="r-btn-sm"
                          title="Rotar 90°"
                          onClick={async () => {
                            const updated = await api.rotatePages(doc.doc_id, [p.index], 90);
                            onDocUpdated(updated);
                          }}
                        >
                          <RotateCw size={13} />
                        </button>
                        {doc.page_count > 1 && (
                          <button
                            className="r-btn-sm"
                            title="Eliminar página"
                            onClick={async () => {
                              const updated = await api.deletePages(doc.doc_id, [p.index]);
                              onDocUpdated(updated);
                            }}
                          >
                            <Trash2 size={13} color="#dc2626" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-primary" onClick={onClose}><Check size={15} /> Listo</button>
            </div>
          </>
        )}

        {/* SPLIT / EXTRACT */}
        {activeModal === 'split-extract' && doc && (
          <>
            <div className="modal-header">
              <span>Dividir o Extraer Páginas</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 14 }}>
                <strong style={{ display: 'block', marginBottom: 6 }}>Extraer páginas a un nuevo PDF</strong>
                <div className="form-field">
                  <label>Páginas o rangos (ej. 1-3, 5) — Total: {doc.page_count}</label>
                  <input className="form-input" value={extractRange} onChange={(e) => setExtractRange(e.target.value)} />
                </div>
                <button
                  className="btn-primary"
                  style={{ marginTop: 10 }}
                  onClick={async () => {
                    const indices: number[] = [];
                    extractRange.split(',').forEach((part) => {
                      const t = part.trim();
                      if (t.includes('-')) {
                        const [a, b] = t.split('-').map((n) => parseInt(n.trim(), 10));
                        if (!isNaN(a) && !isNaN(b)) {
                          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
                            if (i >= 1 && i <= doc.page_count) indices.push(i - 1);
                          }
                        }
                      } else {
                        const n = parseInt(t, 10);
                        if (!isNaN(n) && n >= 1 && n <= doc.page_count) indices.push(n - 1);
                      }
                    });
                    if (indices.length === 0) return;
                    const blob = await api.extractPagesBlob(doc.doc_id, indices);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `extraidas_${doc.filename}`;
                    a.click();
                    URL.revokeObjectURL(url);
                    onClose();
                  }}
                >
                  Descargar Páginas Extraídas (.pdf)
                </button>
              </div>

              <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 14 }}>
                <strong style={{ display: 'block', marginBottom: 6 }}>Dividir todo el documento en lotes (ZIP)</strong>
                <div className="form-field">
                  <label>Páginas por cada archivo PDF resultante</label>
                  <input className="form-input" type="number" min={1} max={doc.page_count} value={splitChunk} onChange={(e) => setSplitChunk(Number(e.target.value))} />
                </div>
                <a
                  className="btn-secondary"
                  style={{ marginTop: 10, textDecoration: 'none' }}
                  href={`/api/docs/${doc.doc_id}/split?pages_per_chunk=${splitChunk}`}
                  download
                >
                  Descargar PDF Dividido (.zip)
                </a>
              </div>
            </div>
          </>
        )}

        {/* METADATA */}
        {activeModal === 'metadata' && doc && (
          <>
            <div className="modal-header">
              <span>Propiedades y Metadatos del PDF</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-field"><label>Título</label><input className="form-input" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} /></div>
              <div className="form-field"><label>Autor</label><input className="form-input" value={metaAuthor} onChange={(e) => setMetaAuthor(e.target.value)} /></div>
              <div className="form-field"><label>Asunto</label><input className="form-input" value={metaSubject} onChange={(e) => setMetaSubject(e.target.value)} /></div>
              <div className="form-field"><label>Palabras clave</label><input className="form-input" value={metaKeywords} onChange={(e) => setMetaKeywords(e.target.value)} /></div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const updated = await api.updateMetadata(doc.doc_id, {
                    title: metaTitle,
                    author: metaAuthor,
                    subject: metaSubject,
                    keywords: metaKeywords,
                  });
                  onDocUpdated(updated, 'Metadatos guardados');
                  onClose();
                }}
              >
                Guardar Propiedades
              </button>
            </div>
          </>
        )}

        {/* SECURITY */}
        {activeModal === 'security' && doc && (
          <>
            <div className="modal-header">
              <span>Seguridad y Cifrado AES-256</span>
              <button className="r-btn-sm" onClick={onClose}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-field">
                <label>Contraseña para abrir el documento (dejar vacío para quitar)</label>
                <input className="form-input" type="password" value={secUserPw} onChange={(e) => setSecUserPw(e.target.value)} placeholder="Opcional" />
              </div>
              <div className="form-field">
                <label>Contraseña de propietario / permisos</label>
                <input className="form-input" type="password" value={secOwnerPw} onChange={(e) => setSecOwnerPw(e.target.value)} placeholder="Opcional" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <label><input type="checkbox" checked={secPrint} onChange={(e) => setSecPrint(e.target.checked)} /> Permitir impresión</label>
                <label><input type="checkbox" checked={secCopy} onChange={(e) => setSecCopy(e.target.checked)} /> Permitir copiar texto e imágenes</label>
                <label><input type="checkbox" checked={secModify} onChange={(e) => setSecModify(e.target.checked)} /> Permitir modificaciones y anotaciones</label>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={onClose}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={async () => {
                  const updated = await api.updateSecurity(doc.doc_id, {
                    user_password: secUserPw || null,
                    owner_password: secOwnerPw || null,
                    allow_print: secPrint,
                    allow_copy: secCopy,
                    allow_modify: secModify,
                  });
                  onDocUpdated(updated, secUserPw || secOwnerPw ? 'Protección aplicada al guardar' : 'Protección removida');
                  onClose();
                }}
              >
                Aplicar Seguridad
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
