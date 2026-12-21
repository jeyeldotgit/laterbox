const icons = {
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
