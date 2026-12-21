/** The same cut brass details recur on the bookplate, binding and page headings. */
export function BookMark() {
  return (
    <svg viewBox="0 0 56 52" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 32V18Q20 15 28 24Q36 15 48 18V33M28 25V46M4 23V42Q17 38 28 47Q39 38 52 42V23L48 24M8 20V38Q19 36 28 44Q37 36 48 38V20" />
      <path d="M16 17a13 13 0 0 1 24 0M11 15a18 18 0 0 1 34 0M12 24q7-1 12 4M12 28q7-1 12 4M12 32q7-1 12 4M44 24q-7-1-12 4M44 28q-7-1-12 4M44 32q-7-1-12 4" strokeWidth=".85" />
      <path d="M28 1L30 12L36 14L30 16L28 22L26 16L20 14L26 12Z" fill="currentColor" stroke="none" />
      <path d="M2 37H0M56 37H54M28 44L31 47L28 50L25 47Z" />
    </svg>
  );
}

export function Flourish() {
  return (
    <svg className="flourish" viewBox="0 0 150 24" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
      {[false, true].map((flip) => (
        <g key={Number(flip)} transform={flip ? "translate(150 0) scale(-1 1)" : undefined}>
          <path d="M2 12H36C48 12 47 4 55 4C60 4 60 10 56 10C53 10 54 7 55 7M29 12C45 12 48 20 58 20C66 20 66 13 61 13C58 13 57 17 60 17M38 12H48Q61 12 69 7L68 12L69 17Q65 14 62 14" />
          <path d="M1 12L6 10L11 12L6 14ZM34 12Q37 6 47 6Q43 11 34 12ZM15 12Q23 11 26 8L24 12L26 16Q23 13 15 12" stroke="none" fill="currentColor" />
        </g>
      ))}
      <path d="M75 1Q76 10 82 12Q76 13 75 23Q74 13 68 12Q74 10 75 1Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Corners() {
  return (
    <div className="corners" aria-hidden="true">
      {[0, 1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 84 84" fill="none" stroke="currentColor" strokeWidth="1.3">
          <path d="M2 76V24L6 20V6H20L24 2H76M7 50V36C7 22 22 7 36 7H50M12 12H24L12 24Z" />
          <path d="M3 3L25 25M38 9Q26 11 23 24Q30 19 36 20C41 21 39 27 36 25M9 38Q11 26 24 23Q19 30 20 36C21 41 27 39 25 36" />
          <path d="M24 24Q37 24 38 38Q24 37 24 24M29 12Q47 3 58 10Q49 7 42 12T29 12M12 29Q3 47 10 58Q7 49 12 42T12 29" fill="currentColor" stroke="none" />
          <path d="M1 66L4 61L7 66L4 71ZM66 1L61 4L66 7L71 4Z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}

type SymbolName = "pen" | "case" | "book" | "keys" | "compass" | "mail" | "arrow" | "cap";
export function Engraving({ name }: { name: SymbolName }) {
  const strokes = {
    pen: "M3 21 17 7M6 18C5 11 10 5 22 2Q21 9 18 12L13 13L15 15Q13 18 6 18Z",
    case: "M2 7H22V20H2ZM8 7V4H16V7M2 10L10 14H14L22 10M11 12H13V15H11Z",
    book: "M2 4Q7 3 12 7Q17 3 22 4V18Q17 17 12 21Q7 17 2 18ZM12 7V21M5 8L9 9M5 12L9 13M19 8L15 9M19 12L15 13",
    keys: "M1 6H23V19H1ZM4 10H5M8 10H9M12 10H13M16 10H17M20 10H20.2M4 13H5M8 13H9M12 13H13M16 13H17M20 13H20.2M8 16H16",
    compass: "M12 4a9 9 0 1 0 .1 0ZM12 4a1.6 1.6 0 1 0-.1 0ZM7 18L10 11L17 8L14 15ZM10 11L14 15",
    mail: "M2 5H22V19H2ZM2 6L12 14L22 6M2 18L9 12M22 18L15 12",
    arrow: "M4 12H20M14 6L20 12L14 18",
    cap: "M1 9L12 4L23 9L12 14ZM5 11V17Q12 21 19 17V11M22 10V17",
  };
  return (
    <svg aria-hidden="true" className="engraving" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
      <path d={strokes[name]} />
    </svg>
  );
}
