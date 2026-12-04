// Share-intent URL builders. Pure: no DOM, no window. Every builder takes
// { url, title, text? } and returns a URL string (or null when the target has no intent).

const enc = encodeURIComponent;
const clean = (s, max = 280) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function normalizeInstance(input) {
  let s = String(input ?? '').trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^@?[^@\s]+@(?=[^@\s]+$)/, ''); // "@me@mastodon.social" -> "mastodon.social"
  s = s.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/.test(s)) return null;
  return s;
}

export const SHARE_TARGETS = [
  { id: 'x', label: 'X', icon: 'i-xlogo' },
  { id: 'bluesky', label: 'Bluesky', icon: 'i-bluesky' },
  { id: 'mastodon', label: 'Mastodon', icon: 'i-mastodon' },
  { id: 'linkedin', label: 'LinkedIn', icon: 'i-linkedin' },
  { id: 'facebook', label: 'Facebook', icon: 'i-facebook' },
  { id: 'reddit', label: 'Reddit', icon: 'i-reddit' },
  { id: 'hackernews', label: 'Hacker News', icon: 'i-hn' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'i-whatsapp' },
  { id: 'telegram', label: 'Telegram', icon: 'i-telegram' },
  { id: 'email', label: 'Email', icon: 'i-mail' },
  { id: 'medium', label: 'Medium', icon: 'i-medium' },
  { id: 'copy', label: 'Copy link', icon: 'i-link' },
];

export function shareUrl(target, { url, title, text } = {}, opts = {}) {
  const u = String(url ?? '');
  const t = clean(title);
  const body = clean(text, 600);
  switch (target) {
    case 'x': return `https://x.com/intent/post?text=${enc(t)}&url=${enc(u)}`;
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}`;
    case 'linkedin': return `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}`;
    case 'reddit': return `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t)}`;
    case 'whatsapp': return `https://wa.me/?text=${enc(t ? `${t} ${u}` : u)}`;
    case 'telegram': return `https://t.me/share/url?url=${enc(u)}&text=${enc(t)}`;
    case 'bluesky': return `https://bsky.app/intent/compose?text=${enc(t ? `${t} ${u}` : u)}`;
    case 'mastodon': {
      const inst = normalizeInstance(opts.instance);
      if (!inst) return null;
      return `https://${inst}/share?text=${enc(t ? `${t} ${u}` : u)}`;
    }
    case 'email': {
      const b = [body, u].filter(Boolean).join('\n\n');
      return `mailto:?subject=${enc(t)}&body=${enc(b)}`;
    }
    case 'hackernews': return `https://news.ycombinator.com/submitlink?u=${enc(u)}&t=${enc(t)}`;
    case 'medium': return 'https://medium.com/new-story'; // no share intent: caller copies title + link first
    default: return null;
  }
}

/** The text copied to the clipboard for Medium (and as a generic fallback). */
export function shareClipboardText({ url, title } = {}) {
  const t = clean(title);
  return t ? `${t}\n${url ?? ''}` : String(url ?? '');
}
