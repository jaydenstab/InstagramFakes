import React from 'react';

export function SkeletonRows({ count = 4 }) {
  return (
    <div className="space-y-2 mt-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-bar h-10 rounded-lg" />
      ))}
    </div>
  );
}
