import { getPageLines } from "@/lib/pdf-table-layout";
import { openLocalPdf } from "@/lib/open-local-pdf";
import { timetableHeading } from "@/lib/timetables";

export async function readTimetablePdf(file: File) {
  const task = await openLocalPdf(file);
  try {
    const document = await task.promise;
    if (document.numPages > 100) throw new Error("Choose a PDF with 100 pages or fewer.");
    const pages = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      pages.push({ number, ...timetableHeading(getPageLines(content.items)) });
      page.cleanup();
    }

    return {
      pages,
      async render(number: number) {
        const page = await document.getPage(number);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2600 / Math.max(base.width, base.height) });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvas, viewport, background: "#fff" }).promise;
          return await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(blob => {
              if (blob?.type === "image/webp") resolve(blob);
              else reject(new Error("This browser could not create a timetable image. Try Chrome, Edge, or Safari."));
            }, "image/webp", 0.92);
          });
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }
      },
      close: () => task.destroy(),
    };
  } catch (error) {
    await task.destroy();
    throw error;
  }
}
