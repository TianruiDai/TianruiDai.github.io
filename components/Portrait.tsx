import Image from "next/image";
import { profile } from "@/data/profile";

// Static drafting guides sit behind the cutout, so the face stays clear at all sizes.
function Plot() {
  return (
    <svg aria-hidden="true" className="portrait-plot" viewBox="0 0 700 640" fill="none">
      <defs>
        <pattern id="screen" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 1h1v1H1z" fill="currentColor" opacity=".42" />
        </pattern>
        <pattern id="hatch" width="7" height="7" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
          <path d="M0 0v7" stroke="currentColor" strokeWidth="1.5" opacity=".28" />
        </pattern>
        <g id="cross" stroke="currentColor" strokeWidth="1.4">
          <path d="M-5 0H5M0-5V5"/>
        </g>
      </defs>
      <path d="M72 158h150v150H72zM458 420h162v132H458z" fill="url(#screen)" />
      <path d="M92 476 322 78h112L204 476zM455 587l170-295v76L499 587z" fill="url(#hatch)"/>
      <circle cx="357" cy="334" r="232" fill="var(--disc)" />
      <path d="M103 462 335 60H382L150 462zM508 415 617 226l17 0-109 189z" fill="var(--signal)"/>
      <g stroke="currentColor" strokeWidth=".8">
        <circle cx="357" cy="334" r="265" opacity=".34"/>
        <circle cx="357" cy="334" r="248" strokeDasharray="1 5" opacity=".65"/>
        <path d="M51 334H672M126 0V560M589 101V520M54 101H668M74 565H692M0 585 315 40M663 54 340 615" opacity=".16"/>
        <path d="M92 335a265 265 0 0 1 47-151M532 135a265 265 0 0 1 75 111" strokeWidth="2"/>
        <path d="M526 131h50l27-28h58M50 398h76l73-73h76"/>
      </g>
      {[0, 1, 2, 3].map((index) => (
        <g key={index} stroke="currentColor" transform={`rotate(${index * 90} 357 334)`}>
          {Array.from({length: 13}, (_, i) => (
            <path key={i} transform={`rotate(${i * 1.5 - 9} 357 334)`} d={i % 6 === 0 ? "M357 55v21" : "M357 60v6"}/>
          ))}
        </g>
      ))}
      <use href="#cross" x="126" y="101"/><use href="#cross" x="589" y="101"/>
      <use href="#cross" x="589" y="565"/><use href="#cross" x="126" y="565"/>
      <path fill="currentColor" d="M44 395h7v7h-7zM657 100h6v6h-6zM586 331h6v6h-6z"/>
      <circle cx="154" cy="162" r="5.5" stroke="currentColor" strokeWidth="1.2" fill="var(--signal)"/>
      <circle cx="600" cy="228" r="6" fill="currentColor"/>
    </svg>
  );
}

export function Portrait({ zh }: {zh: boolean}) {
  return (
    <div className="portrait">
      <Plot />
      <Image className="hero-image" alt={zh ? "戴天瑞的插画肖像" : "Illustrated portrait of Tianrui Dai"}
        src={profile.photo} width={1122} height={1402} unoptimized loading="eager" fetchPriority="high" />
      <div className="portrait-axis" aria-hidden="true">
        <i className="bars"/>TD – 1998 <span/><span className="field-label">APPLIED MATHEMATICS</span>
      </div>
      <a className="portrait-full" href={profile.photo} target="_blank" rel="noopener noreferrer"
        aria-label={zh ? "打开完整立绘" : "Open full portrait"} title={zh ? "打开完整立绘" : "Open full portrait"}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M3 10V3H10M14 3H21V10M21 14V21H14M10 21H3V14M9 12H15M12 9V15"/>
        </svg>
      </a>
    </div>
  );
}
