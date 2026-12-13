import { useEffect, useState, type CSSProperties } from "react";
import { useI18n } from "../i18n";

const craters = [
  [103, 177, 65, 17], [183, 125, 27, 7], [231, 203, 16, 5],
  [319, 106, 52, 11], [352, 155, 18, 5], [392, 61, 13, 3],
  [439, 194, 67, 14], [486, 90, 21, 4], [529, 140, 11, 2.5],
  [710, 172, 34, 7], [783, 62, 26, 4.5], [818, 117, 49, 10],
  [878, 89, 10, 2.5], [924, 179, 23, 6], [982, 132, 59, 14],
  [1048, 189, 14, 4], [1137, 199, 47, 11],
];

function MoonSurface() {
  return (
    <svg className="moon-surface" viewBox="0 0 1200 260" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="lunar-light" cx=".5" cy="0" r=".74">
          <stop stopColor="#fffce1" />
          <stop offset=".36" stopColor="#ffedc6" />
          <stop offset=".69" stopColor="#f1cdb4" />
          <stop offset="1" stopColor="#c2aeca" />
        </radialGradient>
        <linearGradient id="crater" x2="0" y2="1">
          <stop stopColor="#b77d86" stopOpacity=".55" />
          <stop offset=".36" stopColor="#d29b93" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffe6bd" stopOpacity=".5" />
        </linearGradient>
        <path id="horizon" d="M-4 234Q112 11 600 11T1204 234V265H-4Z" />
        <clipPath id="lunar-edge"><use href="#horizon" /></clipPath>
        <pattern id="sand" width="133" height="61" patternUnits="userSpaceOnUse">
          <path fill="#a76a80" opacity=".18" d="M6 18q3-4 7 0Zm72 20q5-6 10-1Zm27-26q2-3 4 0ZM29 47q1-2 3 0Z"/>
          <path stroke="#fff9dc" strokeWidth="1.8" strokeLinecap="round" opacity=".68" d="M59 20h2m51 37h7M33 34h1"/>
        </pattern>
      </defs>
      <use href="#horizon" fill="url(#lunar-light)" stroke="#fffbd7" strokeWidth="5"/>
      <g clipPath="url(#lunar-edge)">
        <path fill="#c88c9a" opacity=".12" d="M0 193Q109 82 313 55T599 17Q390 32 343 54T175 136Q314 107 378 129T647 140Q353 142 227 188T0 244ZM1200 173Q952 22 702 29Q896 43 993 98T1150 193Q943 135 793 185Q1000 170 1200 252Z"/>
        <path fill="#ffefc5" opacity=".64" d="M111 204Q152 174 298 144Q181 175 137 209ZM642 73Q827 62 933 113Q794 70 642 73Z"/>
        <rect width="1200" height="260" fill="url(#sand)" />
        {craters.map(([x, y, rx, ry]) => (
          <g key={x} transform={`translate(${x} ${y}) rotate(${(x - 600) * .042})`}>
            <ellipse rx={rx} ry={ry} cy="2.6" fill="#fff9db" opacity=".64"/>
            <ellipse rx={rx} ry={ry} fill="url(#crater)"/>
            <ellipse rx={rx * .68} ry={ry * .6} cy={ry * .2} fill="#e2ae9f" opacity=".26"/>
          </g>
        ))}
      </g>
    </svg>
  );
}

