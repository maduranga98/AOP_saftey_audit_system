/**
 * Public address of the app, used in every link the app hands out (sign-in links, audit share
 * links, password reset emails). Set VITE_APP_URL so links stay correct even when the app is
 * opened from localhost or a preview channel.
 */
export const APP_URL = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/+$/, '');

export const appLink = (path: string): string => `${APP_URL}${path.startsWith('/') ? path : `/${path}`}`;
