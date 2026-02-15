"use client";

import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, X, FileText, Image, File, Loader2 } from "lucide-react";
import { clsx } from "clsx";
import { formatFileSize } from "@/lib/utils/format";

interface FileUploaderProps {
  onUpload: (files: File[]) => Promise<void>;
  accept?: Record<string, string[]>;
  maxFiles?: number;
  maxSize?: number; // bytes
  className?: string;
}

export default function FileUploader({
  onUpload,
  accept,
  maxFiles = 10,
  maxSize = 50 * 1024 * 1024, // 50MB
  className,
}: FileUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      setFiles(acceptedFiles);
      setUploading(true);
      try {
        await onUpload(acceptedFiles);
      } finally {
        setUploading(false);
        setFiles([]);
      }
    },
    [onUpload]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept,
    maxFiles,
    maxSize,
  });

  const getFileIcon = (type: string) => {
    if (type.startsWith("image/")) return Image;
    if (type.includes("pdf")) return FileText;
    return File;
  };

  return (
    <div className={className}>
      <div
        {...getRootProps()}
        className={clsx(
          "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
          isDragActive
            ? "border-accent-blue bg-accent-blue/5"
            : "border-dashboard-border hover:border-slate-500 hover:bg-dashboard-cardHover"
        )}
      >
        <input {...getInputProps()} />
        {uploading ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-accent-blue animate-spin" />
            <p className="text-sm text-slate-300">Upload en cours...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-accent-blue/10 flex items-center justify-center">
              <Upload className="w-6 h-6 text-accent-blue" />
            </div>
            <div>
              <p className="text-sm text-white font-medium">
                {isDragActive ? "Déposez les fichiers ici" : "Glissez-déposez des fichiers"}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                ou cliquez pour sélectionner (max {formatFileSize(maxSize)})
              </p>
            </div>
          </div>
        )}
      </div>

      {/* File preview list */}
      {files.length > 0 && (
        <div className="mt-3 space-y-2">
          {files.map((file, i) => {
            const FileIcon = getFileIcon(file.type);
            return (
              <div key={i} className="flex items-center gap-3 p-2 rounded-lg bg-dashboard-card border border-dashboard-border">
                <FileIcon className="w-4 h-4 text-slate-400" />
                <span className="text-xs text-white truncate flex-1">{file.name}</span>
                <span className="text-[10px] text-slate-500">{formatFileSize(file.size)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
