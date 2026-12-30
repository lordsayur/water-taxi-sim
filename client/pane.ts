// Pages of HTML shown on the phone: adverts and messages. They will come from a database one day,
// so nothing in them is trusted: only plain formatting gets through, and a link asks before it opens.

const TAGS = new Set(['A', 'B', 'BR', 'DIV', 'EM', 'H2', 'H3', 'HR', 'I', 'IMG', 'LI', 'OL', 'P', 'SMALL', 'SPAN', 'STRONG', 'TABLE', 'TBODY', 'TD', 'TH', 'TR', 'U', 'UL']);
const LOOK = `
  :host { display: block; contain: content; color: #eef4f8; font: 15px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
  img { display: block; width: 100%; height: auto; border-radius: 0.9rem; }
  h2 { margin: 0.8rem 0 0.2rem; font-size: 1.35rem; line-height: 1.2; }
  h3 { margin: 0.8rem 0 0.2rem; font-size: 1.05rem; }
  p { margin: 0.5rem 0; } ul, ol { margin: 0.4rem 0; padding-left: 1.3rem; } li { margin: 0.3rem 0; }
  small { opacity: 0.7; } table { width: 100%; border-collapse: collapse; } td { padding: 0.35rem 0; border-bottom: 1px solid #ffffff22; } td:last-child { text-align: right; }
  a, button { display: block; box-sizing: border-box; width: 100%; border: 0; font: inherit; cursor: pointer; margin: 0.8rem 0; padding: 0.8rem; border-radius: 0.8rem; background: #ffd24a; color: #14181d; font-weight: 700; text-align: center; text-decoration: none; }
`;

const webLink = (raw: string | null): URL | null => {
  try {
    const u = new URL(raw ?? '');
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
};

/** The harmless part of some HTML: known tags without scripts, styles or handlers. */
function safe(html: string): DocumentFragment {
  const out = document.createDocumentFragment();
  const copy = (from: Node, to: Node) => {
    for (const n of from.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) to.appendChild(document.createTextNode(n.textContent ?? ''));
      if (!(n.nodeType === Node.ELEMENT_NODE && TAGS.has(n.nodeName))) continue;
      const [was, made] = [n as Element, document.createElement(n.nodeName)];
      if (made instanceof HTMLImageElement) {
        const src = was.getAttribute('src') ?? '';
        if (!/^\.\/[\w-]+\.(svg|png|jpg|webp)$/.test(src) && !webLink(src)) continue;
        made.src = src;
        made.alt = was.getAttribute('alt') ?? '';
      }
      const url = made instanceof HTMLAnchorElement && webLink(was.getAttribute('href'));
      if (url) (made as HTMLAnchorElement).href = url.href;
      copy(was, made);
      to.appendChild(made);
    }
  };
  copy(new DOMParser().parseFromString(html, 'text/html').body, out);
  return out;
}

/** Fill `host` with the page. Its looks stay inside it, and the game's outside. */
export function showHtml(host: HTMLElement, html: string): void {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = LOOK;
  root.replaceChildren(style, safe(html));
  root.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    if (a.href) askToLeave(new URL(a.href));
  }));
}

/** A button under the page in `host`: the game's own, not the page's. */
export function addButton(host: HTMLElement, text: string, act: () => void): void {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', act);
  host.shadowRoot?.append(b);
}

/** Ask before opening a page outside the game. The answer is a real link, so no browser takes it for a pop-up. */
export function askToLeave(url: URL, note = ''): void {
  const box = document.getElementById('leave') as HTMLDialogElement;
  document.getElementById('leave-where')!.textContent = url.hostname;
  const more = document.getElementById('leave-note')!;
  more.textContent = note;
  more.hidden = !note;
  (document.getElementById('leave-go') as HTMLAnchorElement).href = url.href;
  box.showModal();
}
export function setUpLeaving(): void {
  const box = document.getElementById('leave') as HTMLDialogElement;
  for (const id of ['leave-go', 'leave-stay']) document.getElementById(id)!.addEventListener('click', () => setTimeout(() => box.close()));
  box.addEventListener('keydown', (e) => e.stopPropagation()); // answering is not driving
}
