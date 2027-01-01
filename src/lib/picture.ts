import { loadPdf } from "@/lib/browser-libs";

/** Pages of a paper sent to be read. */
export const MAX_PAGES = 3;
/** Longest side of a page: small print stays readable, and a phone sends it quickly. */
const LONGEST = 1600;
const QUALITY = 0.82;

function toJpeg(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void | Promise<void>,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("لم نستطع فتح هذا الملف. جرّب صورة JPG أو PNG أو ملف PDF.");
  // A transparent picture would turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return Promise.resolve(draw(ctx)).then(() => canvas.toDataURL("image/jpeg", QUALITY));
}

async function photo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    // An <img> turns the photo the way the phone was held.
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight));
    const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
    return await toJpeg(w, h, (ctx) => ctx.drawImage(img, 0, 0, w, h));
  } catch {
    throw new Error("لم نستطع فتح هذا الملف. جرّب صورة JPG أو PNG أو ملف PDF.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdfPages(file: File): Promise<{ pages: string[]; total: number }> {
  const [pdfjs, data] = await Promise.all([loadPdf(), file.arrayBuffer()]);
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  try {
    const doc = await task.promise;
    // The first pages and the last one: that is where the totals are.
    const wanted = Array.from({ length: Math.min(doc.numPages, MAX_PAGES) }, (_, i) => i + 1);
    if (doc.numPages > MAX_PAGES) wanted[MAX_PAGES - 1] = doc.numPages;
    const pages: string[] = [];
    for (const n of wanted) {
      const page = await doc.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: LONGEST / Math.max(size.width, size.height) });
      pages.push(
        await toJpeg(viewport.width, viewport.height, async (canvasContext) => {
          await page.render({ canvasContext, viewport }).promise;
        }),
      );
    }
    return { pages, total: doc.numPages };
  } catch (e) {
    if ((e as { name?: string }).name === "PasswordException") {
      throw new Error("الملف محمي بكلمة سر. احفظ منه نسخة بلا كلمة سر ثم اخترها.");
    }
    throw new Error("لم نستطع فتح هذا الملف. جرّب صورة JPG أو PNG أو ملف PDF.");
  } finally {
    void task.destroy();
  }
}

export const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** A photo or a PDF as light JPEG pages, made in the browser. */
export async function pagesOf(file: File): Promise<{ pages: string[]; total: number }> {
  return isPdf(file) ? pdfPages(file) : { pages: [await photo(file)], total: 1 };
}
