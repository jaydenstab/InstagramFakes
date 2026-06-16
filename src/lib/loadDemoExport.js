export function demoAssetUrl(filename) {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}demo/${filename}`;
}

async function fetchDemoFile(filename) {
  const response = await fetch(demoAssetUrl(filename));
  if (!response.ok) {
    throw new Error(`Could not load demo file (${response.status}). Check your connection and try again.`);
  }
  const blob = await response.blob();
  return new File([blob], filename, { type: 'application/json' });
}

/**
 * @returns {Promise<{ followersFiles: File[]; followingFile: File }>}
 */
export async function loadDemoExport() {
  const [followersFile, followingFile] = await Promise.all([
    fetchDemoFile('followers_1.json'),
    fetchDemoFile('following.json'),
  ]);
  return {
    followersFiles: [followersFile],
    followingFile,
  };
}
