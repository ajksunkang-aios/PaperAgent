"use client";

import { useEffect, useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { useLocale } from "@/lib/i18n/LocaleProvider";
import { pdfUrl } from "@/lib/api";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const PDF_DOCUMENT_OPTIONS = { withCredentials: true } as const;

interface PdfViewerProps {
  ready: boolean;
  pageCount: number;
  syncPage: number;
  onPageChange: (page: number) => void;
}

export function PdfViewer({ ready, pageCount, syncPage, onPageChange }: PdfViewerProps) {
  const { t } = useLocale();
  const [numPages, setNumPages] = useState<number>(pageCount || 0);
  const file = useMemo(() => (ready ? pdfUrl() : null), [ready]);
  const documentOptions = useMemo(() => PDF_DOCUMENT_OPTIONS, []);

  useEffect(() => {
    setNumPages(pageCount || 0);
  }, [pageCount]);

  if (!ready || !file) {
    return (
      <div className="flex h-full min-h-[480px] items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] text-[var(--muted)]">
        {t.pdf.empty}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="text-sm text-[var(--muted)]">{t.pdf.title}</div>
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            className="rounded-md border border-[var(--border)] px-2 py-1 hover:bg-[#222733]"
            onClick={() => onPageChange(Math.max(1, syncPage - 1))}
          >
            {t.pdf.prev}
          </button>
          <span>
            {syncPage} / {numPages || "?"}
          </span>
          <button
            type="button"
            className="rounded-md border border-[var(--border)] px-2 py-1 hover:bg-[#222733]"
            onClick={() => onPageChange(Math.min(numPages || syncPage, syncPage + 1))}
          >
            {t.pdf.next}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        <Document
          file={file}
          onLoadSuccess={({ numPages: loaded }) => setNumPages(loaded)}
          loading={<div className="text-[var(--muted)]">{t.pdf.loading}</div>}
          error={<div className="text-red-300">{t.pdf.error}</div>}
          options={documentOptions}
        >
          <Page pageNumber={syncPage} width={720} renderTextLayer renderAnnotationLayer />
        </Document>
      </div>
    </div>
  );
}
