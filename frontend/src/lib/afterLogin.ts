/**
 * A phone that opens a "log in a computer" link while signed out must sign in first, then come
 * back to the approve page. The link (with its #key) waits in this tab's sessionStorage.
 */
export const AFTER_LOGIN_KEY = 'imara-after-login';

export function rememberApproveLink(link: string) {
  sessionStorage.setItem(AFTER_LOGIN_KEY, link);
}

/** Where to go once logged in: back to the approve page if one is waiting, else the dashboard. */
export function takeAfterLogin(): string {
  const back = sessionStorage.getItem(AFTER_LOGIN_KEY);
  sessionStorage.removeItem(AFTER_LOGIN_KEY);
  return back?.startsWith('/admin/approve#') ? back : '/admin';
}
