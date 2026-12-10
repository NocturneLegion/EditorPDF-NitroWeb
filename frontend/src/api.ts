import type { DocInfo, FontOption, PageElements, SearchMatch } from './types';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const body = await res.json();
      msg = body.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  async listFonts(): Promise<{ fonts: FontOption[]; page_sizes: string[] }> {
    const res = await fetch('/api/fonts');
    return handleJson(res);
  },

  async openPdf(file: File, password?: string): Promise<DocInfo> {
    const fd = new FormData();
    fd.append('file', file);
    if (password) fd.append('password', password);
    const res = await fetch('/api/docs/open', { method: 'POST', body: fd });
    return handleJson(res);
  },

  async createSample(): Promise<DocInfo> {
    const res = await fetch('/api/docs/sample', { method: 'POST' });
    return handleJson(res);
  },

  async createBlank(payload: {
    filename: string;
    page_size: string;
    orientation: string;
    num_pages: number;
    template: string;
    custom_width?: number;
    custom_height?: number;
  }): Promise<DocInfo> {
    const res = await fetch('/api/docs/create-blank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async createFromHtml(payload: {
    filename: string;
    html_content: string;
    page_size: string;
    orientation: string;
    font_family: string;
    font_size: number;
  }): Promise<DocInfo> {
    const res = await fetch('/api/docs/create-from-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async createFromImages(files: File[], filename: string): Promise<DocInfo> {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('filename', filename);
    const res = await fetch('/api/docs/create-from-images', { method: 'POST', body: fd });
    return handleJson(res);
  },

  async getDoc(docId: string): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}`);
    return handleJson(res);
  },

  async closeDoc(docId: string): Promise<void> {
    await fetch(`/api/docs/${docId}`, { method: 'DELETE' });
  },

  async renameDoc(docId: string, filename: string): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
    });
    return handleJson(res);
  },

  renderPageUrl(
    docId: string,
    pageIdx: number,
    scale: number,
    version: number,
    excludeRects?: number[][],
    excludeMode: 'text' | 'image' = 'text'
  ): string {
    let url = `/api/docs/${docId}/pages/${pageIdx}/render?scale=${scale.toFixed(3)}&v=${version}`;
    if (excludeRects && excludeRects.length > 0) {
      url += `&exclude_rects=${encodeURIComponent(JSON.stringify(excludeRects))}&exclude_mode=${excludeMode}`;
    }
    return url;
  },

  async getPageElements(docId: string, pageIdx: number): Promise<PageElements> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/elements`);
    return handleJson(res);
  },

  async editTextBlock(
    docId: string,
    pageIdx: number,
    payload: {
      original_bbox?: number[];
      line_bboxes?: number[][];
      target_bbox: number[];
      html_content: string;
      plain_text: string;
      font_family: string;
      font_size: number;
      color: string;
      align: string;
      line_height: number;
      bg_color?: string;
      border_color?: string;
      border_width?: number;
      padding?: number;
      delete_only?: boolean;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async insertTextBox(
    docId: string,
    pageIdx: number,
    payload: {
      bbox: number[];
      html_content: string;
      plain_text: string;
      font_family: string;
      font_size: number;
      color: string;
      align: string;
      line_height: number;
      bg_color?: string;
      border_color?: string;
      border_width?: number;
      opacity?: number;
      padding?: number;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/insert-textbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async insertImage(
    docId: string,
    pageIdx: number,
    payload: { bbox: number[]; image_data_url: string; opacity?: number; rotate?: number; keep_proportion?: boolean }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/insert-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async editImageObject(
    docId: string,
    pageIdx: number,
    payload: {
      action: 'transform' | 'replace' | 'delete';
      xref: number;
      original_bbox: number[];
      target_bbox?: number[];
      image_data_url?: string;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/edit-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async insertShape(
    docId: string,
    pageIdx: number,
    payload: {
      shape_type: string;
      bbox?: number[];
      points?: number[][];
      stroke_color: string;
      fill_color?: string;
      stroke_width: number;
      opacity: number;
      dashed?: boolean;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/insert-shape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async addAnnotation(
    docId: string,
    pageIdx: number,
    payload: {
      annot_type: string;
      bbox: number[];
      text?: string;
      color?: string;
      author?: string;
      stamp_label?: string;
      uri?: string;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/annotate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async deleteAnnotation(docId: string, pageIdx: number, xref: number): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/annotations/${xref}`, { method: 'DELETE' });
    return handleJson(res);
  },

  async redactArea(docId: string, pageIdx: number, bbox: number[], fillColor = '#000000'): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/redact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bbox, fill_color: fillColor }),
    });
    return handleJson(res);
  },

  async searchText(docId: string, query: string, matchCase = false): Promise<{ matches: SearchMatch[] }> {
    const res = await fetch(`/api/docs/${docId}/search?q=${encodeURIComponent(query)}&match_case=${matchCase}`);
    return handleJson(res);
  },

  async findAndReplace(
    docId: string,
    query: string,
    replacement: string,
    matchCase = false,
    pageIdx: number | null = null
  ): Promise<DocInfo & { replaced_count: number }> {
    const res = await fetch(`/api/docs/${docId}/find-replace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, replacement, match_case: matchCase, page_idx: pageIdx }),
    });
    return handleJson(res);
  },

  async rotatePages(docId: string, pageIndices: number[], angle: number): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/rotate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_indices: pageIndices, angle }),
    });
    return handleJson(res);
  },

  async insertBlankPage(
    docId: string,
    atIndex: number,
    pageSize = 'Match',
    orientation = 'portrait',
    template = 'blank'
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/insert-blank`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ at_index: atIndex, page_size: pageSize, orientation, template }),
    });
    return handleJson(res);
  },

  async duplicatePage(docId: string, pageIdx: number): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/${pageIdx}/duplicate`, { method: 'POST' });
    return handleJson(res);
  },

  async deletePages(docId: string, pageIndices: number[]): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_indices: pageIndices }),
    });
    return handleJson(res);
  },

  async reorderPages(docId: string, newOrder: number[]): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/pages/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_order: newOrder }),
    });
    return handleJson(res);
  },

  async mergePdf(docId: string, file: File, insertAt?: number): Promise<DocInfo> {
    const fd = new FormData();
    fd.append('file', file);
    if (insertAt !== undefined) fd.append('insert_at', String(insertAt));
    const res = await fetch(`/api/docs/${docId}/merge`, { method: 'POST', body: fd });
    return handleJson(res);
  },

  async addWatermark(
    docId: string,
    payload: { text: string; font_family: string; font_size: number; color: string; opacity: number; angle: number }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/watermark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async addHeaderFooter(
    docId: string,
    payload: {
      header_left: string;
      header_center: string;
      header_right: string;
      footer_left: string;
      footer_center: string;
      footer_right: string;
      font_family: string;
      font_size: number;
      color: string;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/header-footer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async updateMetadata(
    docId: string,
    payload: { title: string; author: string; subject: string; keywords: string }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async updateSecurity(
    docId: string,
    payload: {
      user_password: string | null;
      owner_password: string | null;
      allow_print: boolean;
      allow_copy: boolean;
      allow_modify: boolean;
    }
  ): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/security`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return handleJson(res);
  },

  async undo(docId: string): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/undo`, { method: 'POST' });
    return handleJson(res);
  },

  async redo(docId: string): Promise<DocInfo> {
    const res = await fetch(`/api/docs/${docId}/redo`, { method: 'POST' });
    return handleJson(res);
  },

  async fetchPdfBlob(docId: string, optimize = false): Promise<Blob> {
    const res = await fetch(`/api/docs/${docId}/download?optimize=${optimize}`);
    if (!res.ok) throw new Error('Error al exportar el PDF');
    return res.blob();
  },

  async extractPagesBlob(docId: string, pageIndices: number[]): Promise<Blob> {
    const res = await fetch(`/api/docs/${docId}/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_indices: pageIndices }),
    });
    if (!res.ok) throw new Error('Error al extraer páginas');
    return res.blob();
  },
};
