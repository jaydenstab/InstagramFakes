import React from 'react';
import { Upload, CheckCircle, FileJson, X } from 'lucide-react';

/**
 * Drag-and-drop JSON upload zone (module-scoped to avoid remount identity churn).
 */
export function FileUploadBox({
  title,
  description,
  files,
  inputRef,
  isDragging,
  multiple = false,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileSelect,
  onPickClick,
  onRemoveFile,
  onClear,
}) {
  const fileCount = Array.isArray(files) ? files.length : files ? 1 : 0;
  const hasFiles = fileCount > 0;

  return (
    <div className="flex flex-col h-full">
      <h3 className="text-foreground font-medium mb-3 text-sm">{title}</h3>
      <div
        className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer flex-1 flex items-center justify-center ${
          isDragging
            ? 'border-primary bg-primary/5 scale-[1.02]'
            : hasFiles
              ? 'border-success/50 bg-success/5'
              : 'border-border bg-card hover:border-primary/40 hover:bg-primary/5'
        }`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={onPickClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPickClick();
          }
        }}
        role="button"
        tabIndex={0}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".json"
          multiple={multiple}
          onChange={onFileSelect}
          className="hidden"
        />

        {hasFiles ? (
          <div className="space-y-3 w-full">
            <div className="inline-flex items-center justify-center w-12 h-12 bg-success/10 rounded-xl">
              <CheckCircle className="w-7 h-7 text-success" />
            </div>
            <div>
              <p className="text-foreground font-medium text-sm">
                {multiple ? `${fileCount} file${fileCount !== 1 ? 's' : ''} uploaded` : 'File uploaded'}
              </p>
              <div className="text-success mt-2 space-y-1">
                {multiple ? (
                  Array.isArray(files) ? (
                    files.map((file, i) => (
                      <div key={i} className="flex items-center justify-center gap-2">
                        <p className="text-xs">{file.name}</p>
                        {onRemoveFile && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveFile(i);
                            }}
                            className="p-0.5 text-secondary hover:text-destructive rounded"
                            aria-label={`Remove ${file.name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs">{files.name}</p>
                  )
                ) : (
                  <p className="text-xs">{Array.isArray(files) ? files[0].name : files.name}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPickClick();
                }}
                className="text-primary hover:text-primary/80 underline text-xs transition-colors"
              >
                {multiple ? 'Add more files' : 'Upload different file'}
              </button>
              {onClear && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClear();
                  }}
                  className="text-secondary hover:text-destructive underline text-xs transition-colors"
                >
                  Remove file
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-secondary rounded-xl">
              {isDragging ? (
                <Upload className="w-7 h-7 text-primary animate-bounce" />
              ) : (
                <FileJson className="w-7 h-7 text-secondary" />
              )}
            </div>
            <div>
              <p className="text-foreground font-medium text-sm">{description}</p>
              <p className="text-secondary mt-1 text-xs">
                {multiple ? 'Drag and drop multiple files or click to browse' : 'Drag and drop or click to browse'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
