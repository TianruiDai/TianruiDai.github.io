import type { Body } from "./types";

const paths={
  back:"M20 12H4M11 5L4 12L11 19", home:"M3 10L12 3L21 10V20H15V14H9V20H3Z",
  menu:"M4 11.95H4.1V12.05H4ZM12 11.95H12.1V12.05H12ZM20 11.95H20.1V12.05H20Z",
  undo:"M4 9H14C22 9 22 19 14 19H10M9 4L4 9L9 14",
  camera:"M3 6H15V18H3ZM15 10L21 7V17L15 14",
  target:"M4 12A8 8 0 1 0 20 12A8 8 0 1 0 4 12M2 12H6M18 12H22M12 2V6M12 18V22M11 12A1 1 0 1 0 13 12A1 1 0 1 0 11 12",
  backend:"M3 4H21V10H3ZM3 14H21V20H3ZM6 7H7M6 17H7",
  route:"M5 13A3 3 0 1 0 5 19A3 3 0 1 0 5 13M19 5A3 3 0 1 0 19 11A3 3 0 1 0 19 5M8 16H14Q17 16 17 13M16 8H10Q7 8 7 11",
  chair:"M6 12V5Q6 3 8 3H16Q18 3 18 5V12M4 12H20V16H4ZM6 16V21M18 16V21",
  plan:"M3 3H21V21H3ZM3 13H11V3M15 13H21",
  shrinkPanel:"M4 4H20V20H4ZM14 4V20",
  flag:"M5 21V4Q9 2 13 4T21 4V14Q17 16 13 14T5 14",
  spark:"M12 2V6M12 18V22M2 12H6M18 12H22M5 5L7.5 7.5M16.5 16.5L19 19M5 19L7.5 16.5M16.5 7.5L19 5",
  minus:"M5 12H19",

  play:"M6 4L20 12L6 20Z",pause:"M7 5V19M17 5V19",step:"M4 5L15 12L4 19ZM19 5V19",
  plus:"M12 4V20M4 12H20",close:"M5 5L19 19M19 5L5 19",reset:"M4 10A8 8 0 1 1 6 17M4 4V10H10",
  upload:"M4 15V20H20V15M12 15V3M7 8L12 3L17 8",
  save:"M4 15V20H20V15M12 3V15M7 10L12 15L17 10",
  fit:"M3 9V4H8M16 4H21V9M21 15V20H16M8 20H3V15M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12",
  grid:"M3 4H21V20H3ZM9 4V20M15 4V20M3 12H21",
  copy:"M9 9H20V21H9ZM15 6V3H4V15H6",
  trash:"M3 6H21M6 6L7 21H17L18 6M9 6V3H15V6M10.5 10V17M13.5 10V17",
  chevron:"M6 9L12 15L18 9",box:"M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22",
  sphere:"M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12M2 12C2 17 22 17 22 12M12 2C5 2 5 22 12 22",
  scene:"M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17",
  lock:"M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17",
  settings:"M3 6H7M12 6H21M7 4H12V8H7ZM3 17H13M18 17H21M13 15H18V19H13Z",
  earth:"M2 12A10 10 0 1 1 22 12A10 10 0 1 1 2 12M2 12H22M12 2C5 6 5 18 12 22C19 18 19 6 12 2",
  code:"M8 6L2 12L8 18M16 6L22 12L16 18M14 3L10 21",
  expand:"M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
  shrink:"M9 4V9H4M20 9H15V4M15 20V15H20M4 15H9V20",
  check:"M4 12L10 18L20 6", arrow:"M4 12H20M14 6L20 12L14 18",
  info:"M2 12A10 10 0 1 1 22 12A10 10 0 1 1 2 12M12 11V17M12 7V7.3",
};
export type SymbolName=keyof typeof paths;
export function Glyph({n}:{n:SymbolName}){
  return <svg width="20" height="20" viewBox="0 0 24 24" fill={n==="play"?"currentColor":"none"} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={n==="pause"?4:n==="menu"?3.1:1.76} aria-hidden="true"><path d={paths[n]}/></svg>;
}

export function Swatch({item:b}:{item:Pick<Body,"shape"|"color"|"kind">}){
  return <span className="ps-swatch" style={{color:b.color}}>
    {b.shape==="box"?<svg viewBox="0 0 32 32" aria-hidden="true">
      <path fill="currentColor" d="M2 8L16 1L30 8V24L16 31L2 24Z"/>
      <path fill="#fff" opacity=".3" d="M2 8L16 1L30 8L16 15Z"/>
      <path fill="#131d37" opacity=".2" d="M16 15L30 8V24L16 31Z"/>
      {b.kind==="soft"&&<path d="M2 16L16 23L30 16M9 27V11L23 4M23 27V11L9 4" stroke="#1d2224" opacity=".42" fill="none"/>}
    </svg>:<i>{b.kind==="soft"&&<svg viewBox="0 0 30 30" fill="none" stroke="#15323f" opacity=".46" aria-hidden="true"><ellipse cx="15" cy="15" rx="7.5" ry="14.5"/><ellipse cx="15" cy="15" rx="14.5" ry="7"/><path d="M1 12Q15 23 29 12"/></svg>}</i>}
  </span>;
}
