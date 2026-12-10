import React, { useState } from 'react';
import { Bookmark, Layers, MessageSquare, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { DocInfo, PageAnnotation } from '../types';

interface SidebarProps {
  doc: DocInfo;
  currentPage: number;
  renderVersion: number;
  annotations: PageAnnotation[];
  onSelectPage: (idx: number) => void;
  onReorderPages: (newOrder: number[]) => void;
  onDeleteAnnotation: (xref: number) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  doc,
  currentPage,
  renderVersion,
  annotations,
  onSelectPage,
  onReorderPages,
  onDeleteAnnotation,
}) => {
  const [tab, setTab] = useState<'thumbs' | 'toc' | 'annots'>('thumbs');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const handleDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const arr = Array.from({ length: doc.page_count }, (_, i) => i);
    const [moved] = arr.splice(dragIdx, 1);
    arr.splice(targetIdx, 0, moved);
    setDragIdx(null);
    onReorderPages(arr);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-tabs">
        <button className={`sidebar-tab ${tab === 'thumbs' ? 'active' : ''}`} onClick={() => setTab('thumbs')} title="Miniaturas de páginas">
          <Layers size={13} />
          <span>Páginas</span>
        </button>
        <button className={`sidebar-tab ${tab === 'toc' ? 'active' : ''}`} onClick={() => setTab('toc')} title="Marcadores del documento">
          <Bookmark size={13} />
          <span>Índice</span>
        </button>
        <button className={`sidebar-tab ${tab === 'annots' ? 'active' : ''}`} onClick={() => setTab('annots')} title="Anotaciones en la página">
          <MessageSquare size={13} />
          <span>Notas ({annotations.length})</span>
        </button>
      </div>

      <div className="sidebar-list">
        {tab === 'thumbs' &&
          doc.pages.map((p) => (
            <div
              key={p.index}
              draggable
              onDragStart={() => setDragIdx(p.index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(p.index)}
              onClick={() => onSelectPage(p.index)}
              className={`thumb-card ${currentPage === p.index ? 'active' : ''}`}
              title="Clic para ir a la página • Arrastra para reordenar"
            >
              <img
                className="thumb-img"
                src={api.renderPageUrl(doc.doc_id, p.index, 0.35, renderVersion)}
                alt={`Página ${p.index + 1}`}
                loading="lazy"
              />
              <span className="thumb-label">Página {p.index + 1}</span>
            </div>
          ))}

        {tab === 'toc' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {doc.toc.length === 0 ? (
              <p style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 20 }}>
                Este documento no contiene marcadores.
              </p>
            ) : (
              doc.toc.map((item, i) => (
                <button
                  key={i}
                  onClick={() => onSelectPage(Math.max(0, item.page - 1))}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    padding: '6px 8px',
                    paddingLeft: 8 + (item.level - 1) * 12,
                    borderRadius: 5,
                    cursor: 'pointer',
                    fontSize: 12,
                    color: '#1e293b',
                  }}
                >
                  {item.title}
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'annots' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {annotations.length === 0 ? (
              <p style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', marginTop: 20 }}>
                Sin anotaciones en la página {currentPage + 1}.
              </p>
            ) : (
              annotations.map((a) => (
                <div
                  key={a.xref}
                  style={{
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderLeft: `4px solid ${a.color}`,
                    borderRadius: 6,
                    padding: '8px 10px',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 11, textTransform: 'uppercase', color: '#475569' }}>{a.type}</strong>
                    <button
                      onClick={() => onDeleteAnnotation(a.xref)}
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#dc2626', padding: 2 }}
                      title="Eliminar anotación"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div style={{ color: '#0f172a', wordBreak: 'break-word' }}>{a.content || '(Sin comentario)'}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
