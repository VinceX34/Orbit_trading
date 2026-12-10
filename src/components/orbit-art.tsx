import { useId } from "react";

// Decorative orbital illustration, not a balance history or market chart.
export function OrbitArt() {
  const id = useId();
  return (
    <svg className="orbit-art" aria-hidden="true" focusable="false" viewBox="0 0 640 336" fill="none">
      <defs>
        <radialGradient id={`${id}-planet`} cx=".32" cy=".2" r=".8">
          <stop stopColor="#d7bbff" />
          <stop offset=".35" stopColor="#a07bef" />
          <stop offset=".75" stopColor="#593ab4" />
          <stop offset="1" stopColor="#34226b" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#aa7dff" stopOpacity=".72" />
          <stop offset="1" stopColor="#8861f7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rings`} x1="120" y1="97" x2="592" y2="255" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a58dff" stopOpacity=".1" />
          <stop offset=".42" stopColor="#d9c4ff" stopOpacity=".72" />
          <stop offset="1" stopColor="#d9c4ff" stopOpacity=".2" />
        </linearGradient>
        <pattern id={`${id}-grid`} width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" stroke="#dac6ff" strokeOpacity=".13" />
        </pattern>
        <clipPath id={`${id}-disc`}><circle cx="386" cy="171" r="77" /></clipPath>
      </defs>
      <circle cx="398" cy="167" r="162" fill={`url(#${id}-glow)`} />
      <circle cx="386" cy="171" r="133" opacity=".8" fill={`url(#${id}-grid)`} />
      <g transform="rotate(-25 386 171)" stroke={`url(#${id}-rings)`}>
        <ellipse cx="386" cy="171" rx="244" ry="104" strokeDasharray="3 7" />
        <ellipse cx="386" cy="171" rx="214" ry="82" />
        <ellipse cx="386" cy="171" rx="171" ry="56" />
        <ellipse cx="386" cy="171" rx="132" ry="37" />
      </g>
      <circle cx="386" cy="171" r="77" fill={`url(#${id}-planet)`} stroke="#efdfff" strokeOpacity=".68" />
      <g clipPath={`url(#${id}-disc)`} transform="rotate(-25 386 171)" stroke="#ede2ff" strokeOpacity=".25">
        <ellipse cx="386" cy="171" rx="75" ry="20" />
        <ellipse cx="386" cy="171" rx="76" ry="40" />
        <ellipse cx="386" cy="171" rx="76" ry="61" />
        <ellipse cx="386" cy="171" rx="25" ry="77" />
        <ellipse cx="386" cy="171" rx="49" ry="77" />
        <path d="M386 94v154M310 171h152" />
      </g>
      <g transform="rotate(-25 386 171)" stroke="#dcccff">
        <path d="M215 171a171 56 0 0 0 342 0" opacity=".67" />
        <path d="M254 171a132 37 0 0 0 264 0" opacity=".84" />
        <circle cx="537" cy="210" r="5" fill="#eedfff" />
        <circle cx="175" cy="184" r="3" fill="#c6a9ff" />
        <circle cx="577" cy="110" r="4" fill="#cebaff" />
      </g>
      <g fill="#e1cfff">
        <circle cx="242" cy="72" r="1.5" /><circle cx="270" cy="106" r="1" />
        <circle cx="491" cy="270" r="1.5" /><circle cx="563" cy="210" r="1" />
        <circle cx="537" cy="49" r="1.4" /><circle cx="326" cy="283" r="1.4" />
        <circle cx="322" cy="49" r="1" /><circle cx="601" cy="129" r="1.3" />
      </g>
      <path d="M287 63v12m-6-6h12m236 174v12m-6-6h12m30-155v10m-5-5h10" stroke="#e9dcff" strokeOpacity=".78" />
    </svg>
  );
}
