import { hasOfficialPdf } from "./documentUtils";

/** Open and download buttons of an official PDF, or the button that creates it. */
export function OfficialPdfButtons({ document, pdf, labels, plain = false }) {
  const loading = pdf.loadingId.startsWith(`${document.id}:`);
  const mainClass = plain ? "ghost-button" : "pdf-action-button pdf-action-button--primary";
  const secondClass = plain ? "ghost-button" : "pdf-action-button";
  const label = (action, text) => (pdf.loadingId === `${document.id}:${action}` ? labels.pdfLoading : text);

  if (hasOfficialPdf(document)) {
    return (
      <>
        <button className={mainClass} type="button" onClick={() => pdf.open(document)} disabled={loading}>
          {label("open", labels.openPdf)}
        </button>
        <button className={secondClass} type="button" onClick={() => pdf.download(document)} disabled={loading}>
          {label("download", labels.downloadPdf)}
        </button>
      </>
    );
  }

  return pdf.canGenerate(document) ? (
    <button className={mainClass} type="button" onClick={() => pdf.generate(document)} disabled={loading}>
      {label("generate", labels.generatePdf)}
    </button>
  ) : null;
}
