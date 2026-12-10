import { oauth_url } from '../../main'

export const LOGIN_RETURN_KEY = 'soyverse-login-return'
export function loginToBasement() {
  try { sessionStorage.setItem(LOGIN_RETURN_KEY, '/?room=lab') } catch { /* optional return hint */ }
  window.location.assign(oauth_url + '?return_to=' + encodeURIComponent(window.location.origin))
}
