import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';

export const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

/** Adapters made by software: tunnels, virtual machines, containers. Nobody on the network comes in through them. */
const MADE = /^(utun|tun|tap|ppp|wg|tailscale|zt|bridge|br-|docker|veth|virbr|vmnet|vboxnet|vmware|virtualbox|awdl|llw|ap\d)/i;
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** Number of this machine on its network, '' when it is on none. */
export function myNumber(cards: ReturnType<typeof networkInterfaces> = networkInterfaces()): string {
  const all = Object.entries(cards).flatMap(([name, at]) => (MADE.test(name) ? [] : (at ?? []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => a.address)));
  return all.find((a) => PRIVATE.test(a)) ?? all[0] ?? '';
}

/**
 * Whether a page comes from the machine this server runs on: both were called by the same name, whatever their ports are.
 * The name has to be a number, localhost or one that ends in .local. Any other could be a stranger's that was made to point here.
 */
export function sameMachine(origin: string, host: string | undefined): boolean {
  if (!URL.canParse(origin) || !URL.canParse(`http://${host}`)) return false;
  const name = new URL(origin).hostname;
  return name === new URL(`http://${host}`).hostname && (LOOPBACK.has(name) || isIP(name.replace(/^\[|\]$/g, '')) > 0 || name.endsWith('.local'));
}
