# Instagram Follow-Back Checker - Complete Documentation

## Purpose & Overview

This is a **React web application** that helps Instagram users identify which accounts they follow that don't follow them back. File parsing and comparison happen entirely in the browser.

**Private Account Mode**: Users upload their Instagram data export JSON files (followers_1.json and following.json) obtained from Instagram's "Download Your Information" feature. The app processes these files directly in the browser.

---

## Architecture Overview

### Technology Stack

**Frontend:**
- React 19.1.1 (functional components with hooks)
- **Vite 5** for dev server and production builds (`npm run dev`, `npm run build`)
- **Vitest** for unit tests (`npm test`)
- **Tailwind CSS v4** via `@tailwindcss/postcss` (source scanning in `src/styles/index.css`)
- All processing happens client-side using FileReader API

**Dependencies:**
- `react` & `react-dom` - React framework
- `vite`, `@vitejs/plugin-react`, `vitest` - Tooling and tests
- `lucide-react` - Icon library
- `@radix-ui/react-dropdown-menu` - Dropdown menu component
- `@tanstack/react-virtual` - Windowed result lists for large datasets
- `clsx` & `tailwind-merge` - CSS utility functions
- `tailwindcss` - CSS framework

**Note**: The main flow is fully browser-based. Optional **profile verification** (checkbox on the form) calls a separate local Node server (`npm run verify-server`) that probes Instagram HTML with **retries, UA rotation, and a disk cache** (`server/igProbe.js`, `server/verifyCache.js`). The client runs up to **3 passes** and re-requests only usernames still marked `unknown` (`VERIFY_MAX_PASSES` in `src/lib/verifyInactive.js`). It is off by default and capped at **2,500** accounts per run (`VERIFY_USERNAMES_MAX`).

---

## Code Structure

### Frontend Structure (`src/`)

#### Entry Point
- **`index.html`** (repo root): Vite HTML shell; loads **`src/main.jsx`**, which mounts the app on `#root`
- **`src/main.jsx`**: React entry (StrictMode + `App`)

#### Main Components

1. **`App.jsx`** - Root component
   - Manages global state: `results`, `loading`, `error`, `showApp`
   - Handles form submission callbacks
   - Conditionally renders: Form, Loading indicator, Error messages, Results
   - **State Management**: Uses React hooks (useState) for state management

2. **`components/PrivateAccountForm.jsx`** - Main form component
   - **State**: `followersFiles`, `followingFile`, `sort`, `verifyProfiles`, `processingProgress`
   - **Features**:
     - Two file inputs: one for followers JSON, one for following JSON
     - **Drag-and-drop zones** with visual feedback
     - Click to upload fallback
     - File name display when uploaded
     - JSON file validation (accepts `.json` files only)
     - Sort selector dropdown
     - **Processing Progress Bar**: Real-time progress display during file processing
     - **Optional verification**: Checkbox to call the local verify server (`verifyInactive.js`); skipped when unchecked, over the per-run limit, or if the server errors
     - Uses FileReader API to read files client-side
     - Processes files entirely in browser using `igData.js` utilities
   - **Behavior**: Reads files, extracts users, optionally verifies profiles (multi-pass), **filters confirmed-unavailable following users out of follow-back diffs**, computes results, applies sorting

3. **`components/Results.jsx`** - Results display component
   - **Features**:
     - Displays total count of users not following back
     - Shows filtered count when search is active
     - **Export functionality**: 
       - Export to JSON button (downloads filtered results as JSON)
       - Export to CSV button (downloads filtered results as CSV)
       - Auto-generates unique filenames with timestamp + random suffix
     - **Copy-to-Clipboard**: Copy button next to each username
     - Search/filter functionality (client-side filtering)
     - Lists usernames as clickable links to Instagram profiles
     - Shows "no results" message when applicable
   - **State**: `searchTerm` for filtering
   - **Performance**: Uses `useMemo` to optimize filtering

4. **`components/Loading.jsx`** - Loading indicator
   - Simple "Checking..." message displayed during processing

#### Utilities

1. **`lib/igData.js`** - Core processing utilities (client-side)
   - **`extractUsers(json)`**: Extracts user data from Instagram JSON export format
     - Handles both array format (followers_1.json) and object format (following.json)
     - Returns array of user objects with `{value, href, timestamp}`
   - **`dedupeByUsername(list)`**: Removes duplicate users by normalized username
   - **`computeNotFollowingBack(followers, following)`**: Finds users in following list who are NOT in followers list (O(n) algorithm using Set)
   - **`computeYouDontFollowBack(followers, following)`**: Finds users who follow you but you don't follow back
   - **`applySort(users, sortType)`**: Applies sorting (asc, desc, earliest, latest)
   - **Normalization**: Handles unicode, case, whitespace, @ prefix for consistent comparison

