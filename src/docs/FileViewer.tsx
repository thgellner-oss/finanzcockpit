import { useEffect, useState } from 'react';
import { Modal } from '../ui';
import { getFile, registerViewer } from './fileStore';
import PdfPreview from './PdfPreview';

type Open = { id: string; assetId?: string; fileName: string; mime: string };

/** Zeigt ein Originaldokument im Dialog an */
export default function FileViewerHost() {
  const [open, setOpen] = useState<Open | null>(null);
  const [blob, setBlob] = useState<Blob | null | undefined>(undefined);
  const [url, setUrl] = useState('');

  useEffect(() => {
    registerViewer((r) => setOpen(r));
    return () => {
      registerViewer(null);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    let u = '';
    setBlob(undefined);
    getFile(open).then((b) => {
      setBlob(b ?? null);
      if (b) setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [open]);

  if (!open) return null;
  return (
    <Modal title={open.fileName} onClose={() => setOpen(null)} wide>
      <div className="review-preview viewer">
        {blob === undefined ? (
          <div className="empty">Lade Dokument …</div>
        ) : blob === null ? (
          <div className="empty">Die Originaldatei ist auf diesem Gerät nicht verfügbar.</div>
        ) : open.mime === 'application/pdf' ? (
          <PdfPreview blob={blob} maxPages={20} />
        ) : (
          <img src={url} alt={open.fileName} />
        )}
      </div>
    </Modal>
  );
}
