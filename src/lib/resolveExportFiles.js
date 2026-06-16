// lib/resolveExportFiles.js
// Resolve followers_*.json and following.json from zip archives or folder uploads.

const FOLLOWERS_RE = /(^|\/)followers_\d+\.json$/i;
const FOLLOWING_RE = /(^|\/)following\.json$/i;
const EXPORT_DATE_RE = /(^|\/)personal_information\.json$/i;

/**
 * Sort follower files by numeric index in filename.
 * @param {File[]} files
 * @returns {File[]}
 */
export function sortFollowerFiles(files) {
  return [...files].sort((a, b) => {
    const ai = Number((a.name.match(/followers_(\d+)\.json/i) || [])[1] || 0);
    const bi = Number((b.name.match(/followers_(\d+)\.json/i) || [])[1] || 0);
    return ai - bi;
  });
}

/**
 * Pick followers and following File objects from a flat file list (folder upload).
 * @param {File[]} fileList
 * @returns {{ followersFiles: File[], followingFile: File|null, exportDate: string|null }}
 */
export function resolveFromFileList(fileList) {
  const followersFiles = [];
  let followingFile = null;
  let exportDate = null;

  for (const file of fileList) {
    const path = file.webkitRelativePath || file.name;
    if (FOLLOWERS_RE.test(path)) {
      followersFiles.push(file);
    } else if (FOLLOWING_RE.test(path)) {
      followingFile = file;
    } else if (EXPORT_DATE_RE.test(path)) {
      exportDate = file;
    }
  }

  return {
    followersFiles: sortFollowerFiles(followersFiles),
    followingFile,
    exportDateFile: exportDate,
  };
}

/**
 * Extract export files from a zip ArrayBuffer using JSZip.
 * @param {ArrayBuffer} buffer
 * @param {typeof import('jszip')} JSZip
 * @returns {Promise<{ followersFiles: File[], followingFile: File|null, exportDate: string|null }>}
 */
export async function resolveFromZipBuffer(buffer, JSZip) {
  const zip = await JSZip.loadAsync(buffer);
  const followersEntries = [];
  let followingEntry = null;
  let exportDateEntry = null;

  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    if (FOLLOWERS_RE.test(relativePath)) {
      followersEntries.push({ path: relativePath, entry });
    } else if (FOLLOWING_RE.test(relativePath)) {
      followingEntry = { path: relativePath, entry };
    } else if (EXPORT_DATE_RE.test(relativePath)) {
      exportDateEntry = { path: relativePath, entry };
    }
  });

  followersEntries.sort((a, b) => {
    const ai = Number((a.path.match(/followers_(\d+)\.json/i) || [])[1] || 0);
    const bi = Number((b.path.match(/followers_(\d+)\.json/i) || [])[1] || 0);
    return ai - bi;
  });

  const followersFiles = await Promise.all(
    followersEntries.map(async ({ path, entry }) => {
      const blob = await entry.async('blob');
      const name = path.split('/').pop();
      return new File([blob], name, { type: 'application/json' });
    }),
  );

  let followingFile = null;
  if (followingEntry) {
    const blob = await followingEntry.entry.async('blob');
    const name = followingEntry.path.split('/').pop();
    followingFile = new File([blob], name, { type: 'application/json' });
  }

  let exportDate = null;
  if (exportDateEntry) {
    try {
      const text = await exportDateEntry.entry.async('text');
      const json = JSON.parse(text);
      const profile = json?.profile_user?.[0]?.string_map_data;
      if (profile) {
        const created = Object.values(profile).find((v) =>
          String(v?.href || '').includes('created') || String(v?.title || '').toLowerCase().includes('created'),
        );
        if (created?.value) exportDate = created.value;
      }
    } catch {
      /* ignore parse errors */
    }
  }

  return { followersFiles, followingFile, exportDate };
}

/**
 * Parse export date from personal_information.json File.
 * @param {File} file
 * @returns {Promise<string|null>}
 */
export async function parseExportDateFromFile(file) {
  try {
    const text = await file.text();
    const json = JSON.parse(text);
    const map = json?.profile_user?.[0]?.string_map_data;
    if (!map) return null;
    for (const item of Object.values(map)) {
      const title = String(item?.title || '').toLowerCase();
      if (title.includes('created') || title.includes('date')) {
        return item?.value || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
