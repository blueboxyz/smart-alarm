// Original mascot ("Spark"): a warm orange starburst with a face. Plus generated opponent avatars.
function burst(cx, cy, rOut, rIn, n) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 ? rIn : rOut;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}
const FACES = {
  neutral: { eyes: 'dot', mouth: 'M42 62 Q50 67 58 62' },
  happy:   { eyes: 'arc', mouth: 'M40 60 Q50 72 60 60' },
  think:   { eyes: 'side', mouth: 'M44 64 L56 62', brow: true },
  smug:    { eyes: 'half', mouth: 'M40 62 Q52 70 62 58' },
  shock:   { eyes: 'big', mouth: 'M50 60 m-4 0 a4 5 0 1 0 8 0 a4 5 0 1 0 -8 0' },
  sad:     { eyes: 'dot', mouth: 'M42 67 Q50 60 58 67', tear: true },
  wink:    { eyes: 'wink', mouth: 'M41 61 Q50 70 59 61' },
  cool:    { eyes: 'shades', mouth: 'M43 63 Q50 67 57 63' },
  fire:    { eyes: 'angry', mouth: 'M41 64 Q50 60 59 64' },
};
function eyes(kind) {
  const k = '#2b1810';
  switch (kind) {
    case 'arc': return `<path d="M33 46 Q38 39 43 46 M57 46 Q62 39 67 46" stroke="${k}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    case 'side': return `<ellipse cx="38" cy="46" rx="4" ry="5.5" fill="${k}"/><ellipse cx="62" cy="46" rx="4" ry="5.5" fill="${k}"/><circle cx="40" cy="44" r="1.6" fill="#fff"/><circle cx="64" cy="44" r="1.6" fill="#fff"/>`;
    case 'half': return `<path d="M33 47 H43 V47 A5 5 0 0 1 33 47Z M57 47 H67 A5 5 0 0 1 57 47Z" fill="${k}"/><path d="M31 44 H45 M55 44 H69" stroke="${k}" stroke-width="3" stroke-linecap="round"/>`;
    case 'big': return `<circle cx="38" cy="46" r="7" fill="#fff"/><circle cx="62" cy="46" r="7" fill="#fff"/><circle cx="38" cy="46" r="3" fill="${k}"/><circle cx="62" cy="46" r="3" fill="${k}"/>`;
    case 'wink': return `<ellipse cx="38" cy="46" rx="4" ry="5.5" fill="${k}"/><path d="M57 47 Q62 41 67 47" stroke="${k}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    case 'shades': return `<rect x="29" y="40" width="19" height="11" rx="4" fill="${k}"/><rect x="52" y="40" width="19" height="11" rx="4" fill="${k}"/><path d="M48 44 H52" stroke="${k}" stroke-width="3"/><path d="M32 43 L37 43" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>`;
    case 'angry': return `<ellipse cx="38" cy="47" rx="4" ry="5" fill="${k}"/><ellipse cx="62" cy="47" rx="4" ry="5" fill="${k}"/><path d="M31 38 L45 43 M69 38 L55 43" stroke="${k}" stroke-width="3.5" stroke-linecap="round"/>`;
    default: return `<ellipse cx="38" cy="46" rx="4" ry="5.5" fill="${k}"/><ellipse cx="62" cy="46" rx="4" ry="5.5" fill="${k}"/><circle cx="39.5" cy="44" r="1.5" fill="#fff"/><circle cx="63.5" cy="44" r="1.5" fill="#fff"/>`;
  }
}
let gid = 0;
export function mascot(mood = 'neutral', size = 96, cls = '') {
  const f = FACES[mood] || FACES.neutral;
  const g = 'mg' + (++gid);
  return `<svg class="mascot ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="Spark the coach">
    <defs><radialGradient id="${g}" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#f6a27f"/><stop offset=".55" stop-color="#d97757"/><stop offset="1" stop-color="#b85a3c"/></radialGradient></defs>
    <polygon points="${burst(50, 52, 46, 29, 8)}" fill="url(#${g})" stroke="url(#${g})" stroke-width="9" stroke-linejoin="round"/>
    <circle cx="50" cy="52" r="26" fill="#f2a07c" opacity=".35"/>
    <ellipse cx="38" cy="26" rx="14" ry="6" fill="#fff" opacity=".22" transform="rotate(-25 38 26)"/>
    <path class="twinkle" d="M88 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#ffd9c4"/>
    ${eyes(f.eyes)}
    ${f.brow ? '<path d="M32 36 L44 38 M56 38 L68 34" stroke="#2b1810" stroke-width="3" stroke-linecap="round"/>' : ''}
    <path d="${f.mouth}" stroke="#2b1810" stroke-width="3.5" fill="${f.mouth.includes('a4') ? '#2b1810' : 'none'}" stroke-linecap="round"/>
    ${f.tear ? '<path d="M70 54 q3 6 0 9 q-3 -3 0 -9z" fill="#8ecbff"/>' : ''}
    <ellipse cx="29" cy="56" rx="4.5" ry="3" fill="#ff9d7a" opacity=".6"/><ellipse cx="71" cy="56" rx="4.5" ry="3" fill="#ff9d7a" opacity=".6"/>
  </svg>`;
}

