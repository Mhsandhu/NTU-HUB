import { getPageLines } from "@/lib/pdf-table-layout";
import { parseStudyPlanPdfText } from "@/lib/study-plan-pdf-parser";

const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 100;

export async function extractStudyPlanPdf(file: File) {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a PDF file.");
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error("The PDF must be smaller than 20 MB.");
  }

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });

  try {
    const document = await loadingTask.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error(`The PDF must have ${MAX_PDF_PAGES} pages or fewer.`);
    }

    const pageLines: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pageLines.push(...getPageLines(content.items));
    }

    return parseStudyPlanPdfText(pageLines.join("\n"));
  } finally {
    await loadingTask.destroy();
  }
}
