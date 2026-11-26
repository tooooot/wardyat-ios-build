import type { TextItem } from './stubImport';

/** يقرأ نص الصفحة الأولى من PDF على الجهاز (لا يُرفع الملف لأي مكان) */
export async function readPdfItems(file: File): Promise<{ items: TextItem[]; width: number }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items: TextItem[] = [];
  for (const i of tc.items) if ('str' in i) items.push({ str: i.str, x: i.transform[4], y: vp.height - i.transform[5] });
  return { items, width: vp.width };
}
