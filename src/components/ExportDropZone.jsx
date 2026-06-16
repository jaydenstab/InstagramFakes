import React, { useRef } from 'react';
import { FolderOpen, Archive } from 'lucide-react';
import { getFilesFromDataTransfer } from '../lib/readDroppedEntries.js';

/**
 * Drop zone for Instagram export zip or folder (auto-finds followers_*.json + following.json).
 */
export function ExportDropZone({ onResolved, onError, disabled = false }) {
  const folderInputRef = useRef(null);
  const zipInputRef = useRef(null);

  const handleFolderSelect = (e) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length > 0) onResolved({ type: 'folder', files: fileList });
  };

  const handleZipSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onResolved({ type: 'zip', file });
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file?.name?.toLowerCase().endsWith('.zip')) {
      onResolved({ type: 'zip', file });
      return;
    }
    const files = await getFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) {
      onResolved({ type: 'folder', files });
    } else {
      onError?.('No files found. Drop a folder, .zip, or individual JSON files from your Instagram export.');
    }
  };

  return (
    <div
      className={`rounded-xl border-2 border-dashed p-6 text-center transition-all ${
        disabled
          ? 'border-border bg-secondary/50 opacity-50 cursor-not-allowed'
          : 'border-border bg-card hover:border-primary/50 hover:bg-primary/5 cursor-pointer'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={handleDrop}
    >
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        directory=""
        multiple
        className="hidden"
        onChange={handleFolderSelect}
      />
      <input ref={zipInputRef} type="file" accept=".zip" className="hidden" onChange={handleZipSelect} />

      <div className="inline-flex items-center justify-center w-14 h-14 bg-secondary rounded-xl mb-3">
        <Archive className="w-7 h-7 text-secondary" />
      </div>
      <p className="text-foreground font-medium mb-1">Drop export folder or .zip</p>
      <p className="text-secondary text-sm mb-4">
        Auto-finds followers_*.json and following.json (including connections/followers_and_following/)
      </p>
      <p className="text-xs text-secondary mb-2">
        Instagram: Settings → Your activity → Download your information. Include Followers and Following in JSON.
      </p>
      <a
        href="https://accountscenter.instagram.com/info_and_permissions/dyi/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block text-primary text-sm hover:underline mb-4"
        onClick={(e) => e.stopPropagation()}
      >
        Open Instagram download page
      </a>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() => folderInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-secondary transition-all disabled:opacity-50"
        >
          <FolderOpen className="w-4 h-4" />
          Select folder
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => zipInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-secondary transition-all disabled:opacity-50"
        >
          <Archive className="w-4 h-4" />
          Select .zip
        </button>
      </div>
    </div>
  );
}
