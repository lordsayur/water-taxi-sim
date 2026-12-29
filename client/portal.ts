// The CrazyGames build (`npm run build:crazygames`): their rules allow no links to other games or
// sites and no installing, so those are switched off. Everything else is the same game.
export const PORTAL = import.meta.env.VITE_PORTAL === 'crazygames';
if (PORTAL) document.body.classList.add('portal');
