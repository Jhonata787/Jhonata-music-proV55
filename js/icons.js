const P = {
  home: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>',
  library: '<path d="M4 4v16M9 4v16M14 5l5 14"/>',
  download: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  next: '<path d="M6 5v14l10-7zM18 5v14"/>',
  prev: '<path d="M18 5v14L8 12zM6 5v14"/>',
  shuffle: '<path d="M3 6h4l10 12h4m-3-3 3 3-3 3M3 18h4l3-3.5M14 9.500 17 6h4m-3-3 3 3-3 3"/>',
  repeat: '<path d="M4 11V8h14l-3-3m5 8v3H6l3 3"/>',
  heart: '<path d="M12 20 4 12.5C1 9 3.500 4 8 5c2 .4 3 1.800 4 3 1-1.200 2-2.600 4-3 4.500-1 7 4 4 7.500z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13"/>',
  queue: '<path d="M4 6h16M4 12h10M4 18h10m4-6v7"/>'
};

export const icon = (name, filled = false) =>
  `<svg viewBox="0 0 24 24" class="ic${filled ? ' filled' : ''}" aria-hidden="true">${P[name]}</svg>`;
