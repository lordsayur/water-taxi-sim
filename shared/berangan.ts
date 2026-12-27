// berangan: a telecom made up for this game, whose cashless payment a boatman may join. Some
// customers carry no cash, visitors above all, and will not board a boat that has not joined.
// Joining is free; berangan keeps a share of each fare paid through it. Pure; money is in sen.

/** What berangan keeps of a fare. */
export const FEE = 0.05;
/** How many customers pay with berangan and nothing else. */
export const NO_CASH = { local: 0.15, tourist: 0.6 };
/** Payments the app remembers. */
const KEPT = 15;

/** One fare paid with berangan: when (ms), from and to which dock, the fare and what berangan kept. */
export interface Payment { at: number; from: number; to: number; sen: number; fee: number }
export interface Wallet {
  joined: boolean;
  /** Since he first joined: rides, fares and fees. */
  rides: number;
  sen: number;
  fees: number;
  /** Newest first. */
  log: Payment[];
}
export const newWallet = (): Wallet => ({ joined: false, rides: 0, sen: 0, fees: 0, log: [] });

export const feeOn = (fare: number): number => Math.round(fare * FEE);
export function receive(w: Wallet, p: Payment): void {
  w.rides++;
  w.sen += p.sen;
  w.fees += p.fee;
  w.log = [p, ...w.log].slice(0, KEPT);
}

/** A wallet read back from storage. */
export function readWallet(raw: unknown): Wallet {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const log = (Array.isArray(r.log) ? r.log : []).slice(0, KEPT).flatMap((p): Payment[] =>
    (p && typeof p === 'object' && p.at > 0 && p.at < 8.64e15 ? [{ at: count(p.at), from: count(p.from), to: count(p.to), sen: count(p.sen), fee: count(p.fee) }] : []));
  return { joined: r.joined === true, rides: count(r.rides), sen: count(r.sen), fees: count(r.fees), log };
}
