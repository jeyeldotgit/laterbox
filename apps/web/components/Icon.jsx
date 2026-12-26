const icons = {
  pin: 'm14 3 7 7-3 1-4 5v4L4 10h4l5-4 1-3ZM9 15l-6 6',
  bell: 'M6 9a6 6 0 0 1 12 0c0 5 2 5 2 8H4c0-3 2-3 2-8Zm4 11q2 3 4 0',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  start: 'M6 3L21 12 6 21Z',
  pause: 'M6 4h4v16H6ZM14 4h4v16h-4Z',
  send: 'M12 20V4m-7 7 7-7 7 7',
  down: 'm6 9 6 6 6-6',
  attach:'M20 11 11 20a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 1 1-3-3l8-8',
  pdf:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h4',
  voice:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  image: 'M3 4h18v16H3ZM3 16l5-5 4 4 3-3 6 6M15 8h.1',
  checklist: 'm3 5 2 2 3-4M12 6h9M3 12l2 2 3-4m4 3h9M3 19l2 2 3-4m4 3h9',
  more: 'M5 12h.2M12 12h.2M19 12h.2',
  tag: 'M3 3h9l10 10-9 9L3 12Zm5 5h.2',
  settings:
    'M9 3h6l1 3 3-1 3 5-2 2 2 2-3 5-3-1-1 3H9l-1-3-3 1-3-5 2-2-2-2 3-5 3 1Zm6 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  logout: 'M10 3H3v18h7m-1-9h13m-5-5 5 5-5 5',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0Z',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  download: 'M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5',
  browser: 'M2 4h20v16H2Zm0 5h20M6 6.5h.1m3 0h.1',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12Z',

  palette: 'M12 2a10 10 0 1 0 0 20c5 0-1-7 5-7 8 0 6-13-5-13ZM7 9h.5M11 6h.5M16 8h.5M6 14h.5',
  food: 'M3 3v6q0 5 8 0V3M7 3v18M20 21V3q-6 1-5 11h5',
  travel: 'm3 9 7 1 7-7q5-3 4 2l-7 8 2 7-3 1-4-6-5-3Z',
  bag: 'M4 8h16l1 13H3ZM8 10V6a4 4 0 0 1 8 0v4',
  work: 'M3 7h18v14H3ZM9 7V3h6v4M3 12q9 4 18 0M12 14v2',
  link: 'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  plus: 'M12 4v16M4 12h16',
  arrow: 'M5 19 19 5M7 5h12v12',
  check: 'm3 12 6 6L21 6',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  box: 'M3 6 12 2l9 4-9 4ZM3 6v12l9 4 9-4V6M12 10v12',
  star: 'm12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z',
  archive: 'M2 4h20v5H2ZM4 9v12h16V9m-11 4h6',
  restore: 'M3 11a9 9 0 1 1 1 6M3 4v7h7',
  folder: 'M2 5h8l2 3h10v12H2Z',
  heart: 'M12 21 3 12C-2 5 7-1 12 6c5-7 14-1 9 6Z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  music: 'M9 18V6l12-3v12M9 18a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0m12-3a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  play: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Zm6 4 6 4-6 4Z',
  bolt: 'M14 1 3 14h8l-1 9 11-13h-8Z',
  code: 'm7 6-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
  dice: 'M4 5 17 2q2 0 2 2l3 13q0 2-2 2L7 22q-2 0-2-2L2 7q0-2 2-2ZM7 8h.6M12 12h.6M16 16h.6M15 6h.6M9 18h.6',
  close: 'M5 5l14 14M5 19 19 5',
  edit: 'M3 21l1-6L17 2l5 5L9 20Zm11-16 5 5',
  panel: 'M2 4h20v16H2Zm7 0v16',
  note: 'M4 3h16v12l-6 6H4Zm10 18v-6h6M8 8h8m-8 4h5',
  sort: 'M4 7h16M4 12h11M4 17h6',
}
export default function Icon({ name, fill = 'none' }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill={fill}
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
