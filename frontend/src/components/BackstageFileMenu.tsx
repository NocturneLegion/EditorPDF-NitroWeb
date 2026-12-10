import React, { useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileCheck,
  FileCode,
  FileImage,
  FilePlus,
  FileText,
  FileX2,
  FolderOpen,
  Info,
  Lock,
  Printer,
  Save,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { DocInfo } from '../types';

interface BackstageProps {
  doc: DocInfo | null;
  recentFiles: { name: string; date: string; size: number }[];
  onClose: () => void;
  onOpenFile: () => void;
  onOpenSample: () => void;
  onOpenImagesToPdf: () => void;
  onOpenModal: (modal: string) => void;
  onSaveDirect: () => void;
  onSaveAs: () => void;
  onSaveOptimized: () => void;
  onPrint: () => void;
  onCloseDocument: () => void;
}

export const BackstageFileMenu: React.FC<BackstageProps> = ({
  doc,
  recentFiles,
  onClose,
  onOpenFile,
  onOpenSample,
  onOpenImagesToPdf,
  onOpenModal,
  onSaveDirect,
  onSaveAs,
  onSaveOptimized,
  onPrint,
  onCloseDocument,
}) => {
  const [section, setSection] = useState<'inicio' | 'nuevo' | 'guardar' | 'exportar' | 'info'>(
    doc ? 'inicio' : 'nuevo'
  );

  const formatBytes = (b: number) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="backstage-overlay">
      <div className="backstage-nav">
        <button className="backstage-back" onClick={onClose}>
          <ArrowLeft size={18} />
          <span>Volver al editor</span>
        </button>

        <button className={`backstage-item ${section === 'inicio' ? 'active' : ''}`} onClick={() => setSection('inicio')}>
          <FolderOpen size={17} />
          <span>Abrir y Recientes</span>
        </button>
        <button className={`backstage-item ${section === 'nuevo' ? 'active' : ''}`} onClick={() => setSection('nuevo')}>
          <FilePlus size={17} />
          <span>Crear Nuevo PDF</span>
        </button>
        <button
          className={`backstage-item ${section === 'guardar' ? 'active' : ''}`}
          onClick={() => doc && setSection('guardar')}
          style={{ opacity: doc ? 1 : 0.45 }}
        >
          <Save size={17} />
          <span>Guardar / Guardar como</span>
        </button>
        <button
          className={`backstage-item ${section === 'exportar' ? 'active' : ''}`}
          onClick={() => doc && setSection('exportar')}
          style={{ opacity: doc ? 1 : 0.45 }}
        >
          <Download size={17} />
          <span>Exportar y Convertir</span>
        </button>
        <button
          className="backstage-item"
          onClick={() => {
            if (doc) {
              onClose();
              onPrint();
            }
          }}
          style={{ opacity: doc ? 1 : 0.45 }}
        >
          <Printer size={17} />
          <span>Imprimir</span>
        </button>
        <button
          className={`backstage-item ${section === 'info' ? 'active' : ''}`}
          onClick={() => doc && setSection('info')}
          style={{ opacity: doc ? 1 : 0.45 }}
        >
          <Info size={17} />
          <span>Propiedades y Seguridad</span>
        </button>

        <div style={{ height: 1, background: 'rgba(255,255,255,0.12)', margin: '10px 18px' }} />

        <button
          className="backstage-item"
          disabled={!doc}
          onClick={() => {
            if (doc) onCloseDocument();
          }}
          style={{ opacity: doc ? 1 : 0.35, color: doc ? '#fca5a5' : '#94a3b8' }}
          title="Cerrar el documento actual y volver a la pantalla de inicio"
        >
          <FileX2 size={17} />
          <span>Cerrar documento</span>
        </button>
      </div>

      <div className="backstage-content">
        {section === 'inicio' && (
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>Abrir Documento PDF</h2>
            <p style={{ color: '#64748b', marginTop: 0 }}>
              Abre cualquier archivo PDF existente desde tu computadora para editar texto, tipografías, páginas y firmas.
            </p>
            <div className="bs-card-grid">
              <button
                className="bs-action-card"
                onClick={() => {
                  onClose();
                  onOpenFile();
                }}
              >
                <FolderOpen size={28} color="#e35205" />
                <strong>Examinar este equipo...</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Abre el diálogo nativo de Windows para elegir un PDF.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={() => {
                  onClose();
                  onOpenSample();
                }}
              >
                <Sparkles size={28} color="#2563eb" />
                <strong>Abrir PDF de Muestra Pro</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Carga un informe editable para probar las herramientas estilo Word.</span>
              </button>
            </div>

            <h3 style={{ marginTop: 28, marginBottom: 10 }}>Documentos recientes en esta sesión</h3>
            {recentFiles.length === 0 ? (
              <p style={{ color: '#94a3b8', fontSize: 13 }}>Aún no hay archivos recientes registrados.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 620 }}>
                {recentFiles.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      background: '#fff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      padding: '10px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{r.name}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.date}</div>
                    </div>
                    <span style={{ fontSize: 12, color: '#475569' }}>{formatBytes(r.size)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'nuevo' && (
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>Crear Nuevo Archivo PDF</h2>
            <p style={{ color: '#64748b', marginTop: 0 }}>
              Elige cómo deseas crear tu nuevo documento PDF profesional.
            </p>
            <div className="bs-card-grid">
              <button
                className="bs-action-card"
                onClick={() => {
                  onClose();
                  onOpenModal('new-blank');
                }}
              >
                <FilePlus size={28} color="#e35205" />
                <strong>PDF en Blanco / Plantilla</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>A4, Carta, Oficio o personalizado; en blanco, rayado, cuadrícula o Cornell.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={() => {
                  onClose();
                  onOpenModal('word-composer');
                }}
              >
                <FileText size={28} color="#2563eb" />
                <strong>Redactor Tipo Word → PDF</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Redacta párrafos con fuentes, tamaños, alineaciones y listas y genera un PDF multipágina.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={() => {
                  onClose();
                  onOpenImagesToPdf();
                }}
              >
                <FileImage size={28} color="#0284c7" />
                <strong>PDF desde Imágenes</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Combina una o varias imágenes PNG/JPG en un único PDF de alta calidad.</span>
              </button>
            </div>
          </div>
        )}

        {section === 'guardar' && doc && (
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>Guardar Documento</h2>
            <p style={{ color: '#64748b', marginTop: 0 }}>
              Archivo actual: <strong>{doc.filename}</strong> ({doc.page_count} página{doc.page_count !== 1 ? 's' : ''},{' '}
              {formatBytes(doc.file_size)})
            </p>
            <div className="bs-card-grid">
              <button
                className="bs-action-card"
                onClick={() => {
                  onSaveDirect();
                  onClose();
                }}
              >
                <Save size={28} color="#0f766e" />
                <strong>Guardar (Ctrl+S)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Guarda los cambios conservando todas las fuentes y objetos del PDF.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={() => {
                  onSaveAs();
                  onClose();
                }}
              >
                <FileCheck size={28} color="#e35205" />
                <strong>Guardar como...</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Elige carpeta y nombre de archivo en el diálogo de Windows.</span>
              </button>

              <button
                className="bs-action-card"
                onClick={() => {
                  onSaveOptimized();
                  onClose();
                }}
              >
                <Zap size={28} color="#ca8a04" />
                <strong>Guardar Optimizado (Comprimido)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Limpia objetos huérfanos y comprime flujos para reducir el peso del PDF.</span>
              </button>
            </div>
          </div>
        )}

        {section === 'exportar' && doc && (
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>Exportar y Convertir PDF</h2>
            <p style={{ color: '#64748b', marginTop: 0 }}>
              Convierte el documento actual a imágenes de alta resolución o texto estructurado.
            </p>
            <div className="bs-card-grid">
              <a className="bs-action-card" style={{ textDecoration: 'none', color: 'inherit' }} href={`/api/docs/${doc.doc_id}/export/images?fmt=png&dpi=200`} download>
                <FileImage size={28} color="#0284c7" />
                <strong>Exportar a PNG (200 DPI)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Descarga la página o un archivo ZIP con todas las páginas en PNG.</span>
              </a>

              <a className="bs-action-card" style={{ textDecoration: 'none', color: 'inherit' }} href={`/api/docs/${doc.doc_id}/export/images?fmt=jpg&dpi=200`} download>
                <FileImage size={28} color="#16a34a" />
                <strong>Exportar a JPG (200 DPI)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Ideal para compartir o insertar en presentaciones.</span>
              </a>

              <a className="bs-action-card" style={{ textDecoration: 'none', color: 'inherit' }} href={`/api/docs/${doc.doc_id}/export/text`} download>
                <FileText size={28} color="#475569" />
                <strong>Exportar Texto Plano (.txt)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Extrae todo el contenido textual por página.</span>
              </a>

              <a className="bs-action-card" style={{ textDecoration: 'none', color: 'inherit' }} href={`/api/docs/${doc.doc_id}/export/html`} download>
                <FileCode size={28} color="#7c3aed" />
                <strong>Exportar a HTML (.html)</strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>Conserva estructura básica de texto para edición web o Word.</span>
              </a>
            </div>
          </div>
        )}

        {section === 'info' && doc && (
          <div>
            <h2 style={{ margin: '0 0 10px 0' }}>Propiedades y Seguridad del Documento</h2>
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: 20, maxWidth: 580 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', rowGap: 10, fontSize: 13 }}>
                <span style={{ color: '#64748b' }}>Nombre:</span><strong>{doc.filename}</strong>
                <span style={{ color: '#64748b' }}>Páginas:</span><span>{doc.page_count}</span>
                <span style={{ color: '#64748b' }}>Tamaño en memoria:</span><span>{formatBytes(doc.file_size)}</span>
                <span style={{ color: '#64748b' }}>Título:</span><span>{doc.metadata.title || '—'}</span>
                <span style={{ color: '#64748b' }}>Autor:</span><span>{doc.metadata.author || '—'}</span>
                <span style={{ color: '#64748b' }}>Asunto:</span><span>{doc.metadata.subject || '—'}</span>
                <span style={{ color: '#64748b' }}>Cifrado:</span>
                <span>{doc.has_password ? 'Protegido con contraseña AES-256' : 'Sin contraseña'}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    onClose();
                    onOpenModal('metadata');
                  }}
                >
                  <Info size={15} /> Editar Metadatos
                </button>
                <button
                  className="btn-primary"
                  onClick={() => {
                    onClose();
                    onOpenModal('security');
                  }}
                >
                  <Lock size={15} /> Configurar Contraseña
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
