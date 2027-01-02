import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { deckPath } from '../../extension/ui/mark'
import './globals.css'

export const metadata: Metadata = {
  title: 'Topdeck · Account',
  robots: { index: false, follow: false },
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>
          <div className="brand">
            <svg viewBox="0 0 64 64" width="38" height="38" fill="currentColor" aria-hidden>
              <path d={deckPath} />
            </svg>
            Topdeck
          </div>
          {children}
        </main>
        <svg width="0" height="0" aria-hidden style={{ position: 'absolute' }}>
          <filter id="night-ink" colorInterpolationFilters="sRGB">
            <feColorMatrix values="0 .29 -.91 0 .62
                                   0 .34 -1.16 0 .82
                                   0 -.35 -.40 0 .75
                                   0 0 0 1 0" />
          </filter>
        </svg>
      </body>
    </html>
  )
}
