// A graduated dial and two meshing wheels, under the projected 3D wireframe.
const hours = ["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"];
const spokes = Array.from({ length: 8 }, (_, i) => i * 45);
const quarters = [0, 90, 180, 270];

function Gear({ teeth, x, y }: { teeth: number; x: number; y: number }) {
  const r = teeth * 1.2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={teeth === 16 ? "pinion" : "wheel"} fill="url(#bronze)" stroke="#38231b" strokeWidth=".65">
        {Array.from({ length: teeth }, (_, i) => (
          <path key={i} transform={`rotate(${i * 360 / teeth})`} d={`M-2.6 -${r - 2}l.8 -3.7h3.6l.8 3.7Z`} />
        ))}
        <circle r={r - 1} fill="none" stroke="url(#bronze)" strokeWidth="4" />
        {spokes.map((a) => <rect key={a} width="2.8" height={r-1} x="-1.4" transform={`rotate(${a})`} />)}
        <circle r="5" /><circle r="2" fill="#392418" />
      </g>
    </g>
  );
}

export function Astrolabe() {
  return (
    <g transform="translate(240 167)" className="astrolabe">
      <defs>
        <linearGradient id="bronze" x1="0" x2=".75" y1="0" y2="1">
          <stop stopColor="#8a5122" />
          <stop offset=".18" stopColor="#f7d98e" />
          <stop offset=".29" stopColor="#a5733d" />
          <stop offset=".45" stopColor="#ffe9a9" />
          <stop offset=".62" stopColor="#89512c" />
          <stop offset=".85" stopColor="#efbd66" />
          <stop offset="1" stopColor="#653712" />
        </linearGradient>
        <radialGradient id="heavens" cx=".4" cy=".35" r=".72">
          <stop stopColor="#26505b" />
          <stop offset=".56" stopColor="#162a38" />
          <stop offset=".88" stopColor="#121820" />
          <stop offset="1" stopColor="#050a10" />
        </radialGradient>
        <radialGradient id="ruby" cx=".35" cy=".28" r=".7">
          <stop stopColor="#fff6bd" /><stop offset=".25" stopColor="#ffac59" />
          <stop offset=".55" stopColor="#b83624" /><stop offset="1" stopColor="#5e111d" />
        </radialGradient>
      </defs>
      <circle r="114" fill="#381e15" stroke="#efcd8d" strokeWidth=".7" />
      <circle r="110.5" fill="#20151b" stroke="url(#bronze)" strokeWidth="5" />
      <circle r="106.5" fill="none" stroke="#e9c481" strokeWidth="2.5" strokeDasharray=".7 2.02" />
      <circle r="104" fill="#291b1b" stroke="#b48041" strokeWidth=".8" />
      {hours.map((hour,i) => (
        <g transform={`rotate(${i * 30})`} key={hour}>
          <text textAnchor="middle" y="-93" fill="#ffdea3" fontFamily="Georgia,serif" fontSize="10">{hour}</text>
          <path d="M0 -101.6L1.5 -98L0 -93.6L-1.5 -98Z" fill="#d49851" transform="rotate(15)" />
        </g>
      ))}
      <circle r="90" fill="url(#heavens)" stroke="url(#bronze)" strokeWidth="3.2" />
      <circle r="85.5" fill="none" stroke="#c8a677" strokeWidth="3.7" strokeDasharray=".55 3.93" />
      <circle r="82" fill="none" stroke="#b9955f" strokeWidth=".8" />
      {Array.from({ length: 86 }, (_, i) => (
        <circle key={i} cx={((i * 19) % 79) + 1} cy="0" r={i % 5 === 0 ? ".96" : ".48"}
          transform={`rotate(${(i * 137.508).toFixed(2)})`} fill="#fff3b6" opacity=".8" />
      ))}
      <g fill="none" stroke="#cfa265" strokeWidth=".85">
        <ellipse rx="80" ry="29" transform="rotate(-37)"/>
        <ellipse rx="80" ry="29" transform="rotate(53)"/>
        <circle r="58" strokeDasharray="2 3" opacity=".65" />
      </g>
      <g opacity=".92">
        <Gear teeth={24} x={32} y={38} />
        <Gear teeth={16} x={-16} y={38} />
      </g>
      <g transform="rotate(19)">
        <circle r="26" fill="#141f26" stroke="#dbb772" />
        <circle r="22" fill="none" stroke="#cf9b53" strokeWidth="2" strokeDasharray=".6 2.28" />
        {quarters.map((angle) => (
          <g transform={`rotate(${angle})`} key={angle} stroke="#f8db8b" strokeWidth=".7">
            <path d="M0 -33L-3.8 -5L0 0L3.8 -5Z" transform="rotate(45)" fill="#8c5028" />
            <path d="M0 -55L-5.5 -5.5L0 0L5.5 -5.5Z" fill="#71462c" />
            <path d="M0 -55L-5.5 -5.5L0 0Z" fill="#ffe0a0" />
          </g>
        ))}
        <circle r="7" fill="url(#ruby)" stroke="#edcb7c" strokeWidth="1.5" />
      </g>
    </g>
  );
}
