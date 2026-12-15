import { useEffect, useRef } from 'react';
import { usePresence } from '../usePresence.ts';
import { Icon } from './icons.tsx';

export function ImageViewer({
  src,
  alt,
  onClose,
}: {
  src: string | null;
  alt?: string;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(Boolean(src));
  const lastRef = useRef<{ src: string; alt?: string } | null>(null);
  if (src) {
    lastRef.current = { src, alt };
  }

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  const current = src ? { src, alt } : lastRef.current;
  if (!mounted || !current) return null;

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div
        className={`dialog image-viewer-dialog${closing ? ' closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={current.alt || 'Image preview'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-head">
          <span className="section-label">{current.alt || 'Image preview'}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close image viewer"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="dialog-body image-viewer-body">
          <img
            src={current.src}
            alt={current.alt || 'Preview'}
            className="image-viewer-img"
          />
        </div>
      </div>
    </div>
  );
}
