/** The blind follows password focus and visibility through CSS alone. */
export function LoginWindow() {
  return (
    <div className="login-window" aria-hidden="true">
      <img src="/images/login/approved-window.webp" width="482" height="682" fetchPriority="high" alt="" />
      <svg className="login-window-detail" viewBox="0 0 482 682" width="482" height="682" focusable="false">
        <defs>
          {/* Edges traced along the inner seal of the original cabin photograph. */}
          <clipPath id="cabin-opening">
            <path d="M130 104Q229 76 342 106C382 137 398 208 398 303C398 438 384 562 292 569Q237 584 171 565C80 537 76 397 76 311C76 195 90 139 130 104Z"/>
          </clipPath>
          <linearGradient id="cabin-fabric">
            <stop stopColor="var(--blind-left-edge)"/><stop offset=".05" stopColor="var(--blind-left-seam)"/>
            <stop offset=".16" stopColor="var(--blind-left-light)"/><stop offset=".48" stopColor="var(--blind-centre)"/>
            <stop offset=".82" stopColor="var(--blind-right-light)"/><stop offset=".94" stopColor="var(--blind-right-seam)"/>
            <stop offset="1" stopColor="var(--blind-right-edge)"/>
          </linearGradient>
          <linearGradient id="cabin-pull" x2="0" y2="1">
            <stop stopColor="var(--blind-top)"/><stop offset=".33" stopColor="var(--blind-glint)"/>
            <stop offset=".68" stopColor="var(--blind-base)"/><stop offset="1" stopColor="var(--blind-trim)"/>
          </linearGradient>
          <linearGradient id="cabin-sill" x2="0" y2="1">
            <stop stopColor="var(--blind-shadow)" stopOpacity=".35"/><stop offset="1" stopColor="var(--blind-shadow)" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <g clipPath="url(#cabin-opening)">
          <g className="login-shade">
            <path fill="url(#cabin-sill)" d="M69 90H404V117Q238 146 69 117Z"/>
            <path fill="url(#cabin-fabric)" stroke="var(--blind-seal)" d="M69 -480H404V94Q237 125 69 94Z"/>
            <path d="M77 91Q236 119 396 91" fill="none" stroke="var(--os-paper)" strokeOpacity=".6"/>
            <path fill="url(#cabin-pull)" stroke="var(--blind-handle)" d="M163 91Q163 83 185 82L287 82Q309 83 309 91Q309 97 288 97H184Q163 97 163 91Z"/>
          </g>
        </g>
      </svg>
    </div>
  );
}