// generated opponent avatar: colored disc + simple face
const MOUTHS = {
  friendly: 'M38 64 Q50 74 62 64', trash: 'M38 62 Q52 70 64 58', grandpa: 'M40 66 Q50 62 60 66', scholar: 'M42 65 H58',
  aggro: 'M38 66 Q50 58 62 66', nervous: 'M40 66 Q45 62 50 66 Q55 70 60 66', robot: 'M38 65 H62', poet: 'M42 64 Q50 69 58 64',
  streamer: 'M36 62 Q50 76 64 62', spark: 'M40 62 Q50 70 60 62',
};
export function avatar(bot, size = 56) {
  const h = bot.hue ?? 30;
  const k = '#1a1a1a';
  const extra = {
    grandpa: `<path d="M30 40 Q50 28 70 40" stroke="#ddd" stroke-width="6" fill="none"/><circle cx="38" cy="47" r="7" stroke="${k}" fill="none" stroke-width="2"/><circle cx="62" cy="47" r="7" stroke="${k}" fill="none" stroke-width="2"/>`,
    scholar: `<rect x="30" y="41" width="17" height="12" rx="3" stroke="${k}" fill="none" stroke-width="2.2"/><rect x="53" y="41" width="17" height="12" rx="3" stroke="${k}" fill="none" stroke-width="2.2"/>`,
    robot: `<rect x="48" y="14" width="4" height="10" fill="${k}"/><circle cx="50" cy="13" r="4" fill="#e63"/>`,
    aggro: `<path d="M30 38 L44 43 M70 38 L56 43" stroke="${k}" stroke-width="3.5" stroke-linecap="round"/>`,
    streamer: `<path d="M24 50 A26 26 0 0 1 76 50" stroke="${k}" stroke-width="5" fill="none"/><rect x="18" y="46" width="9" height="14" rx="4" fill="${k}"/><rect x="73" y="46" width="9" height="14" rx="4" fill="${k}"/>`,
    poet: `<path d="M26 34 Q50 14 74 34 L70 38 Q50 24 30 38Z" fill="${k}" opacity=".85"/>`,
    nervous: `<path d="M72 30 q4 6 0 10 q-4 -4 0 -10z" fill="#8ecbff"/>`,
    trash: `<path d="M30 40 H70" stroke="${k}" stroke-width="3" stroke-linecap="round"/>`,
  }[bot.arch] || '';
  const eyesSvg = bot.arch === 'robot'
    ? `<rect x="31" y="42" width="14" height="8" rx="2" fill="#7fe3ff"/><rect x="55" y="42" width="14" height="8" rx="2" fill="#7fe3ff"/>`
    : `<circle cx="38" cy="47" r="4" fill="${k}"/><circle cx="62" cy="47" r="4" fill="${k}"/>`;
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="hsl(${h} 45% 52%)"/><circle cx="50" cy="50" r="48" fill="url(#none)" />
    ${eyesSvg}${extra}
    <path d="${MOUTHS[bot.arch] || MOUTHS.friendly}" stroke="${k}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  </svg>`;
}
export function sparkAvatar(size = 56, mood = 'smug') { return mascot(mood, size); }
