export function DecorativeDiamondChart({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 380 380"
      role="img"
      aria-label="Decorative Vedic birth chart"
      fill="none"
    >
      <rect x="22" y="22" width="336" height="336" stroke="#d3ac69" strokeWidth="1.2" opacity="0.7" />
      <rect
        x="22"
        y="22"
        width="336"
        height="336"
        transform="rotate(45 190 190)"
        stroke="#efd18e"
        strokeWidth="1"
        opacity="0.5"
      />
      <path
        d="M22 22 358 358M358 22 22 358M190 22v336M22 190h336"
        stroke="#d3ac69"
        strokeWidth="0.9"
        opacity="0.45"
      />
      <g
        fill="#efd18e"
        fontSize="13"
        fontFamily="Baskerville, Georgia, serif"
        textAnchor="middle"
        letterSpacing="2"
      >
        <text x="190" y="73">SU</text>
        <text x="277" y="117">MO</text>
        <text x="307" y="199">MA</text>
        <text x="273" y="284">RA</text>
        <text x="190" y="322">VE</text>
        <text x="106" y="283">ME</text>
        <text x="72" y="199">JU</text>
        <text x="106" y="117">SA</text>
        <text x="187" y="199" fontSize="18">✦</text>
      </g>
      <g
        fill="#b0b2b9"
        fontSize="11"
        fontFamily="Avenir Next, sans-serif"
        textAnchor="middle"
      >
        <text x="188" y="112">1</text>
        <text x="268" y="150">2</text>
        <text x="268" y="235">3</text>
        <text x="188" y="275">4</text>
        <text x="108" y="235">5</text>
        <text x="108" y="150">6</text>
      </g>
    </svg>
  );
}

export function CosmicWheel() {
  const zodiacTicks = Array.from({ length: 12 }, (_, i) => i * 30);
  const fineTicks = Array.from({ length: 72 }, (_, i) => i * 5);
  const labels = ['ARI', 'TAU', 'GEM', 'CAN', 'LEO', 'VIR', 'LIB', 'SCO', 'SAG', 'CAP', 'AQU', 'PIS'];

  return (
    <svg
      className="w-full max-w-[460px] aspect-square mx-auto drop-shadow-[0_24px_55px_rgba(0,0,0,0.6)]"
      viewBox="0 0 500 500"
      role="img"
      aria-label="Detailed circular Vedic astrology chart wheel"
    >
      <defs>
        <radialGradient id="blueprint-aura">
          <stop offset="0" stopColor="#dfb96f" stopOpacity="0.2" />
          <stop offset="0.65" stopColor="#dfb96f" stopOpacity="0.04" />
          <stop offset="1" stopColor="#dfb96f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wheel-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3d89b" />
          <stop offset="0.26" stopColor="#937345" />
          <stop offset="0.52" stopColor="#e7ca8b" />
          <stop offset="0.76" stopColor="#80633d" />
          <stop offset="1" stopColor="#e2c17e" />
        </linearGradient>
        <radialGradient id="wheel-face" cx="0.35" cy="0.28" r="0.8">
          <stop offset="0" stopColor="#3c352a" />
          <stop offset="0.52" stopColor="#1e1f26" />
          <stop offset="1" stopColor="#101217" />
        </radialGradient>
      </defs>

      <circle cx="250" cy="250" r="245" fill="url(#blueprint-aura)" />

      <g className="spin-celestial" style={{ transformOrigin: '250px 250px' }}>
        <circle cx="250" cy="250" r="222" fill="url(#wheel-face)" stroke="url(#wheel-metal)" strokeWidth="2.5" />
        <circle cx="250" cy="250" r="210" fill="none" stroke="#d3ac69" strokeWidth="0.8" opacity="0.5" />
        <circle cx="250" cy="250" r="184" fill="none" stroke="url(#wheel-metal)" strokeWidth="1.2" opacity="0.8" />
        <circle cx="250" cy="250" r="150" fill="none" stroke="#d3ac69" strokeWidth="0.8" opacity="0.45" />

        {fineTicks.map((deg) => (
          <line
            key={deg}
            x1="250"
            y1="28"
            x2="250"
            y2={deg % 30 === 0 ? '40' : '34'}
            stroke="#efd18e"
            strokeWidth={deg % 30 === 0 ? '1.3' : '0.6'}
            opacity={deg % 30 === 0 ? '0.85' : '0.35'}
            transform={`rotate(${deg} 250 250)`}
          />
        ))}

        {zodiacTicks.map((deg, idx) => (
          <g key={deg}>
            <line
              x1="250"
              y1="66"
              x2="250"
              y2="100"
              stroke="#d3ac69"
              strokeWidth="0.9"
              opacity="0.55"
              transform={`rotate(${deg} 250 250)`}
            />
            <text
              x="250"
              y="57"
              fill="#efd18e"
              fontSize="10"
              letterSpacing="2"
              textAnchor="middle"
              fontFamily="Avenir Next, sans-serif"
              opacity="0.85"
              transform={`rotate(${deg + 15} 250 250)`}
            >
              {labels[idx]}
            </text>
          </g>
        ))}

        {/* Inner Star Geometry */}
        <rect
          x="144"
          y="144"
          width="212"
          height="212"
          fill="none"
          stroke="#d3ac69"
          strokeWidth="0.9"
          opacity="0.5"
        />
        <rect
          x="144"
          y="144"
          width="212"
          height="212"
          fill="none"
          stroke="#efd18e"
          strokeWidth="0.9"
          opacity="0.5"
          transform="rotate(45 250 250)"
        />
      </g>

      {/* Static Center Core */}
      <circle cx="250" cy="250" r="68" fill="#14161c" stroke="url(#wheel-metal)" strokeWidth="1.5" />
      <circle cx="250" cy="250" r="56" fill="none" stroke="#d3ac69" strokeWidth="0.6" strokeDasharray="3 4" opacity="0.6" />
      <text
        x="250"
        y="258"
        textAnchor="middle"
        fill="#efd18e"
        fontSize="28"
        fontFamily="Baskerville, Georgia, serif"
      >
        ✦
      </text>
    </svg>
  );
}