---

## Data Flow

### Private Account Flow

1. **User uploads two JSON files** (followers_1.json and following.json)
2. **Frontend**: 
   - Uses FileReader API to read both files as text
   - Parses JSON using `JSON.parse()`
   - Extracts users using `extractUsers()` from `igData.js`
   - Deduplicates users by normalized username
   - Optionally verifies following usernames via `verifyInactive.js` (batched API calls, merged results without downgrading confirmed statuses to `unknown`)
   - Builds a **comparison following list** with `filterUnavailableFollowing()` when verification ran (drops confirmed-unavailable rows from diffs only; full list stays for counts and summaries)
   - Computes not-following-back list using `computeNotFollowingBack(followers, followingForCompare)`
   - Computes inverse list using `computeYouDontFollowBack(followers, followingForCompare)`
   - Applies sorting if requested
   - Displays results in Results component
3. **File parsing and comparison happen in browser**

---

## File Processing

- **File Reading**: Uses browser's FileReader API (no uploads to server)
- **Format Expected**: Instagram's official data export JSON format
- **Validation**: 
  - Frontend validates JSON structure and extracts data
  - JSON file validation (accepts `.json` files only)
  - Error messages for invalid formats
- **Privacy**: Files are parsed and compared in the browser.

---

## Sorting Options

All sorting is done client-side:

1. **Default**: No sorting (order as computed)
2. **asc**: Alphabetical A→Z (`localeCompare()`)
3. **desc**: Alphabetical Z→A (reverse `localeCompare()`)
4. **earliest**: Oldest timestamp first (handles missing timestamps)
5. **latest**: Newest timestamp first (handles missing timestamps)

**Implementation**: Located in `src/lib/igData.js` using a `sorters` map.

---

## Search/Filter Feature

- **Client-side**: Implemented in `Results.jsx`; long lists use windowing (`@tanstack/react-virtual`)
- **Case-insensitive**: Username matching
- **Real-time**: Updates as user types
- **Performance**: Optimized with `useMemo` hook

---

## Error Handling

### Frontend
- Form validation alerts for missing inputs
- Error state displayed in red message box
- Try-catch around file reading and processing
- Helpful error messages for invalid JSON formats
- Displays filtered count in results header

---

## Styling

- **Tailwind CSS v4** (compiled into `src/styles/index.css`) for layout, color, and utility classes
- **shadcn-style UI** in `src/components/ui/` (`button.jsx`, `dropdown-menu.jsx`) using `class-variance-authority`, `clsx`, and `tailwind-merge` (`cn()` helper in `src/lib/utils.js`)
- No CSS modules or styled-components

---

## SEO & Meta Tags

- **Meta Description**: SEO-optimized description in `public/index.html`
  - Content: "Find who doesn't follow you back on Instagram using your official data export. Fast, secure, private."
- **Favicon**: Placeholder favicon at `public/favicon.ico`
- **robots.txt**: Blocks search engine crawlers (`public/robots.txt`)

---

## Deployment Configuration

- **Homepage**: Configured for GitHub Pages (`/InstagramChecker`)
- **Build Scripts**:
  - `npm run build` - Vite production build for GitHub Pages (`base`: `/InstagramChecker/`)
  - `npm run build:local` - Production build with `base` `/` (local hosting)
  - `npm run preview` - Preview the production build locally
