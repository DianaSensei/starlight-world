import { atHome, codeOf, serverAt } from './where';

/** Neighbours on this machine while developing; on a real site their addresses come from the build. */
export const ARCADE = (import.meta.env.VITE_ARCADE_URL as string | undefined) ?? (atHome(location) ? 'http://localhost:5199/' : '');
export const GIVEN = import.meta.env.VITE_PHO_SERVER as string | undefined;
export const SERVER = serverAt(GIVEN, location);
/** The town that the link leads to with which this page was opened, '' without one. */
export const asked = (): string => codeOf(new URLSearchParams(location.search).get('pho') ?? '');
