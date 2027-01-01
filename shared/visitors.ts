// What visitors and the boatman write to each other when a tour is booked (client/main.ts shows it under
// Messages): an offer, and answers that are tapped, never typed. Pure.

export type Reply = 'yes' | 'later' | 'fare' | 'no' | 'coming' | 'delay';
export interface Offer { tour: string; dock: string; at: string; party: number }

/** What the player can say, and which of it goes together: to an offer, and once it is agreed. */
export const REPLIES: Record<Reply, string> = {
  yes: '✅ Yes, see you there!',
  later: '🕒 Can it be 5 minutes later?',
  fare: '💰 What do you pay?',
  no: '❌ Sorry, not today',
  coming: '🛥️ I am on my way!',
  delay: '🙏 Running late, please wait',
};
/** Those still worth saying: some are for once only. */
export const repliesTo = (agreed: boolean, said: Reply[]): Reply[] =>
  (agreed ? (['coming', 'delay'] as Reply[]) : (['yes', 'later', 'fare', 'no'] as Reply[])).filter((r) => !said.includes(r));

const pick = (list: string[], roll: number): string => list[Math.floor(roll * list.length) % list.length];
/** `roll` is 0 to 1. */
export const offerText = ({ tour, dock, at, party }: Offer, roll: number): string => pick([
  `Hello! 👋 ${party > 1 ? `There are ${party} of us and we` : 'I'} would love the ${tour} tour. Can you pick ${party > 1 ? 'us' : 'me'} up at ${dock} at ${at}?`,
  `Hi, are you the water taxi? 🛶 ${tour}${party > 1 ? ` for ${party} people` : ''}, from ${dock}, ${at}. Are you free?`,
  `Good day! The hotel gave me your number. ${tour}, please${party > 1 ? `, ${party} of us` : ''}. ${dock} at ${at}? 📸`,
], roll);
/** Their answer. `at` is the hour it stands at now, `times` how much better than usual they pay. */
export const answerTo = (r: Reply, { dock, at }: Offer, times: number, roll: number): string => pick({
  yes: [`Wonderful! See you at ${dock} at ${at} 😊`, `Great, ${at} at ${dock}. Thank you! 🙏`],
  later: [`No problem. ${at} then?`, `Sure, we will have a coffee first ☕ ${at}?`],
  fare: [`${times} times the normal fare. Is that OK?`, `We will pay ${times} times the usual 👍`],
  no: ['Oh, what a pity. Maybe next time!', 'No worries, thank you anyway 🙂'],
  coming: ['Perfect, we are at the steps 👋', 'Great! Look for the big hat 👒'],
  delay: ['OK, we can wait two more minutes ⏳', 'Fine, but not too long please 😅'],
}[r], roll);
/** Nobody answered, or the boat never came; and after the tour began. */
export const MISSED = 'No answer… we have found another boat.';
export const ABOARD = 'We are aboard! 🤩';
