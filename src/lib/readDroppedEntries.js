/**
 * Read all files from a drag-and-drop event, including nested folders.
 * Preserves relative paths via webkitRelativePath for export auto-resolution.
 */

/**
 * @param {FileSystemEntry} entry
 * @param {string} [pathPrefix]
 * @returns {Promise<File[]>}
 */
export async function readAllFilesFromEntry(entry, pathPrefix = '') {
  if (!entry) return [];

  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(
        (file) => {
          const relativePath = pathPrefix || file.name;
          try {
            Object.defineProperty(file, 'webkitRelativePath', {
              value: relativePath,
              configurable: true,
            });
          } catch {
            /* some browsers may not allow this */
          }
          resolve([file]);
        },
        () => resolve([]),
      );
    });
  }

  if (!entry.isDirectory) return [];

  const reader = entry.createReader();
  const entries = [];
  let batch = [];
  do {
    batch = await new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    entries.push(...batch);
  } while (batch.length > 0);

  const nested = await Promise.all(
    entries.map((child) => {
      const childPath = pathPrefix ? `${pathPrefix}/${child.name}` : child.name;
      return readAllFilesFromEntry(child, childPath);
    }),
  );
  return nested.flat();
}

/**
 * @param {DataTransfer} dataTransfer
 * @returns {Promise<File[]>}
 */
export async function getFilesFromDataTransfer(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const fromEntries = [];

  if (items.length > 0 && items.some((item) => item.kind === 'file' && item.webkitGetAsEntry)) {
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry) {
        fromEntries.push(...(await readAllFilesFromEntry(entry)));
      }
    }
  }

  if (fromEntries.length > 0) return fromEntries;
  return Array.from(dataTransfer?.files || []);
}