- **Development**:
  - `npm run dev` - Vite dev server (default [http://localhost:5173](http://localhost:5173))
- **Tests**: `npm test` (Vitest), `npm run test:watch`
- **Environment Variables**:
  - None required for the core follow-back comparison.
  - Optional: `VITE_VERIFY_API_URL` — verification API URL (default `http://localhost:3001/verify-usernames`). Server-side tuning: `VERIFY_CACHE_PATH`, `VERIFY_TTL_*`, `VERIFY_CONCURRENCY`, `VERIFY_MAX_ATTEMPTS` — see [BACKEND_SETUP.md](BACKEND_SETUP.md) and [server/README.md](server/README.md).

---

## Known Issues & Limitations

1. **File Size**: Large JSON files (>50MB) may cause browser performance issues
2. **Browser Compatibility**: Requires modern browser with FileReader API support
3. **Memory**: Very large datasets (100k+ users) may cause memory issues in some browsers
4. **Optional verification**: Requires running `npm run verify-server`, respects a **2,500** account cap per submit, uses **multi-pass** client retries and server-side **fetch retries + cache**; large lists can take several minutes. Instagram may still rate-limit or show login walls—those rows stay `unknown` and are called out in the UI as **still uncertain**

---

## Implemented Features

### Code Structure
1. ✅ **Client-Side Processing**: All processing happens in browser
2. ✅ **FileReader API**: Reads files without uploading to server
3. ✅ **Modular Structure**: Utilities separated into `lib/igData.js`
4. ✅ **Performance Optimization**: O(n) algorithm using `Set` instead of O(n²)
5. ✅ **Code Quality**: ESLint via `package.json` (`extends: react-app`, `npm run lint`)

### Features
1. ✅ **Export Results**: Export to CSV/JSON buttons with collision-resistant filenames
2. ✅ **Drag & Drop**: Drag-and-drop file upload with visual feedback
3. ✅ **File Preview**: Shows uploaded file names before submission
4. ✅ **Processing Progress Bar**: Real-time progress display during processing
5. ✅ **Copy-to-Clipboard**: One-click copy button for each username
6. ✅ **Search/Filter**: Client-side filtering with real-time updates
7. ✅ **Sorting**: Multiple sort options (alphabetical, chronological)
8. ✅ **Optional profile verification**: Opt-in checkbox, local server (retries, disk cache), multi-pass client re-probes, per-run cap (2,500)

### Performance
1. ✅ **Algorithm Optimization**: O(n) algorithm for fast processing
2. ✅ **Async File Handling**: Proper async/await for file operations
3. ✅ **Memoization**: Uses `useMemo` for optimized filtering
4. ✅ **Virtualized lists**: Large result sets use `@tanstack/react-virtual` for smoother scrolling
5. ✅ **Tailwind source build**: PostCSS scans `src` for smaller CSS output

### UX
1. ✅ **Drag & Drop**: File upload with drag-and-drop interface
2. ✅ **File Preview**: Shows uploaded file names with checkmark
3. ✅ **Export Buttons**: Easy CSV/JSON export of results
4. ✅ **Processing Progress Bar**: Real-time progress indicator
5. ✅ **Copy to Clipboard**: Copy button next to each username

### Production Polish
1. ✅ **SEO Meta Tags**: Optimized meta description
2. ✅ **Favicon**: Placeholder favicon for browser tab
3. ✅ **robots.txt**: Prevents search engine indexing
4. ✅ **Code Quality**: Same ESLint setup as above (`npm run lint`)

---

## How to Use

### Setup & Start

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start development server**: 
   ```bash
   npm run dev
   ```

3. **Access**: Open the URL Vite prints (usually `http://localhost:5173`)

4. **Build for production**:
   ```bash
   npm run build
   ```

### Using the Application

1. **Upload JSON files**:
   - **Drag & Drop**: Drag followers_1.json and following.json files into the drop zones
   - **Click to Upload**: Click the drop zones to open file dialog
   - Get files from Instagram: Settings → Your activity → Download your information

2. **Choose sorting** (optional): Select from dropdown (Default, A→Z, Z→A, Earliest, Latest)

3. **Optional — Verify profiles**: Check the box only if the local verification server is running and you want HTML-based probes (see [server/README.md](server/README.md)). Leave unchecked for fastest, fully offline comparison.

4. **Click "Check Follow-Back"**

5. **View results**: 
   - See total count of users not following back
   - Filtered count shown when search is active
   - Search/filter results in real-time
   - Copy usernames to clipboard
   - Export results as JSON or CSV

---

## Summary

This application is a **production-ready**, **privacy-focused**, and **performant** tool for Instagram users to analyze their following relationships. The application:

- ✅ Uses **official Instagram data exports** (private account mode)
- ✅ **Client-side file processing** - parsing and comparison happen directly in the browser
- ✅ Features **optimized O(n) algorithm** for fast processing
- ✅ Provides **modern UX features** (drag-and-drop, export functionality, processing progress, copy-to-clipboard)
- ✅ Has **modular architecture** for easy maintenance
- ✅ Handles **errors gracefully** with helpful messages
- ✅ **Production polish** (SEO meta tags, favicon, robots.txt, code quality checks)

The codebase uses **Vite** for fast builds and is ready for deployment to static hosts (GitHub Pages via `npm run deploy`, Netlify, Vercel, etc.).
