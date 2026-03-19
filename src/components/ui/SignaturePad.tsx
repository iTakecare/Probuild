"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { clsx } from "clsx";

type Point = { x: number; y: number };

export default function SignaturePad({
  value,
  onChange,
  disabled,
  height = 160,
}: {
  value?: string | null;
  onChange?: (dataUrl: string | null) => void;
  disabled?: boolean;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const lastPoint = useRef<Point | null>(null);

  const size = useMemo(() => ({ height }), [height]);

  const getCtx = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return canvas.getContext("2d");
  };

  const syncCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const nextW = Math.max(1, Math.round(rect.width * dpr));
    const nextH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width === nextW && canvas.height === nextH) return;
    canvas.width = nextW;
    canvas.height = nextH;

    const ctx = getCtx();
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#0f172a"; // slate-900 (visible on white background)
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    lastPoint.current = null;
    onChange?.(null);
  };

  // Keep canvas correctly sized.
  useEffect(() => {
    if (!canvasRef.current) return;
    syncCanvasSize();
    const ro = new ResizeObserver(() => syncCanvasSize());
    ro.observe(canvasRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load provided signature (best-effort).
  useEffect(() => {
    if (!value) return;
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;
    syncCanvasSize();
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Draw in CSS pixels because ctx is scaled by dpr via setTransform.
      const rect = canvas.getBoundingClientRect();
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
    };
    img.src = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const pointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x, y };
  };

  const commitChange = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      onChange?.(canvas.toDataURL("image/png"));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Dessinez la signature (souris ou tactile).{" "}
          <span className="text-slate-400">Stockée dans le PV.</span>
        </p>
        <button
          type="button"
          className={clsx("btn-secondary text-xs", disabled && "opacity-60 pointer-events-none")}
          onClick={clear}
          title="Effacer"
        >
          <Eraser className="w-4 h-4" />
          Effacer
        </button>
      </div>

      <div
        className={clsx(
          "rounded-2xl border border-dashboard-border overflow-hidden bg-white",
          disabled && "opacity-60"
        )}
        style={{ height: size.height }}
      >
        <canvas
          ref={canvasRef}
          className={clsx("w-full h-full touch-none", disabled && "pointer-events-none")}
          onPointerDown={(e) => {
            if (disabled) return;
            const ctx = getCtx();
            if (!ctx) return;
            (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
            syncCanvasSize();
            setDrawing(true);
            lastPoint.current = pointFromEvent(e);
          }}
          onPointerMove={(e) => {
            if (disabled) return;
            if (!drawing) return;
            const ctx = getCtx();
            if (!ctx) return;
            const p = pointFromEvent(e);
            const last = lastPoint.current;
            if (!last) {
              lastPoint.current = p;
              return;
            }
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            lastPoint.current = p;
          }}
          onPointerUp={() => {
            if (disabled) return;
            setDrawing(false);
            lastPoint.current = null;
            commitChange();
          }}
          onPointerCancel={() => {
            if (disabled) return;
            setDrawing(false);
            lastPoint.current = null;
            commitChange();
          }}
        />
      </div>
    </div>
  );
}

