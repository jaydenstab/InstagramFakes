/**
 * @typedef {Object} AnalysisRunOptions
 * @property {string} [sort]
 * @property {'auto'|'export-only'} [verifyMode]
 * @property {boolean} [verifyFollowers]
 * @property {number|null} [instagramFollowersCount]
 * @property {number|null} [instagramFollowingCount]
 * @property {boolean} [demo]
 */

/**
 * @typedef {Object} CanonicalIngest
 * @property {Array} followers
 * @property {Array} following
 * @property {Object} sourceMeta
 * @property {Object} ingestDiagnostics
 * @property {AnalysisRunOptions} options
 */

export {};