function Cat({ gaze, onPet }: { gaze: number; onPet: () => void }) {
  const { t } = useI18n();
  const [pet, setPet] = useState(false);
  const [sleepy, setSleepy] = useState(false);
  useEffect(() => {
    let timer: number;
    function wake() {
      setSleepy(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => setSleepy(true), 50000);
    }
    wake();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);
  useEffect(() => {
    if (!pet) return;
    const timer = window.setTimeout(() => setPet(false), 1700);
    return () => clearTimeout(timer);
  }, [pet]);

  return (
    <button className={`cat${pet ? " purring" : ""}${sleepy && !gaze ? " sleepy" : ""}`} aria-label={t("sky.cat")}
      onClick={() => { setPet(true); onPet(); }}>
      <svg viewBox="0 0 230 186" aria-hidden="true">
        <defs>
          <radialGradient id="fur" cx=".5" cy=".6" r=".61">
            <stop stopColor="#0a1026" />
            <stop offset=".68" stopColor="#151830" />
            <stop offset=".91" stopColor="#343052" />
            <stop offset="1" stopColor="#866077" />
          </radialGradient>
          <linearGradient id="scarf" x2=".35" y2="1">
            <stop stopColor="#ffb16d" /><stop offset=".42" stopColor="#ff7350" /><stop offset="1" stopColor="#d63c48" />
          </linearGradient>
          <radialGradient id="cat-shadow">
            <stop stopColor="#865464" stopOpacity=".65" /><stop offset="1" stopColor="#b87a75" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="126" cy="167" rx="93" ry="10" fill="url(#cat-shadow)"/>
        <path className="tail" d="M130 158C155 155 164 169 185 158S198 122 181 128Q169 134 174 142"
          stroke="#171931" strokeWidth="14" fill="none" strokeLinecap="round" />
        <g className="rest"><g className="breath">
          <path fill="url(#fur)" stroke="#ffc677" strokeWidth=".9" d="M93 91C92 118 66 135 78 157Q84 169 114 168Q155 169 150 142C147 127 132 114 133 92Z"/>
          <path fill="#292642" d="M86 128Q69 144 86 163Q76 143 91 137L87 137Z"/>
          <g className="gaze" style={{ transform: `rotate(${gaze * 13}deg)` }}>
            <g className="cat-head">
              <path className="ear" fill="#22213d" stroke="#ffce8f" d="M60 60Q51 34 58 11Q60 5 92 29Z"/>
              <path fill="#262341" stroke="#ffce8f" d="M165 60Q175 32 168 11Q165 6 133 29Z"/>
              <path d="M65 74Q41 69 25 78M65 80Q43 81 32 90M160 74Q185 69 201 78M160 80Q182 81 194 90" fill="none" stroke="#24203d" strokeWidth="1.8" strokeLinecap="round"/>
              <path fill="url(#fur)" d="M57 66C57 34 76 23 112 23Q173 22 169 69Q167 105 112 105Q59 104 57 66"/>
              <path fill="#ffcf93" opacity=".84" d="M59 56Q56 24 60 12L65 16Q60 22 59 56M166 16Q169 38 166 52L165 24L161 20ZM58 70Q61 94 92 100Q65 93 58 70"/>
              <g className="peek">
                <path fill="#ffdd97" d="M72 72Q77 60 85 71Q77 66 72 72M108 71Q115 59 121 72Q115 66 108 71"/>
                <path d="M90 78Q93 84 96 78Q99 84 102 78" stroke="#ffdd97" strokeWidth="1.8" fill="none"/>
              </g>
            </g>
          </g>
          <g className="ribbon">
            <path fill="#c73d4c" d="M92 104C68 111 72 142 32 134L43 129L37 119C65 133 67 97 92 104" />
            <path fill="url(#scarf)" d="M94 99C62 93 60 119 8 105L19 118L6 123C51 140 67 105 94 109Z"/>
            <path fill="none" stroke="#ffca7b" strokeWidth="1.6" d="M23 109L30 126M29 110L36 126" />
          </g>
          <path fill="url(#scarf)" d="M85 96Q111 102 141 96Q149 100 141 110Q112 119 82 110Q76 101 85 96"/>
          <path fill="#ffec9e" d="M112 100L114 104L119 105L115 108L116 113L112 110L108 113L109 108L105 105L110 104Z"/>
        </g></g>
      </svg>
    </button>
  );
}

export function Moon({
  gaze,
  parallax,
  onPet,
}: {
  gaze: number;
  parallax?: { x: number; y: number; sink: number };
  onPet: () => void;
}) {
  const sink = parallax?.sink ?? 0;
  const style = parallax
    ? ({
        "--moon-x": `${parallax.x.toFixed(1)}px`,
        "--moon-y": `${parallax.y.toFixed(1)}px`,
        "--moon-sink": sink.toFixed(3),
      } as CSSProperties)
    : undefined;
  return (
    <div className={`moon${sink > 0.6 ? " sunken" : ""}`} style={style}>
      <MoonSurface />
      <Cat gaze={gaze} onPet={onPet} />
    </div>
  );
}
