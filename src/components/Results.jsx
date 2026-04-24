import React, { useState, useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { UserMinus, BarChart3, RefreshCw, Download, CheckCircle, Search, Copy, ExternalLink, ChevronDown, UserPlus, AlertTriangle, HelpCircle } from 'lucide-react';
import { Button } from './ui/button.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.jsx';
import { applySort } from '../lib/igData.js';
import { SORT_OPTIONS } from '../lib/sortOptions.js';
import { escapeCsvCell } from '../lib/utils.js';

const Results = ({ data, onReset }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [sort, setSort] = useState('');
  const [listType, setListType] = useState('notFollowingBack');

  // Select the active list based on toggle
  const selectedUsers = useMemo(() => {
    if (listType === 'notFollowingBack') {
      return data?.notFollowingBack || [];
    } else {
      return data?.youDontFollowBack || [];
    }
  }, [data, listType]);

  const searchQuery = useMemo(() => searchTerm.trim().toLowerCase(), [searchTerm]);

  const filteredUsers = useMemo(() => {
    if (!selectedUsers || selectedUsers.length === 0) return [];
    let users = selectedUsers;
    if (searchQuery) {
      users = users.filter((user) => user.value.includes(searchQuery));
    }
    return applySort(users, sort);
  }, [selectedUsers, searchQuery, sort]);

  const currentSortOption = SORT_OPTIONS.find(opt => opt.value === sort) || SORT_OPTIONS[0];

  const listScrollRef = useRef(null);
  const virtualizer = useVirtualizer({
    count: filteredUsers.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 81,
    overscan: 10,
    getItemKey: (index) => filteredUsers[index]?.value ?? index,
  });

  const activeListLabel = listType === 'notFollowingBack' ? 'Not Following Back' : "You Don't Follow Back";
  const activeCount = listType === 'notFollowingBack' ? (data?.total ?? 0) : (data?.youDontFollowBackTotal ?? 0);

  const generateFilename = (extension) => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 6);
    const listTypeName = listType === 'notFollowingBack' ? 'not-following-back' : 'you-dont-follow-back';
    return `instagram-${listTypeName}-${timestamp}-${random}.${extension}`;
  };

  const exportToJSON = () => {
    const jsonData = {
      total: filteredUsers.length,
      [listType === 'notFollowingBack' ? 'notFollowingBack' : 'youDontFollowBack']: filteredUsers,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generateFilename('json');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportToCSV = () => {
    const headers = ['Username', 'Profile URL', 'Timestamp'];
    const rows = filteredUsers.map(user => [
      user.value,
      user.href || `https://www.instagram.com/${user.value}/`,
      user.timestamp || ''
    ]);
    
    const csvContent = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((row) => row.map(escapeCsvCell).join(',')),
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generateFilename('csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  if (!data) return null;

  return (
    <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 overflow-hidden">
      {/* Statistics Header */}
      <div className="bg-gradient-to-br from-slate-800 via-slate-700 to-zinc-800 p-8 text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
          <h2 className="flex items-center gap-3 text-xl font-semibold">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <BarChart3 className="w-6 h-6" />
            </div>
            Analysis Complete
          </h2>
          <button
            onClick={onReset}
            className="flex items-center gap-2 bg-white/20 hover:bg-white/30 px-5 py-2.5 rounded-xl transition-all hover:scale-105"
          >
            <RefreshCw className="w-4 h-4" />
            New Analysis
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20">
            <p className="text-white/80 text-sm mb-1">Total Followers</p>
            <p className="text-white text-2xl font-semibold">{(data.followersCount ?? data.rawFollowersCount ?? 0).toLocaleString()}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20">
            <p className="text-white/80 text-sm mb-1">Total Following</p>
            <p className="text-white text-2xl font-semibold">{(data.followingCount ?? data.rawFollowingCount ?? 0).toLocaleString()}</p>
            {data.rawFollowingCount != null && (
              <p className="text-white/70 text-xs mt-1">
                {data.rawFollowingCount} in export
                {data.validationSummary?.unavailableCount > 0 &&
                  `, ${data.validationSummary.unavailableCount} removed / unavailable`}
                {data.validationSummary?.unknownCount > 0 && (
                  <>
                    {', '}
                    <span
                      title="Instagram may block some profile lookups (login wall, rate limits). Your in-app following total may differ by up to this many accounts."
                      className="underline decoration-dotted cursor-help"
                    >
                      {data.validationSummary.unknownCount} still uncertain
                    </span>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20">
            <p className="text-white/80 text-sm mb-1">Not Following Back</p>
            <p className="text-white text-2xl font-semibold">{(data.total || 0).toLocaleString()}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 border border-white/20">
            <p className="text-white/80 text-sm mb-1">You Don't Follow Back</p>
            <p className="text-white text-2xl font-semibold">{(data.youDontFollowBackTotal || 0).toLocaleString()}</p>
          </div>
        </div>

        {/* Validation summary - when verification ran and found discrepancies */}
        {data.validationSummary && (data.validationSummary.unavailableCount > 0 || data.validationSummary.unknownCount > 0) && (
          <div className="bg-white/5 rounded-xl p-4 border border-white/10">
            <p className="text-white/80 text-sm mb-2">
              Removed or broken profiles are excluded from the headline total and from follow-back lists. The server retries with different browsers and caches results; login walls and other uncertain lookups stay in the count—see “still uncertain” above.
            </p>
            <p className="text-white/70 text-xs">
              {data.validationSummary.unavailableCount > 0 && (
                <span>{data.validationSummary.unavailableCount} unavailable</span>
              )}
              {data.validationSummary.unavailableCount > 0 && data.validationSummary.unknownCount > 0 && ' · '}
              {data.validationSummary.unknownCount > 0 && (
                <span>{data.validationSummary.unknownCount} uncertain (could not verify)</span>
              )}
            </p>
          </div>
        )}
      </div>

      {/* List Section - tabs and controls always visible */}
      <div className="p-8">
        <div>
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center">
                {listType === 'notFollowingBack' ? (
                  <UserMinus className="w-5 h-5 text-slate-600" />
                ) : (
                  <UserPlus className="w-5 h-5 text-slate-600" />
                )}
              </div>
              <div>
                <h3 className="text-gray-900 font-semibold">{activeListLabel}</h3>
                <p className="text-gray-600 text-sm">
                  {activeCount.toLocaleString()} accounts
                  {searchTerm && ` (${filteredUsers.length} filtered)`}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={exportToJSON}
                className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl transition-all text-sm font-medium"
              >
                <Download className="w-4 h-4" />
                JSON
              </button>
              <button
                onClick={exportToCSV}
                className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white px-4 py-2 rounded-xl transition-all text-sm font-medium"
              >
                <Download className="w-4 h-4" />
                CSV
              </button>
            </div>
          </div>

          {/* List Type Toggle */}
          <div className="mb-6">
            <div className="inline-flex bg-slate-100 rounded-xl p-1">
              <button
                onClick={() => setListType('notFollowingBack')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  listType === 'notFollowingBack'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Not Following Back
              </button>
              <button
                onClick={() => setListType('youDontFollowBack')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  listType === 'youDontFollowBack'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                You Don't Follow Back
              </button>
            </div>
          </div>

          {/* Search Box and Sort */}
          <div className="flex gap-3 mb-6">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="w-5 h-5 text-gray-400" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search users..."
                className="search-input"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="min-w-[140px] justify-between h-[46px]">
                  <span className="flex items-center gap-2">
                    {currentSortOption.icon && <currentSortOption.icon size={16} className="opacity-60" />}
                    {currentSortOption.label}
                  </span>
                  <ChevronDown
                    className="-me-1 ms-2 opacity-60"
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Sort by</DropdownMenuLabel>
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

          <div
            ref={listScrollRef}
            className="max-h-[500px] overflow-y-auto rounded-xl border border-gray-200"
          >
            {filteredUsers.length > 0 ? (
              <div
                className="relative w-full border-b border-gray-100"
                style={{ height: `${virtualizer.getTotalSize()}px` }}
              >
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const user = filteredUsers[virtualRow.index];
                  return (
                    <div
                      key={virtualRow.key}
                      className="absolute left-0 top-0 flex w-full items-center justify-between gap-4 border-b border-gray-100 bg-white p-4 transition-all hover:bg-slate-50 group"
                      style={{
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl flex items-center justify-center text-white shadow-md group-hover:scale-110 transition-transform font-medium">
                          {user.value.charAt(0).toUpperCase()}
                        </div>
                        <a
                          href={user.href || `https://www.instagram.com/${user.value}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-gray-900 hover:text-emerald-500 transition-colors font-medium"
                        >
                          {user.value}
                        </a>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(user.value)}
                          className="p-2 text-gray-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-lg transition-all"
                          title="Copy username"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <a
                          href={user.href || `https://www.instagram.com/${user.value}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-gray-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-lg transition-all"
                          title="Open profile"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
            <div className="divide-y divide-gray-100">
              {searchTerm ? (
                <div className="p-8 text-center text-gray-500">
                  No users found matching your search.
                </div>
              ) : listType === 'notFollowingBack' ? (
                data.followingCount === 0 ? (
                  <div className="text-center py-12">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-slate-400 to-slate-500 rounded-3xl mb-4 shadow-lg">
                      <CheckCircle className="w-10 h-10 text-white" />
                    </div>
                    <h3 className="text-gray-900 text-xl font-semibold mb-2">You're not following anyone</h3>
                    <p className="text-gray-600">You have {data.followersCount?.toLocaleString() || 0} followers, but you're not following anyone back.</p>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-emerald-400 to-green-500 rounded-3xl mb-4 shadow-lg">
                      <CheckCircle className="w-10 h-10 text-white" />
                    </div>
                    <h3 className="text-gray-900 text-xl font-semibold mb-2">Perfect! Everyone follows you back!</h3>
                    <p className="text-gray-600">All the people you follow are also following you.</p>
                  </div>
                )
              ) : (
                <div className="text-center py-12">
                  <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-emerald-400 to-green-500 rounded-3xl mb-4 shadow-lg">
                    <CheckCircle className="w-10 h-10 text-white" />
                  </div>
                  <h3 className="text-gray-900 text-xl font-semibold mb-2">Perfect! You follow everyone back!</h3>
                  <p className="text-gray-600">You follow all of your followers back.</p>
                </div>
              )}
            </div>
            )}
          </div>

          {/* Uncertain / unavailable accounts - reviewable list */}
          {(data.unavailableAccounts?.length > 0 || data.unknownAccounts?.length > 0) && (
            <div className="mt-8 border border-gray-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 border-b border-gray-200">
                <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  Unavailable & uncertain accounts
                </h3>
                <p className="text-gray-600 text-sm mt-1">
                  Accounts that were excluded from the adjusted count (unavailable) or could not be verified (uncertain).
                </p>
              </div>
              <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
                {data.unavailableAccounts?.length > 0 && (
                  <div className="p-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      Unavailable ({data.unavailableAccounts.length})
                    </h4>
                    <ul className="space-y-1.5 text-sm">
                      {data.unavailableAccounts.map(({ username, reason }) => (
                        <li key={username} className="flex items-center justify-between gap-4 py-1">
                          <a
                            href={`https://www.instagram.com/${username}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-600 hover:underline"
                          >
                            {username}
                          </a>
                          <span className="text-gray-500 text-xs">{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {data.unknownAccounts?.length > 0 && (
                  <div className="p-4">
                    <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-slate-500" />
                      Uncertain ({data.unknownAccounts.length})
                    </h4>
                    <ul className="space-y-1.5 text-sm">
                      {data.unknownAccounts.map(({ username, reason }) => (
                        <li key={username} className="flex items-center justify-between gap-4 py-1">
                          <a
                            href={`https://www.instagram.com/${username}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-600 hover:underline"
                          >
                            {username}
                          </a>
                          <span className="text-gray-500 text-xs">{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Results;
