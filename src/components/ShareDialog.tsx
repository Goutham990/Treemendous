import { useEffect, useRef, useState } from "react";
import { shapeKind } from "../utils/format";
import { renderSharePoster, type PosterRenderer } from "../utils/poster";
import type { Ornament } from "../types/ornament";

interface ShareDialogProps {
  open: boolean;
  ornament: Ornament | null;
  heightLabel: string;
  renderer: PosterRenderer;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function ShareDialog({
  open,
  ornament,
  heightLabel,
  renderer,
  onClose,
  onToast,
}: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const [sendLabel, setSendLabel] = useState("Share it");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && ornament) {
      setSendLabel("Share it");
      if (!dialog.open) dialog.showModal();
      if (canvasRef.current) {
        renderSharePoster(canvasRef.current, renderer, ornament, heightLabel).then(
          (blob) => {
            blobRef.current = blob;
          },
        );
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, ornament, heightLabel, renderer]);

  const handleShare = async () => {
    if (!ornament) return;
    const url = `${window.location.origin}${window.location.pathname}?o=${ornament.id}`;
    const text = `My ${shapeKind(ornament)} is on the Treemendous tree. Hang yours:`;
    const file =
      blobRef.current &&
      new File([blobRef.current], `${shapeKind(ornament).replace(/\s+/g, "-")}.png`, {
        type: "image/png",
      });
    try {
      if (navigator.share) {
        const shareData =
          file && navigator.canShare?.({ files: [file] })
            ? { text, url, files: [file] }
            : { text, url };
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(url);
        setSendLabel("Link copied");
        onToast("Link copied");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        window.prompt("Copy this link", url);
      }
    }
  };

  const handleSave = () => {
    if (!ornament || !blobRef.current) return;
    const a = document.createElement("a");
    const objectUrl = URL.createObjectURL(blobRef.current);
    a.href = objectUrl;
    a.download = `${shapeKind(ornament).replace(/\s+/g, "-")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
  };

  return (
    <dialog
      id="done"
      ref={dialogRef}
      aria-label="Share your ornament"
      onClose={onClose}
    >
      <button
        type="button"
        className="x"
        aria-label="Back to the tree"
        onClick={onClose}
      />
      <canvas ref={canvasRef} id="poster" width={1080} height={1350} />
      <div className="row">
        <button type="button" className="cta" id="send" onClick={handleShare}>
          {sendLabel}
        </button>
        <button type="button" className="plain" id="save" onClick={handleSave}>
          Save picture
        </button>
      </div>
      <a
        className="coffee"
        href="https://buymeacoffee.com/samritha"
        target="_blank"
        rel="noopener noreferrer"
      >
        <i>☕</i> Buy me a coffee
      </a>
    </dialog>
  );
}
