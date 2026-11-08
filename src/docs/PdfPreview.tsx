import { useEffect, useRef, useState } from 'react';

/** Rendert die ersten Seiten eines PDFs als Bilder – funktioniert in jedem Browser, auch mobil */
export default function PdfPreview({ blob, maxPages = 5 }: { blob: Blob; maxPages?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        const host = ref.current;
        if (!host || cancelled) return;
        host.innerHTML = '';
        for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({ scale: 1.6 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          if (cancelled) return;
          host.appendChild(canvas);
          await page.render({ canvas, viewport }).promise;
        }
        if (pdf.numPages > maxPages) host.insertAdjacentHTML('beforeend', `<p class="muted small">… ${pdf.numPages - maxPages} weitere Seiten im Original</p>`);
      } catch {
        setError('Vorschau nicht möglich – öffne das Original.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, maxPages]);

  return error ? <div className="empty">{error}</div> : <div className="pdf-pages" ref={ref} />;
}
