export const WARN_TOTAL_BYTES = 15 * 1024 * 1024;
export const WARN_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
export const WARN_ROW_COUNT = 50_000;
export const BLOCK_TOTAL_BYTES = 80 * 1024 * 1024;

/**
 * @param {File[]} followerFiles
 * @param {File | null} followingFile
 * @returns {{ totalBytes: number, hasUnknownSizes: boolean, maxSingleFileBytes: number }}
 */
export function sumExportFileSizes(followerFiles, followingFile) {
  const files = [...(followerFiles || []), ...(followingFile ? [followingFile] : [])];
  let totalBytes = 0;
  let hasUnknownSizes = false;
  let maxSingleFileBytes = 0;

  for (const file of files) {
    if (file.size == null || Number.isNaN(file.size)) {
      hasUnknownSizes = true;
      continue;
    }
    totalBytes += file.size;
    maxSingleFileBytes = Math.max(maxSingleFileBytes, file.size);
  }

  return { totalBytes, hasUnknownSizes, maxSingleFileBytes };
}

/**
 * @param {{
 *   followerFiles?: File[];
 *   followingFile?: File | null;
 *   preview?: { followersCount?: number; followingCount?: number } | null;
 *   skip?: boolean;
 * }} opts
 * @returns {{
 *   totalBytes: number;
 *   estimatedRows: number | null;
 *   level: 'ok' | 'warn' | 'block';
 *   messages: string[];
 * }}
 */
export function assessExportSize(opts) {
  if (opts.skip) {
    return { totalBytes: 0, estimatedRows: null, level: 'ok', messages: [] };
  }

  const { totalBytes, hasUnknownSizes, maxSingleFileBytes } = sumExportFileSizes(
    opts.followerFiles ?? [],
    opts.followingFile ?? null,
  );

  const preview = opts.preview;
  const estimatedRows =
    preview?.followersCount != null && preview?.followingCount != null
      ? preview.followersCount + preview.followingCount
      : null;

  const messages = [];
  let level = 'ok';

  if (totalBytes > BLOCK_TOTAL_BYTES) {
    level = 'block';
    messages.push(
      `Export is very large (${formatMb(totalBytes)}). Try uploading fewer follower files or a fresh export.`,
    );
  } else if (totalBytes > WARN_TOTAL_BYTES) {
    level = 'warn';
    messages.push(
      `Large export (${formatMb(totalBytes)}). Parsing may take a minute — close other tabs if the browser slows down.`,
    );
  }

  if (maxSingleFileBytes > WARN_SINGLE_FILE_BYTES) {
    level = level === 'block' ? 'block' : 'warn';
    messages.push(
      `One file is ${formatMb(maxSingleFileBytes)}. If counts look wrong, upload all followers_*.json files separately.`,
    );
  }

  if (estimatedRows != null && estimatedRows > WARN_ROW_COUNT) {
    level = level === 'block' ? 'block' : 'warn';
    messages.push(
      `~${estimatedRows.toLocaleString()} accounts detected. Verification may be skipped above 2,500 following.`,
    );
  }

  if (hasUnknownSizes && messages.length === 0) {
    messages.push('Some file sizes could not be read. Large exports may be slow to parse.');
    level = 'warn';
  }

  return { totalBytes, estimatedRows, level, messages };
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
