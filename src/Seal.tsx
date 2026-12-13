import { sealArt } from './sealArt'

export function Seal() {
  return <span className="seal" aria-hidden="true">
    <svg viewBox="0 0 32 32" width="20" height="20" fill="currentColor" focusable="false">
      {sealArt.map(d => <path d={d} key={d} />)}
    </svg>
  </span>
}

/** The two quiet player-card watermarks 黒 and 白, independent of system CJK fonts. */
export function Watermark({ black }: { black: boolean }) {
  return <svg className="wm" aria-hidden="true" focusable="false" viewBox="0 0 32 32"
    stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" fill="none">
    {black
      ? <path d="M6.1 3.1V14.5M6.1 3.5L25.5 3V14.1M6.2 8.6L25.5 8.2M6.1 13.8L25.5 13.4M16 3.5V21M4.6 17.6L27 17.1M2.3 21.3L29.5 20.8M6.6 24Q6 27.8 3.2 29.1M12.2 24Q14 26.1 13.2 29M18.6 24Q21.4 26.2 21.6 28.7M25.4 23.8Q29 25.4 30 28.7" />
      : <path d="M16.3 2.6Q15.5 5 13.3 7.4M6.9 6.9L7 29.6M7 7.7L24.9 7L24.8 29.4M7 17.2L24.8 16.6M7 27.8L24.8 27.2" />}
  </svg>
}