export function NorthIndianKundliOutline({ birthProfile }) {
  return (
    <div className="relative w-full max-w-[420px] aspect-square mx-auto border border-[#d3ac6955] bg-[#14161c] p-4">
      <svg viewBox="0 0 400 400" className="w-full h-full" role="img" aria-label="North Indian Kundli chart layout">
        <rect x="8" y="8" width="384" height="384" fill="none" stroke="#d3ac69" strokeWidth="1.5" />
        <polygon points="200,8 392,200 200,392 8,200" fill="none" stroke="#efd18e" strokeWidth="1.2" opacity="0.75" />
        <line x1="8" y1="8" x2="392" y2="392" stroke="#d3ac69" strokeWidth="1" opacity="0.55" />
        <line x1="392" y1="8" x2="8" y2="392" stroke="#d3ac69" strokeWidth="1" opacity="0.55" />

        <g fill="#b0b2b9" fontSize="11" textAnchor="middle" fontFamily="Avenir Next, sans-serif">
          <text x="200" y="95">H1 · Lagna</text>
          <text x="108" y="50">H2</text>
          <text x="52" y="108">H3</text>
          <text x="105" y="204">H4</text>
          <text x="52" y="300">H5</text>
          <text x="108" y="356">H6</text>
          <text x="200" y="310">H7</text>
          <text x="292" y="356">H8</text>
          <text x="348" y="300">H9</text>
          <text x="295" y="204">H10</text>
          <text x="348" y="108">H11</text>
          <text x="292" y="50">H12</text>
        </g>

        <text x="200" y="196" textAnchor="middle" fill="#efd18e" fontSize="13" fontFamily="Baskerville, Georgia, serif">
          {birthProfile?.placeName ? birthProfile.placeName.split(',')[0] : 'Birth Chart'}
        </text>
        <text x="200" y="216" textAnchor="middle" fill="#88837a" fontSize="10" fontFamily="Avenir Next, sans-serif">
          Awaiting Phase 2 Ephemeris Engine
        </text>
      </svg>
    </div>
  );
}
