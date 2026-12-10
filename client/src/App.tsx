import { lazy, Suspense, useEffect, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { getCookie } from 'typescript-cookie'
import { client } from './main'
import { CallbackPage } from './page/callback'
import { ProfileContext, ProfileUpdateContext, ProfileStatusContext, type Profile } from './state/profile'
import { headersWithAuth } from './utils/auth'

const Basement = lazy(() =>
  import('./page/basement_preview').then(module => ({ default: module.BasementPreviewPage }))
)

export default function App() {
  const [location] = useLocation()
  const [profile, setProfile] = useState<Profile | undefined>()
  const [authStatus, setAuthStatus] = useState<'checking' | 'guest' | 'authenticated' | 'error'>(() => getCookie('token') ? 'checking' : 'guest')

  useEffect(() => {
    if (location === '/callback') return
    if (!getCookie('token')) { setProfile(undefined); setAuthStatus('guest'); return }
    let active = true
    setAuthStatus('checking')
    void client.user.profile.get({ headers: headersWithAuth() }).then(({ data }) => {
      if (!active) return
      if (active && data && typeof data !== 'string') {
        setProfile({ id: data.id, avatar: data.avatar || '', permission: data.permission, name: data.username })
        setAuthStatus('authenticated')
      } else {
        setProfile(undefined); setAuthStatus('error')
      }
    }).catch(() => { if (active) { setProfile(undefined); setAuthStatus('error') } })
    return () => { active = false }
  }, [location])

  if (location === '/callback') return <CallbackPage />
  if (/^\/feed\/[^/]+$/.test(location)) {
    let reference = location.split('/').pop()!
    try { reference = decodeURIComponent(reference) } catch { /* Invalid legacy escape is resolved as a missing article. */ }
    return <Redirect to={`/?room=blog&post=${encodeURIComponent(reference)}`} replace />
  }
  if (!['/', '/basement', '/machine'].includes(location)) return <Redirect to="/" replace />
  return (
    <Suspense fallback={<div className="min-h-screen bg-black"><span className="sr-only">正在载入 Soyverse</span></div>}>
      <ProfileContext.Provider value={profile}>
        <ProfileUpdateContext.Provider value={setProfile}>
          <ProfileStatusContext.Provider value={authStatus}><Basement /></ProfileStatusContext.Provider>
        </ProfileUpdateContext.Provider>
      </ProfileContext.Provider>
    </Suspense>
  )
}
