export interface SourceTagColorStyle {
  badgeClass: string;
  chipClass: string;
  chipActiveClass: string;
  dotClass: string;
  iconClass: string;
}

const SOURCE_TAG_PALETTE: SourceTagColorStyle[] = [
  {
    badgeClass: 'border-indigo-200 bg-indigo-100/90 text-indigo-950',
    chipClass:
      'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100',
    chipActiveClass:
      'border-indigo-800 bg-indigo-700 text-white shadow-xs ring-2 ring-indigo-900/15',
    dotClass: 'bg-indigo-600',
    iconClass: 'text-indigo-700',
  },
  {
    badgeClass: 'border-emerald-200 bg-emerald-100/90 text-emerald-950',
    chipClass:
      'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
    chipActiveClass:
      'border-emerald-800 bg-emerald-700 text-white shadow-xs ring-2 ring-emerald-900/15',
    dotClass: 'bg-emerald-600',
    iconClass: 'text-emerald-700',
  },
  {
    badgeClass: 'border-amber-300 bg-amber-100/90 text-amber-950',
    chipClass:
      'border-amber-300/80 bg-amber-50 text-amber-950 hover:bg-amber-100',
    chipActiveClass:
      'border-amber-700 bg-amber-600 text-white shadow-xs ring-2 ring-amber-900/15',
    dotClass: 'bg-amber-500',
    iconClass: 'text-amber-800',
  },
  {
    badgeClass: 'border-sky-200 bg-sky-100/90 text-sky-950',
    chipClass: 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100',
    chipActiveClass:
      'border-sky-800 bg-sky-700 text-white shadow-xs ring-2 ring-sky-900/15',
    dotClass: 'bg-sky-600',
    iconClass: 'text-sky-700',
  },
  {
    badgeClass: 'border-purple-200 bg-purple-100/90 text-purple-950',
    chipClass:
      'border-purple-200 bg-purple-50 text-purple-900 hover:bg-purple-100',
    chipActiveClass:
      'border-purple-800 bg-purple-700 text-white shadow-xs ring-2 ring-purple-900/15',
    dotClass: 'bg-purple-600',
    iconClass: 'text-purple-700',
  },
  {
    badgeClass: 'border-teal-200 bg-teal-100/90 text-teal-950',
    chipClass: 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100',
    chipActiveClass:
      'border-teal-800 bg-teal-700 text-white shadow-xs ring-2 ring-teal-900/15',
    dotClass: 'bg-teal-600',
    iconClass: 'text-teal-700',
  },
  {
    badgeClass: 'border-rose-200 bg-rose-100/90 text-rose-950',
    chipClass: 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100',
    chipActiveClass:
      'border-rose-800 bg-rose-700 text-white shadow-xs ring-2 ring-rose-900/15',
    dotClass: 'bg-rose-600',
    iconClass: 'text-rose-700',
  },
  {
    badgeClass: 'border-slate-300 bg-slate-200/80 text-slate-900',
    chipClass:
      'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200/80',
    chipActiveClass:
      'border-slate-900 bg-slate-800 text-white shadow-xs ring-2 ring-slate-900/15',
    dotClass: 'bg-slate-600',
    iconClass: 'text-slate-700',
  },
];

function hashStringFNV1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getSourceTagColor(tag: string): SourceTagColorStyle {
  const normalized = tag.trim().toLowerCase();
  if (!normalized) {
    return SOURCE_TAG_PALETTE[SOURCE_TAG_PALETTE.length - 1];
  }
  const index = hashStringFNV1a(normalized) % SOURCE_TAG_PALETTE.length;
  return SOURCE_TAG_PALETTE[index];
}
