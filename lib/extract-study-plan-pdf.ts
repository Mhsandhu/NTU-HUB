import { getPageLines } from "@/lib/pdf-table-layout";
import { parseStudyPlanPdfText } from "@/lib/study-plan-pdf-parser";
import { openLocalPdf } from "@/lib/open-local-pdf";

const MAX_PDF_PAGES = 100;

export async function extractStudyPlanPdf(file: File) {
  const loadingTask = await openLocalPdf(file);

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
