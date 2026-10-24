"use client";

import { useEffect, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { FileDropZone } from "@/components/organization/ui/file-drop-zone";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { useCreatorCopy } from "./creator-copy";

const ACCEPTED_TYPES = ["image/jpeg", "image/png"];
const MAX_BYTES = 5 * 1024 * 1024;
type CropImage = { source: HTMLCanvasElement; name: string; width: number; height: number };

/** Banner upload and actual 16:9 crop; the saved image is also used by the buyer preview. */
export function BannerEditor() {
  const t = useCreatorCopy();
  const { watch, setValue } = useFormContext<EventDraftValues>();
  const [bannerUrl, bannerName] = watch(["bannerUrl", "bannerName"]);
  const [candidate, setCandidate] = useState<CropImage | null>(null);
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const [zoom, setZoom] = useState(1.1);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestNumber = useRef(0);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!candidate) return;
    const frame = requestAnimationFrame(() => {
      try {
        const canvas = previewCanvas.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("EVENT_IMAGE_CONTEXT_UNAVAILABLE");
        const cropWidth = Math.min(candidate.width, candidate.height * 16 / 9) / zoom;
        const cropHeight = cropWidth * 9 / 16;
        context.drawImage(candidate.source, (candidate.width - cropWidth) * position.x / 100, (candidate.height - cropHeight) * position.y / 100, cropWidth, cropHeight, 0, 0, 1280, 720);
        setValue("bannerUrl", canvas.toDataURL("image/jpeg", 0.9), { shouldDirty: true });
        setValue("bannerName", candidate.name, { shouldDirty: true });
      } catch { setError(t.imageError); }
    });
    return () => cancelAnimationFrame(frame);
  }, [candidate, position, zoom, setValue, t.imageError]);
  useEffect(() => () => { requestNumber.current += 1; }, []);
  const chooseFile = async (file: File) => {
    const request = ++requestNumber.current;
    setProcessing(true); setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 2560 / bitmap.width, 1440 / bitmap.height);
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("EVENT_IMAGE_CONTEXT_UNAVAILABLE");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      if (request !== requestNumber.current) return;
      setCandidate({ source: canvas, name: file.name, width: canvas.width, height: canvas.height });
      setPosition({ x: 50, y: 50 });
      setZoom(1.1);
    } catch { if (request === requestNumber.current) setError(t.imageError); }
    finally { if (request === requestNumber.current) setProcessing(false); }
  };
  return <div id="draft-bannerUrl" className="flex flex-col gap-lg">
    <FileDropZone label={t.labels.banner} acceptedTypes={ACCEPTED_TYPES} formatsLabel="JPG, PNG" maxBytes={MAX_BYTES}
      recommendation={t.bannerHint} file={null} existingFile={bannerUrl ? { name: bannerName, thumbnailUrl: bannerUrl } : null}
      onFileChange={(file) => void chooseFile(file)} errorMessage={error} isDisabled={processing} />
    {processing && <p role="status" className="text-body-sm text-ink-subtle">{t.processingImage}</p>}
    {candidate && <section className="flex flex-col gap-md" aria-labelledby="banner-crop-title">
      <h3 id="banner-crop-title" className="text-label-md">{t.bannerCrop}</h3>
      <p className="text-body-sm text-ink-subtle">{t.cropLive}</p>
      <div className="relative aspect-video overflow-hidden rounded-md bg-neutral">
        <canvas ref={previewCanvas} width={1280} height={720} className="h-full w-full" role="img" aria-label={t.bannerCrop} />
      </div>
      <div className="flex flex-col gap-xs"><label htmlFor="crop-zoom" className="text-label-md">{t.zoom} · {Math.round(zoom * 100)}%</label><input id="crop-zoom" type="range" min={1} max={3} step={0.01} value={zoom} className="min-h-tap-min w-full accent-ink" onChange={(event) => setZoom(Number(event.target.value))} /></div>
      <p className="text-body-sm text-ink-subtle">{t.cropHorizontalHint}</p>
      {(["x", "y"] as const).map((axis) => <div key={axis} className="flex flex-col gap-xs">
        <label htmlFor={`crop-${axis}`} className="text-label-md">{axis === "x" ? t.horizontal : t.vertical}</label>
        <input id={`crop-${axis}`} type="range" min={0} max={100} value={position[axis]} disabled={processing} className="min-h-tap-min w-full accent-ink" onChange={(event) => setPosition((current) => ({ ...current, [axis]: Number(event.target.value) }))} />
      </div>)}
    </section>}
  </div>;
}
