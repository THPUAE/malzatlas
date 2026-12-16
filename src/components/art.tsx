import HOP from '../assets/hop.svg';
// Eigene Illustrationen (frei verwendbar, für Malzatlas gezeichnet).
export function HopLogo({ size = 34 }: { size?: number }) {
  return <img src={HOP} width={Math.round(size * 0.81)} height={size} alt="" aria-hidden="true" className="hop" />;
}

/** Landschaft mit Brauerei, Hopfengärten, Bergen, Gerstenähren und Sonne; läuft nach links ins Cremeweiß aus. */
export function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 520 220" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="fadeL" x1="0" x2="1"><stop offset="0" stopColor="#FAF9F5" stopOpacity="1" /><stop offset=".45" stopColor="#FAF9F5" stopOpacity="0" /></linearGradient>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF4DA" /><stop offset="1" stopColor="#FAF9F5" /></linearGradient>
      </defs>
      <rect width="520" height="220" fill="url(#sky)" />
      <circle cx="452" cy="54" r="28" fill="#FFBF4B" />
      <g stroke="#FFBF4B" strokeWidth="2.4" strokeLinecap="round" opacity=".7">
        {Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <line key={i} x1={452 + Math.cos(a) * 36} y1={54 + Math.sin(a) * 36} x2={452 + Math.cos(a) * 45} y2={54 + Math.sin(a) * 45} />; })}
      </g>
      <path d="M150 150 L250 60 L300 105 L360 40 L440 120 L520 70 V220 H150z" fill="#C9D6C9" />
      <path d="M352 48 L360 40 L370 50 L362 52z M246 64 L250 60 L258 68z" fill="#FAF9F5" />
      <path d="M120 175 C220 135 320 150 520 120 V220 H120z" fill="#8FAE8A" />
      <g stroke="#123F33" strokeWidth="1.4" opacity=".75">
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={196 + i * 20} y1={134 - i * 1.5} x2={196 + i * 20} y2={180 - i * 2} />)}
        <line x1="196" y1="135" x2="356" y2="122" />
      </g>
      <g fill="#4E7A4C">
        {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx={206 + i * 20} cy={156 - i * 1.6} rx="6" ry="13" />)}
      </g>
      <g transform="translate(392 116)">
        <rect x="0" y="18" width="62" height="44" fill="#E8D8B5" stroke="#123F33" strokeWidth="1.6" />
        <path d="M-6 20 L31 0 L68 20z" fill="#B83936" stroke="#123F33" strokeWidth="1.6" />
        <rect x="46" y="-14" width="10" height="26" fill="#9C6B3F" stroke="#123F33" strokeWidth="1.4" />
        <rect x="22" y="38" width="14" height="24" fill="#123F33" />
        <rect x="6" y="28" width="10" height="9" fill="#FFBF4B" /><rect x="44" y="28" width="10" height="9" fill="#FFBF4B" />
      </g>
      <path d="M0 195 C160 170 340 190 520 170 V220 H0z" fill="#E7C46A" />
      <g stroke="#B8860B" strokeWidth="1.6" fill="#E9B949" strokeLinecap="round">
        {[170, 196, 300, 488, 508].map((x, i) => (
          <g key={i} transform={`translate(${x} ${200 - (i % 2) * 6})`}>
            <line x1="0" y1="20" x2="0" y2="-14" />
            {[-12, -6, 0, 6].map((y) => <g key={y}><ellipse cx="-3.5" cy={y} rx="3" ry="5" transform={`rotate(-25 -3.5 ${y})`} /><ellipse cx="3.5" cy={y} rx="3" ry="5" transform={`rotate(25 3.5 ${y})`} /></g>)}
          </g>
        ))}
      </g>
      <rect width="520" height="220" fill="url(#fadeL)" />
    </svg>
  );
}

export function PassStamp({ code, name, date }: { code: string; name: string; date?: string }) {
  const rot = ((code.charCodeAt(0) * 7 + code.charCodeAt(1) * 3) % 16) - 8;
  return (
    <div className="stamp" style={{ transform: `rotate(${rot}deg)` }} aria-label={`Passstempel ${name}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="3" /><circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" /></svg>
      <span className="stamp-code">{code}</span>
      <span className="stamp-name">{name}</span>
      {date && <span className="stamp-date">{date}</span>}
    </div>
  );
}
