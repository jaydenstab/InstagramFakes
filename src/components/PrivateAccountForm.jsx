import React, { useState, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.jsx';
import {
  extractUsers,
  dedupeByUsername,
  computeNotFollowingBack,
  computeYouDontFollowBack,
  applySort,
} from '../lib/igData.js';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import {
  verifyUsernames,
  annotateUsersWithStatus,
  computeValidationSummary,
  filterUnavailableFollowing,
  VERIFY_USERNAMES_MAX,
  VERIFY_MAX_PASSES,
} from '../lib/verifyInactive.js';
import { FileUploadBox } from './FileUploadBox.jsx';

const PrivateAccountForm = ({ onSubmit, onLoadingChange }) => {
  const [followersFiles, setFollowersFiles] = useState([]);
  const [followingFile, setFollowingFile] = useState(null);
  const [sort, setSort] = useState('');
  const [verifyProfiles, setVerifyProfiles] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [isDraggingFollowers, setIsDraggingFollowers] = useState(false);
  const [isDraggingFollowing, setIsDraggingFollowing] = useState(false);
  const followersInputRef = useRef(null);
  const followingInputRef = useRef(null);

  const handleDragOver = (e, setDragging) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (setDragging) => {
    setDragging(false);
  };

  const handleDrop = (e, setFile, setDragging, isMultiple = false) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.name.endsWith('.json'));
    if (files.length > 0) {
      if (isMultiple) {
        setFile(prev => [...prev, ...files]);
      } else {
        setFile(files[0]);
      }
    } else {
      alert('Please upload JSON file(s)');
    }
  };

  const handleFileSelect = (e, setFile, isMultiple = false) => {
    const files = Array.from(e.target.files || []).filter(f => f.name.endsWith('.json'));
    if (files.length > 0) {
      if (isMultiple) {
        setFile(prev => [...prev, ...files]);
      } else {
        setFile(files[0]);
      }
    } else {
      alert('Please upload JSON file(s)');
    }
    // Reset input so same file can be selected again
    e.target.value = '';
  };

  const readFileAsText = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const json = JSON.parse(e.target.result);
          resolve(json);
        } catch (err) {
          reject(new Error(`Failed to parse JSON file ${file.name}: ${err.message}`));
        }
      };
      reader.onerror = () => reject(new Error(`Failed to read file ${file.name}`));
      reader.readAsText(file);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!followersFiles || followersFiles.length === 0 || !followingFile) {
      alert('Please upload at least one followers JSON file and one following JSON file.');
      return;
    }

    onLoadingChange(true);
    setProcessingProgress(10);

    try {
      // Read all follower files and the following file
      setProcessingProgress(20);
      const followerFilePromises = followersFiles.map(file => readFileAsText(file));
      const [followersRawArray, followingRaw] = await Promise.all([
        Promise.all(followerFilePromises),
        readFileAsText(followingFile),
      ]);

      setProcessingProgress(40);

      // Extract users from all follower files and merge them
      const followerAccum = [];
      for (let i = 0; i < followersRawArray.length; i++) {
        followerAccum.push(...extractUsers(followersRawArray[i]));
      }
      const followers = dedupeByUsername(followerAccum);
      
      // Extract users from following file
      let following = dedupeByUsername(extractUsers(followingRaw));

      setProcessingProgress(50);

      // Verify following accounts only when opted in and within size limit (optional; on failure, proceed)
      let verificationResults = {};
      if (verifyProfiles) {
        if (following.length > VERIFY_USERNAMES_MAX) {
          alert(
            `Profile verification is limited to ${VERIFY_USERNAMES_MAX.toLocaleString()} accounts per run. ` +
              `Your following list has ${following.length.toLocaleString()} entries. ` +
              'Uncheck the option below to continue without verification, or use a smaller export.',
          );
        } else {
          try {
            const usernames = following.map((u) => u.value);
            verificationResults = await verifyUsernames(usernames, (info) => {
              const frac =
                (info.pass - 1) / VERIFY_MAX_PASSES +
                (info.current / Math.max(info.total, 1)) / VERIFY_MAX_PASSES;
              const pct = 50 + Math.round(frac * 25);
              setProcessingProgress(Math.min(pct, 75));
            });
          } catch (verifyErr) {
            console.warn('[Verify] Skipping verification:', verifyErr.message);
          }
        }
      }

      setProcessingProgress(75);

      // Annotate following with availability status
      following = annotateUsersWithStatus(following, verificationResults);

      // Validate extraction results
      if (followers.length === 0 && following.length === 0) {
        throw new Error("Could not extract any users from the uploaded files. Please check the file format matches Instagram's export format.");
      }

      if (followers.length === 0) {
        throw new Error("Could not extract followers from the uploaded file. Expected format: followers_1.json (array format)");
      }

      if (following.length === 0) {
        throw new Error("Could not extract following from the uploaded file. Expected format: following.json (object with relationships_following key)");
      }

      setProcessingProgress(75);

      const followingForCompare = filterUnavailableFollowing(following, verificationResults);

      // Compute users not following back and inverse list (exclude confirmed-unavailable follows)
      let notFollowingBack = computeNotFollowingBack(followers, followingForCompare);
      let youDontFollowBack = computeYouDontFollowBack(followers, followingForCompare);

      setProcessingProgress(85);

      // Apply sorting if specified
      notFollowingBack = applySort(notFollowingBack, sort);
      youDontFollowBack = applySort(youDontFollowBack, sort);

      setProcessingProgress(100);

      const rawFollowersCount = followers.length;
      const rawFollowingCount = following.length;
      const validationSummary = computeValidationSummary(following, verificationResults);
      const adjustedFollowingCount = rawFollowingCount - validationSummary.unavailableCount;

      const data = {
        total: notFollowingBack.length,
        notFollowingBack,
        youDontFollowBackTotal: youDontFollowBack.length,
        youDontFollowBack,
        followersCount: rawFollowersCount,
        followingCount: adjustedFollowingCount,
        rawFollowersCount,
        rawFollowingCount,
        adjustedFollowingCount,
        validationSummary,
        unavailableAccounts: validationSummary.unavailableDetails,
        unknownAccounts: validationSummary.unknownDetails,
      };

      setProcessingProgress(0);
      onSubmit(data);
    } catch (err) {
      setProcessingProgress(0);
      onSubmit(null, err.message);
    }
  };

  const currentSortOption = SORT_OPTIONS.find((opt) => opt.value === sort) || SORT_OPTIONS[0];

  return (
    <form onSubmit={handleSubmit}>
      {/* File Uploads */}
      <div className="grid md:grid-cols-2 gap-6 mb-8 items-stretch">
        <FileUploadBox
          title="Followers"
          description="Upload your followers JSON file(s) (followers_1.json, followers_2.json, etc.)"
          files={followersFiles}
          inputRef={followersInputRef}
          isDragging={isDraggingFollowers}
          multiple={true}
          onDragOver={(e) => handleDragOver(e, setIsDraggingFollowers)}
          onDragLeave={() => handleDragLeave(setIsDraggingFollowers)}
          onDrop={(e) => handleDrop(e, setFollowersFiles, setIsDraggingFollowers, true)}
          onFileSelect={(e) => handleFileSelect(e, setFollowersFiles, true)}
          onPickClick={() => followersInputRef.current?.click()}
        />
        <FileUploadBox
          title="Following"
          description="Upload your following JSON file (following.json)"
          files={followingFile}
          inputRef={followingInputRef}
          isDragging={isDraggingFollowing}
          multiple={false}
          onDragOver={(e) => handleDragOver(e, setIsDraggingFollowing)}
          onDragLeave={() => handleDragLeave(setIsDraggingFollowing)}
          onDrop={(e) => handleDrop(e, setFollowingFile, setIsDraggingFollowing, false)}
          onFileSelect={(e) => handleFileSelect(e, setFollowingFile, false)}
          onPickClick={() => followingInputRef.current?.click()}
        />
      </div>

      {/* Sort Selector */}
      <div className="mb-8">
        <label className="text-white font-medium mb-3 block">Sort Results By</label>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="w-full flex items-center justify-between h-12 px-4 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-all cursor-pointer">
              <span className="flex items-center gap-2">
                {currentSortOption.icon &&
                  React.createElement(currentSortOption.icon, { size: 16, className: 'opacity-60' })}
                {currentSortOption.label}
              </span>
              <ChevronDown
                className="opacity-60"
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" style={{ minWidth: '100%', width: 'var(--radix-dropdown-menu-trigger-width)' }}>
            <DropdownMenuLabel>Sort Options</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {SORT_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() => setSort(option.value)}
                  className={sort === option.value ? 'bg-accent' : ''}
                >
                  {option.icon && (
                    <option.icon size={16} strokeWidth={2} className="opacity-60" aria-hidden="true" />
                  )}
                  {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mb-8 rounded-xl border border-white/20 bg-white/5 p-4">
        <label className="flex cursor-pointer items-start gap-3 text-left">
          <input
            type="checkbox"
            checked={verifyProfiles}
            onChange={(e) => setVerifyProfiles(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 rounded border-white/30 text-emerald-500 focus:ring-emerald-400"
          />
          <span>
            <span className="block text-white font-medium">Verify profiles (optional)</span>
            <span className="mt-1 block text-slate-400 text-sm leading-relaxed">
              Uses the local server at <code className="text-slate-300">VITE_VERIFY_API_URL</code> (default{' '}
              <code className="text-slate-300">localhost:3001</code>) to probe Instagram. Only runs when checked; large
              lists can take several minutes. Maximum {VERIFY_USERNAMES_MAX.toLocaleString()} accounts per run.
            </span>
          </span>
        </label>
      </div>

      {/* Progress Bar */}
      {processingProgress > 0 && (
        <div className="progress-container mb-6">
          <div className="progress-bar">
            <div 
              className="progress-fill" 
              style={{ width: `${processingProgress}%` }}
            />
          </div>
          <span className="progress-text">{Math.round(processingProgress)}%</span>
        </div>
      )}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={processingProgress > 0}
        className="w-full bg-emerald-500 text-white py-4 px-8 rounded-xl font-medium hover:bg-emerald-400 transition-all shadow-xl hover:shadow-2xl hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
      >
        {processingProgress > 0 ? 'Processing...' : 'Check Follow-Back'}
      </button>
    </form>
  );
};

export default PrivateAccountForm;

