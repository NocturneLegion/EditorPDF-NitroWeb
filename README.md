# NitroWeb PDF Pro

Aplicación web de escritorio con interfaz estilo **Nitro Pro** y herramientas de edición tipo **Microsoft Word** para visualizar, crear, editar, organizar, firmar y proteger archivos PDF con alta precisión.

## Características principales

- **Interfaz Ribbon estilo Nitro Pro y menú Backstage (`Archivo`)**
  - Pestañas: `Archivo`, `Inicio`, `Editar (Estilo Word)`, `Insertar y Dibujar`, `Diseño de Página`, `Revisar y Proteger` y `Ver`.
  - Botón **Cerrar documento** en el menú `Archivo` y en la barra superior para volver a la pantalla de inicio y crear o abrir otro documento.
  - Soporte de diálogos nativos de Windows (`Abrir` y `Guardar como...`) mediante File System Access API en Edge/Chrome.
- **Edición directa de texto PDF (no destructiva)**
  - Edición transparente en sitio sobre coordenadas exactas calibradas a la línea base (`ideal_y0`) sin tapar fondos de color, recuadros ni gráficos vectoriales.
  - 19 tipografías TrueType reales de Windows incrustadas (`Calibri`, `Arial`, `Times New Roman`, `Segoe UI`, `Georgia`, `Cambria`, `Verdana`, `Courier New`, etc.) con optimización `subset_fonts`.
  - Controles estilo Word: fuente, tamaño en puntos, negrita, cursiva, subrayado, tachado, subíndice/superíndice, color de texto, resaltado, alineaciones, viñetas, listas numeradas e interlineado.
- **Edición de imágenes y objetos**
  - Cuadros de selección visibles para textos e imágenes incrustadas.
  - Selección, movimiento, redimensionamiento, reemplazo y eliminación de imágenes existentes dentro del PDF.
- **Creación y ensamblaje profesional**
  - Redactor completo estilo Word → PDF multipágina.
  - Creación de PDFs en blanco o con plantillas (rayada, cuadrícula, Cornell) y conversión de imágenes a PDF.
  - Organizador visual de páginas (arrastrar y soltar), rotación, duplicación, extracción, división en ZIP y combinación de PDFs.
  - Formas vectoriales, pluma libre, sellos, notas adhesivas, firma manuscrita/caligráfica, marca de agua, encabezados/pies de página (`{page}` / `{total}`), buscar/reemplazar, censura permanente y cifrado **AES-256**.
- **Ejecutable de un solo clic (`NitroWebPDF.exe`)**
  - Inicia el servidor FastAPI + PyMuPDF en segundo plano sin ventana de consola y abre la aplicación en modo ventana dedicada.

## Requisitos (para compilar desde el código fuente)

- Windows 10 / 11
- Python 3.10+
- Node.js 18+ y npm
- .NET Framework 4.x (`csc.exe`, incluido en Windows)

## Instalación desde GitHub

```bat
git clone <URL_DE_TU_REPOSITORIO>
cd EditorPDF
Instalar_y_Compilar.bat
```

Al finalizar, haz doble clic en **`NitroWebPDF.exe`** (o en **`Abrir_EditorPDF.bat`**).

## Atajos de teclado

- `Ctrl + O`: Abrir PDF
- `Ctrl + S`: Guardar cambios
- `Ctrl + P`: Imprimir
- `Ctrl + F`: Buscar texto
- `Ctrl + H`: Buscar y reemplazar
- `Ctrl + Z` / `Ctrl + Y`: Deshacer / Rehacer
- `Ctrl + Enter` (editando texto): Aplicar cambios al PDF
- `Esc` (editando texto): Cancelar edición
