/**
 * Large libraries that only ever run in the browser. The server build replaces
 * `import.meta.env.SSR` with `true` and drops the import, which keeps them out of
 * the Worker: Cloudflare's free plan accepts 3 MB, compressed.
 */
const onServer = () => Promise.reject(new Error("This library runs in the browser only"));

export const loadXlsx = () => (import.meta.env.SSR ? onServer() : import("xlsx"));
export const loadPptx = () => (import.meta.env.SSR ? onServer() : import("pptxgenjs"));
export const loadMermaid = () => (import.meta.env.SSR ? onServer() : import("mermaid"));
