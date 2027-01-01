/**
 * Large libraries that only ever run in the browser. The server build replaces
 * `import.meta.env.SSR` with `true` and drops the import, which keeps them out of
 * the Worker: Cloudflare's free plan accepts 3 MB, compressed.
 */
const onServer = () => Promise.reject(new Error("This library runs in the browser only"));

export const loadXlsx = () => (import.meta.env.SSR ? onServer() : import("xlsx"));
export const loadPptx = () => (import.meta.env.SSR ? onServer() : import("pptxgenjs"));
export const loadMermaid = () => (import.meta.env.SSR ? onServer() : import("mermaid"));
/** The build of PDF.js for older browsers: some members still use Chrome on Windows 7. */
export const loadPdf = async () => {
  if (import.meta.env.SSR) return onServer();
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.min.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  return pdf;
};
