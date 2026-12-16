export function Globe() {
  const points = [
    [118, 92],
    [159, 126],
    [210, 104],
    [262, 149],
    [190, 175],
    [224, 221],
    [185, 62],
    [295, 116],
    [142, 57],
  ];
  return (
    <svg className="globe" aria-hidden="true" viewBox="0 0 390 264">
      <defs>
        <pattern
          id="dots"
          width="4.4"
          height="4.4"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1.25" fill="#9ed8af" />
        </pattern>
        <radialGradient id="sphere" cx=".35" cy=".4">
          <stop stopColor="#368466" />
          <stop offset="1" stopColor="#135444" stopOpacity=".1" />
        </radialGradient>
      </defs>
      <circle cx="200" cy="130" r="157" fill="url(#sphere)" />
      <g
        fill="none"
        stroke="#a5d3ae"
        opacity=".25"
        strokeWidth=".65"
        transform="rotate(-16 200 130)"
      >
        {[42, 86, 123, 148, 157, 174, 190].map((x) => (
          <ellipse key={x} cx="200" cy="130" rx={x} ry={Math.max(x, 157)} />
        ))}
        {[-120, -84, -44, 0, 44, 84, 120].map((y) => (
          <ellipse
            key={y}
            cx="200"
            cy={130 + y}
            rx={Math.sqrt(157 ** 2 - y * y)}
            ry="13"
          />
        ))}
      </g>
      <path
        fill="url(#dots)"
        d="M89 88L102 67 114 59 122 42 139 33 159 30 166 37 163 44 184 51 191 46 214 53 227 52 234 71 250 91 263 109 282 105 275 120 256 138 250 153 256 169 241 181 244 191 235 201 233 216 215 233 195 239 183 214 178 194 168 181 175 161 156 138 159 128 145 124 125 130 111 124 102 113 94 111 96 103ZM273 180L281 173 277 199 267 211 263 201 266 187Z"
      />
      <g stroke="#eed297" fill="none" strokeWidth=".95" opacity=".85">
        <path d="M118 92Q163 56 210 104Q248 95 262 149Q215 140 190 175Q211 180 224 221M159 126Q191 95 210 104Q184 130 190 175L159 126Q152 94 118 92M185 62Q246 62 262 149M142 57Q176 76 159 126M295 116Q269 58 210 104M224 221Q262 205 262 149" />
        <ellipse
          cx="200"
          cy="130"
          rx="198"
          ry="60"
          transform="rotate(-27 200 130)"
          opacity=".45"
        />
      </g>
      {points.map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="8" fill="#ffcb67" opacity=".25" />
          <circle cx={x} cy={y} r="3.1" fill="#ffe596" />
        </g>
      ))}
    </svg>
  );
}
