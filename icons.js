const paths = {
  add: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
  family: '<path d="M20.8 5.8a4.7 4.7 0 0 0-6.7 0L12 7.9 9.9 5.8a4.7 4.7 0 0 0-6.7 6.7L12 21l8.8-8.5a4.7 4.7 0 0 0 0-6.7Z"/>',
  kitchen: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m13-18c-3 2-5 5-5 9h5m0-9v18"/>',
  lists: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 4V3h6v1M8 12l2 2 5-5m-7 9h7"/>',
  fitness: '<path d="M6 7v10m12-10v10M3 10v4m18-4v4M6 12h12"/>',
  external: '<path d="M13 5h6v6m0-6-8 8m6 0v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>',
  edit: '<path d="m13.5 6.5 4 4M5 19l4-.7L19 8.4a2.8 2.8 0 0 0-4-4L5.7 15z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  day: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16m-12 4h4"/>',
  week: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14m6-14v14"/>',
};

export const icon = (name) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + "</svg>";
