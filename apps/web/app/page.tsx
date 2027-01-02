'use client'

import { useEffect, useState } from 'react'

export default function Home() {
  const [origin, setOrigin] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => setOrigin(window.location.origin), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(origin)
      setNotice('Address copied')
    } catch {
      setNotice('Select the address and copy it manually.')
    }
  }

  return (
    <>
      <h1>Set up <em>Topdeck</em></h1>
      <p>
        In the Chrome extension, open <strong>Settings → Account</strong>.
        Choose <strong>Set up sign-in</strong> and paste this server URL.
      </p>
      <div className="address">
        <code>{origin}</code>
        <button type="button" disabled={!origin} onClick={copy}>Copy</button>
      </div>
      <small role="status">{notice}</small>
    </>
  )
}
