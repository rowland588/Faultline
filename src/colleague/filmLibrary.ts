/* Films Luna already knows, from The Factory Science channel.
 * YouTube's public feed only publishes the latest fifteen.
 * What each film is comes from its title and the channel's own description, not from a guess. */

export interface LibraryFilm {
  id: string;
  title: string;
  about: string;
  url: string;
  thumb: string;
}

export const FACTORY_SCIENCE: readonly LibraryFilm[] = [
  { id: 'tNbFTmBGlcE', title: 'Industry 3.0 VS Industry 4.0', about: 'The change from people moving the work by hand to machines that run on live data.', url: 'https://www.youtube.com/watch?v=tNbFTmBGlcE', thumb: 'https://i.ytimg.com/vi/tNbFTmBGlcE/hqdefault.jpg' },
  { id: 'lX9LcehIu68', title: 'Sensors for Industrial Internet of Things (IIoT)', about: 'Temperature, pressure and vibration sensors, and why an industrial system cannot see without them.', url: 'https://www.youtube.com/watch?v=lX9LcehIu68', thumb: 'https://i.ytimg.com/vi/lX9LcehIu68/hqdefault.jpg' },
  { id: '8uIe8Z4yvVs', title: 'OT-IT integration and communication protocols', about: 'How the machines on the floor are connected to the systems that store and read the data.', url: 'https://www.youtube.com/watch?v=8uIe8Z4yvVs', thumb: 'https://i.ytimg.com/vi/8uIe8Z4yvVs/hqdefault.jpg' },
  { id: 'qBW0BkqG1Tk', title: 'Gateway for IIoT', about: 'A gateway that lets machines on different protocols talk to one another.', url: 'https://www.youtube.com/watch?v=qBW0BkqG1Tk', thumb: 'https://i.ytimg.com/vi/qBW0BkqG1Tk/hqdefault.jpg' },
  { id: 'gNxWJ3gO-zw', title: 'Torque Checking System — Key Modules', about: 'The hardware in a torque checking system.', url: 'https://www.youtube.com/watch?v=gNxWJ3gO-zw', thumb: 'https://i.ytimg.com/vi/gNxWJ3gO-zw/hqdefault.jpg' },
  { id: 'Jmx3P0jdGnU', title: 'Bolts and Brilliance: Achieving Excellence in Every Turn', about: 'Torque checking so a fastener is tight enough, and not too tight.', url: 'https://www.youtube.com/watch?v=Jmx3P0jdGnU', thumb: 'https://i.ytimg.com/vi/Jmx3P0jdGnU/hqdefault.jpg' },
  { id: '1Nvzq4vrQxQ', title: 'Paperless Maintenance — Data Story', about: 'Moving maintenance off paper so the record is kept as the work is done.', url: 'https://www.youtube.com/watch?v=1Nvzq4vrQxQ', thumb: 'https://i.ytimg.com/vi/1Nvzq4vrQxQ/hqdefault.jpg' },
  { id: 'oR0BhKCov6I', title: 'Operational Technology — An Overview', about: 'What operational technology is, as distinct from the office systems.', url: 'https://www.youtube.com/watch?v=oR0BhKCov6I', thumb: 'https://i.ytimg.com/vi/oR0BhKCov6I/hqdefault.jpg' },
  { id: '7EuSC7U2CWU', title: 'Acatech Industry 4.0 Maturity Assessment Levels', about: 'The Acatech levels, from a factory that is connected through to one that runs itself.', url: 'https://www.youtube.com/watch?v=7EuSC7U2CWU', thumb: 'https://i.ytimg.com/vi/7EuSC7U2CWU/hqdefault.jpg' },
  { id: 'odQ0yohsg80', title: 'Industry 4.0 Foundation Program — Key Deliveries', about: 'What the Industry 4.0 foundation program sets out to deliver.', url: 'https://www.youtube.com/watch?v=odQ0yohsg80', thumb: 'https://i.ytimg.com/vi/odQ0yohsg80/hqdefault.jpg' },
  { id: 'Ge6iAdsYkQk', title: 'Industrial IoT Platform — Program Outcomes', about: 'What a person is meant to be able to do after the Industrial IoT certification.', url: 'https://www.youtube.com/watch?v=Ge6iAdsYkQk', thumb: 'https://i.ytimg.com/vi/Ge6iAdsYkQk/hqdefault.jpg' },
  { id: 'eT36YO5vkG0', title: 'Industry 4.0 Foundation Program — How it works', about: 'How the Industry 4.0 foundation program is run.', url: 'https://www.youtube.com/watch?v=eT36YO5vkG0', thumb: 'https://i.ytimg.com/vi/eT36YO5vkG0/hqdefault.jpg' },
  { id: 'heWQg1gFU9A', title: 'Product as a Service', about: 'Selling the use of a product rather than the product itself.', url: 'https://www.youtube.com/watch?v=heWQg1gFU9A', thumb: 'https://i.ytimg.com/vi/heWQg1gFU9A/hqdefault.jpg' },
  { id: 'Fu0VwewO2Gk', title: 'Downtime Data Story', about: 'A story told from downtime data, not a count of this line.', url: 'https://www.youtube.com/watch?v=Fu0VwewO2Gk', thumb: 'https://i.ytimg.com/vi/Fu0VwewO2Gk/hqdefault.jpg' },
  { id: 'OnYQBbGfHJc', title: 'Automated Torque Checking System', about: 'A torque check that runs without a person on every fastener.', url: 'https://www.youtube.com/watch?v=OnYQBbGfHJc', thumb: 'https://i.ytimg.com/vi/OnYQBbGfHJc/hqdefault.jpg' },
];

const skip = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'film', 'video', 'about']);

/** The film she already has on this subject, if the words of the ask are in its title or in what it is. */
export function findLibraryFilm(subject: string): LibraryFilm | undefined {
  const words = subject.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !skip.has(w));
  if (!words.length) return;
  let best: { film: LibraryFilm; score: number } | undefined;
  for (const film of FACTORY_SCIENCE) {
    const hay = `${film.title} ${film.about}`.toLowerCase();
    const score = words.filter(w => hay.includes(w)).length;
    if (score === 0) continue;
    if (score === words.length || score >= 2) {
      if (!best || score > best.score) best = { film, score };
    }
  }
  return best?.film;
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' })[c] as string);

/** A card Luna can open: the thumbnail, what the film is, and the link. The picture stays on YouTube. */
export function libraryCard(film: LibraryFilm): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https://i.ytimg.com; base-uri 'none'; form-action 'none'"><title>${esc(film.title)}</title><style>
  body{margin:0;background:#07141c;color:#f4fcfa;font:18px/1.45 Inter,system-ui,sans-serif}
  main{max-width:720px;margin:auto;padding:24px}
  img{width:100%;border-radius:12px;background:#123}
  .k{letter-spacing:.14em;text-transform:uppercase;color:#7ce2d1;font-size:.72rem;font-weight:700}
  h1{font-size:clamp(1.6rem,4vw,2.4rem);line-height:1.1;letter-spacing:-.03em}
  a{color:#7ce2d1}
  </style></head><body><main>
  <p class="k">In the library · The Factory Science</p>
  <h1>${esc(film.title)}</h1>
  <img src="${esc(film.thumb)}" alt="">
  <p>${esc(film.about)}</p>
  <p>This is not a finding about your line. <a href="${esc(film.url)}">Play it on YouTube</a></p>
  </main></body></html>`;
}
