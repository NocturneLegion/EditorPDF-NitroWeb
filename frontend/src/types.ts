export interface PageMeta {
  index: number;
  width: number;
  height: number;
  rotation: number;
}

export interface TocItem {
  level: number;
  title: string;
  page: number;
}

export interface DocMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export interface DocInfo {
  doc_id: string;
  filename: string;
  page_count: number;
  pages: PageMeta[];
  metadata: DocMetadata;
  toc: TocItem[];
  file_size: number;
  dirty: boolean;
  can_undo: boolean;
  can_redo: boolean;
  undo_label: string | null;
  redo_label: string | null;
  has_password: boolean;
}

export interface TextBlock {
  id: string;
  bbox: [number, number, number, number];
  ideal_y0?: number;
  line_bboxes: [number, number, number, number][];
  text: string;
  html: string;
  font_family: string;
  font_size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  line_height: number;
}

export interface PageImage {
  id: string;
  index: number;
  xref: number;
  bbox: [number, number, number, number];
  width: number;
  height: number;
}

export interface PageAnnotation {
  xref: number;
  type: string;
  bbox: [number, number, number, number];
  content: string;
  title: string;
  color: string;
}

export interface PageElements {
  page_index: number;
  width: number;
  height: number;
  text_blocks: TextBlock[];
  annotations: PageAnnotation[];
  images: PageImage[];
  links: { bbox: number[]; uri: string; page: number | null }[];
}

export interface FontOption {
  id: string;
  name: string;
  category: string;
  styles: string[];
}

export type RibbonTab = 'archivo' | 'inicio' | 'editar' | 'insertar' | 'pagina' | 'revisar' | 'ver';

export type ActiveTool =
  | 'hand'
  | 'edit-text'
  | 'add-textbox'
  | 'shape-rect'
  | 'shape-rounded'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-arrow'
  | 'shape-highlight'
  | 'ink'
  | 'sticky-note'
  | 'stamp'
  | 'redact'
  | 'link';

export interface WordStyleState {
  fontFamily: string;
  fontSize: number;
  color: string;
  highlightColor: string;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
  align: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

export interface DrawStyleState {
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  opacity: number;
  dashed: boolean;
  stampLabel: string;
  stampColor: string;
}

export interface SearchMatch {
  page: number;
  index: number;
  bbox: [number, number, number, number];
}
