export function Monogram() {
  return (
    <svg viewBox="0 0 54 40" className="monogram" fill="currentColor" aria-hidden="true">
      <path d="M10 3h30l-5 8H25L10 37H1l15-26H5z" />
      <path d="M43 3h1l9 16-10.5 18H14l12.2-21h9.3L28 29h10l5.5-10L38 11z" />
      <path fill="var(--signal)" d="M10 3h10l-4.7 8H5z"/>
    </svg>
  );
}

const shapes = {
  keys: "M1 5H23V19H1ZM4 9H5M8 9H9M12 9H13M16 9H17M19 9H20M4 12H5M8 12H9M12 12H13M16 12H17M19 12H20M8 15H16",
  language: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2a16 16 0 0 0 0 20 16 16 0 0 0 0-20Z",
  mail: "M2 4.5H22V19.5H2ZM2 6L12 13.5L22 6",
  arrow: "M3 12H21M14 5L21 12L14 19",
  external: "M5 19 19 5M6 5h13v13",
  job: "M2 7H22V20H2ZM8 7V3H16V7M2 12L10 14H14L22 12M10 13H14V16H10Z",
  research: "M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22M7.5 4.5L16.5 9.5",
  drag: "M2 12H22M2 12L6 8M2 12L6 16M22 12L18 8M22 12L18 16M12 2V22M12 2L8 6M12 2L16 6M12 22L8 18M12 22L16 18",
};

export function Icon({ name }: {name: keyof typeof shapes}) {
  return (
    <svg className="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d={shapes[name]} />
    </svg>
  );
}

export function SectionTitle({id, en, cn, zh}: {id:string; en:string; cn:string; zh:boolean}) {
  return (
    <h2 className="section-title" id={id}>
      <span>{zh ? cn : en}</span>
      {zh && <small lang="en">{en}</small>}
    </h2>
  );
}
