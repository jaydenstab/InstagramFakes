import { ArrowDownAZ, ArrowUpZA, Clock, History } from 'lucide-react';

export const SORT_OPTIONS = [
  { value: '', label: 'Default', icon: null },
  { value: 'asc', label: 'A → Z', icon: ArrowDownAZ },
  { value: 'desc', label: 'Z → A', icon: ArrowUpZA },
  { value: 'earliest', label: 'Earliest', icon: History },
  { value: 'latest', label: 'Latest', icon: Clock },
];
