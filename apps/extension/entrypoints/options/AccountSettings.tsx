import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, CloudOff, UserRound } from 'lucide-react'
import { getAccount, signIn, signOut, type AccountStatus } from '../../lib/account'
import './account-settings.css'

type Action = 'check' | 'login' | 'logout'

export function AccountSettings() {
  const [account, setAccount] = useState<AccountStatus>()
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState<Action>()
  const [error, setError] = useState('')
  // A local write can emit onChanged before the sign-in or sign-out promise settles.
  // Take that action's result (including any warning) and ignore older status reads.
  const revision = useRef(0)
  const changing = useRef(false)

  const run = useCallback(async (action: Action, origin = '') => {
    if (changing.current) return
    const id = ++revision.current
    changing.current = action !== 'check'
    setBusy(action)
    setError('')
    try {
      const request = action === 'login' ? signIn(origin) : action === 'logout' ? signOut() : getAccount()
      const next = await request
      if (id !== revision.current) return
      setAccount(next)
      setUrl(next.origin)
      setEditing(false)
    } catch (cause) {
      if (id === revision.current)
        setError(cause instanceof Error ? cause.message : 'Could not reach your account. Try again.')
    } finally {
      if (id === revision.current) {
        changing.current = false
        setBusy(undefined)
      }
    }
  }, [])

  useEffect(() => {
    const refresh = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.topdeckAccount) void run('check')
    }
    chrome.storage.local.onChanged.addListener(refresh)
    void run('check')
    return () => {
      chrome.storage.local.onChanged.removeListener(refresh)
      revision.current++
    }
  }, [run])

  const offline = account?.state === 'offline'
  const signedOut = account?.state === 'signedOut'
  const Icon = offline ? CloudOff : UserRound
  const login = (
    <button className="primary" disabled={!!busy || !url.trim()} type="submit">
      {busy === 'login' ? 'Signing in…' : 'Sign in with Google'}
      <ArrowUpRight size={16} aria-hidden />
    </button>
  )

  return (
    <section className="account-settings" aria-labelledby="account-heading">
      <h2 id="account-heading">Account</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (signedOut && url.trim() && !busy) void run('login', url.trim())
        }}
      >
        <div className="row spread account-line">
          <div className="row grow">
            <span className="account-avatar" data-state={account?.state}>
              <Icon size={20} aria-hidden />
            </span>
            <div className="grow" role="status">
              {!account ? (
                <strong>{error ? 'Account unavailable' : 'Checking account…'}</strong>
              ) : signedOut ? (
                <>
                  <strong>Signed out</strong>
                  <p>{account.origin || 'Your wallet works without signing in.'}</p>
                </>
              ) : (
                <>
                  <strong>{offline ? 'Offline' : account.name || 'Signed in'}</strong>
                  <p>{account.email}</p>
                  <small>{account.origin}</small>
                </>
              )}
            </div>
          </div>
          <div className="row account-controls">
            {((!account && error) || offline) && (
              <button type="button" className="link" disabled={!!busy} onClick={() => run('check')}>
                {busy === 'check' ? 'Checking…' : 'Retry'}
              </button>
            )}
            {signedOut && (
              <button
                type="button"
                className={account.origin ? 'link' : 'quiet'}
                aria-controls="account-setup"
                aria-expanded={editing}
                disabled={!!busy}
                onClick={() => {
                  setUrl(account.origin)
                  setEditing(!editing)
                  setError('')
                }}
              >
                {account.origin ? 'Change server' : 'Set up sign-in'}
                <ChevronDown size={16} aria-hidden />
              </button>
            )}
            {signedOut && account.origin && !editing && login}
            {account && !signedOut && (
              <button type="button" className="quiet" disabled={!!busy} onClick={() => run('logout')}>
                {busy === 'logout' ? 'Signing out…' : 'Sign out'}
              </button>
            )}
          </div>
        </div>
        <div id="account-setup" hidden={!editing}>
          <label htmlFor="account-url">Topdeck server URL</label>
          <input
            id="account-url"
            type="url"
            placeholder="https://your-project.vercel.app"
            autoComplete="off"
            spellCheck={false}
            value={url}
            disabled={!!busy}
            aria-describedby="account-tip"
            onChange={(event) => {
              setError('')
              setUrl(event.target.value)
            }}
          />
          <p id="account-tip">Only use your own Topdeck server. It receives your name and email.</p>
          <div className="row spread account-line">
            <div>
              <small>Extension ID</small>
              <code>{chrome.runtime.id}</code>
            </div>
            {editing && login}
          </div>
        </div>
        {account?.warning && <p className="notice" role="status">{account.warning}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  )
}
