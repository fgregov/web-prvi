type Kid = Node | string | number | false | null | undefined;
type Props = { class?: string; on?: Record<string, (e: Event) => void>; click?: () => void; data?: Record<string, string>; style?: string; [k: string]: unknown };
/** Mali graditelj DOM-a. Tekst uvijek ide kroz tekstualne čvorove, nikad kroz innerHTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (k === 'class') e.className = v as string;
    else if (k === 'click') e.addEventListener('click', v as () => void);
    else if (k === 'on') for (const [n, f] of Object.entries(v as Record<string, (e: Event) => void>)) e.addEventListener(n, f);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'autofocus') e.dataset['af'] = '1';
    else if (k === 'value') (e as HTMLInputElement).value = String(v);
    else if (k === 'checked') (e as HTMLInputElement).checked = !!v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c !== false && c !== null && c !== undefined) e.append(c instanceof Node ? c : String(c));
  return e;
}
export const clear = (e: Element) => { while (e.firstChild) e.firstChild.remove(); };
const SVG = 'http://www.w3.org/2000/svg';
const P: Record<string, string> = {
  heart: 'M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1.500A4.500 4.500 0 0 1 21 8c0 3-2 7-9 12z', bolt: 'M13 2 5 14h6l-1 8 8-12h-6z',
  horse: 'M5 21c0-6 2-8 4-10L6 9l1-3 5-2 1-2 2 3c3 1 5 5 5 10v6h-4c0-3-1-5-3-6-2 2-3 3-3 6z', star: 'm12 2 3 6.500 7 .8-5.200 4.700 1.500 7L12 17.500 5.700 21l1.500-7L2 9.300l7-.8z',
  zavoj: 'M8 3 3 8l13 13 5-5zM10 10h4M12 8v4', obrok: 'M3 12h18a9 8 0 0 1-18 0zM8 8c0-2 2-2 2-4M14 8c0-2 2-2 2-4', tonik: 'M10 2h4v5l3 4v11H7V11l3-4zM7 15h10', zob: 'M5 8h14l2 13H3zM8 8c0-6 8-6 8 0',
  koza: 'M7 3c2 2 8 2 10 0l4 4-3 3 2 9-6-1-2 3-2-3-6 1 2-9-3-3z', biljka: 'M12 22V9M12 14c-5 0-7-3-7-7 5 0 7 3 7 7zM12 11c0-5 3-7 7-7 0 5-3 7-7 7z', kopca: 'M4 7h16v10H4zM8 7v10M12 12h5', kaput: 'M9 3h6l5 4-2 5-2-1v11H8V11l-2 1-2-5zM12 5v16', sesir: 'M2 16c4 3 16 3 20 0M6 16c0-6 2-10 4-10h4c2 0 4 4 4 10M6.500 13h11',
 bed: 'M3 19v-13M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M5.500 11.500h3', mug: 'M5 7h10v13H5zM15 10h4v6h-4M8 10v7M12 10v7M5 7c0-3 3-2 4-4 1 2 5 1 6 4', roof: 'M3 12 12 4l9 8M6 10v10h12V10M10 20v-6h4v6',
  bag: 'M5 9h14l1 12H4zM8.500 9c0-6 7-6 7 0', cross: 'M9.500 3h5v6.500H21v5h-6.500V21h-5v-6.500H3v-5h6.500z', shoe: 'M6 20C2 12 4 4 12 4s10 8 6 16h-3.500c3-7 2-12-2.500-12S6.500 13 9.500 20zM4 20h6M14 20h6', wheat: 'M12 22V7M12 7c-2-2-2-4 0-5 2 1 2 3 0 5zM12 12c-3 0-5-2-5-4 3 0 5 1 5 4zM12 12c3 0 5-2 5-4-3 0-5 1-5 4zM12 17c-3 0-5-2-5-4 3 0 5 1 5 4zM12 17c3 0 5-2 5-4-3 0-5 1-5 4z',
  steer: 'M3 5c0 4 3 5 5 5M21 5c0 4-3 5-5 5M8 9h8l-1 8-3 4-3-4zM10.500 17h3', mail: 'M3 6h18v13H3zM3 7l9 7 9-7', moon: 'M19 15A8.500 8.500 0 1 1 10 4a7 7 0 0 0 9 11z', walk: 'M12 21c4-5 7-8 7-12a7 7 0 1 0-14 0c0 4 3 7 7 12zM12 11.500v-5',
  scale: 'M12 3v17M7 20h10M4 7h16M4 7l-2.500 6h5zM20 7l-2.500 6h5z', coach: 'M3 6h15v9H3zM18 10h3M8 6v5h5V6M6.500 15a2.500 2.500 0 1 0 .1 5 2.500 2.500 0 0 0-.1-5zM15.500 15a2.500 2.500 0 1 0 .1 5 2.500 2.500 0 0 0-.1-5z', tool: 'M4 6h10v4H4zM8 10v11h2.500V10M14 7l5-2v6l-5-2', folk: 'M8 10a3 3 0 1 0-.1-6 3 3 0 0 0 .1 6zM16.500 10.500a2.500 2.500 0 1 0-.1-5 2.500 2.500 0 0 0 .1 5zM2.500 20c0-9 11-9 11 0M15 13.500c4-1 6.500 2 6.500 6.500', eye: 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9.500a2.500 2.500 0 1 0 .1 5 2.500 2.500 0 0 0-.1-5z',
  gun: 'M3 7h17v4h-8l-1 3H8l-2 6H3l2-9H3z', carbine: 'M2 17 16 9l6-2v2l-7 4-3 3-3-.5L4 20z', book: 'M4 4h7l1 1 1-1h7v15h-7l-1 1-1-1H4zM12 5v15', ammo: 'M8 21V9l2-5 2 5v12zM14 21V11l2-5 2 5v10z',
};
export const PLACE_ICON: Record<string, string> = { hotel: 'bed', inn: 'roof', saloon: 'mug', store: 'bag', gunsmith: 'gun', doctor: 'cross', stable: 'shoe', sheriff: 'star', farm: 'wheat', ranch: 'steer', post: 'mail', food: 'obrok', law: 'scale', transport: 'coach', commerce: 'tool', community: 'folk', discovery: 'eye' };
export const iconPath = (id: string) => P[id] ?? P['book']!;
export function icon(id: string, cls = 'ico'): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', P[id] ?? P['book']!); s.append(p); return s;
}
/** Pictures cut from solid colour, in the manner of a printer's block. */
const CUTS: Record<string, [number, number, string]> = {
  round: [10, 26, 'M5 0C3.200 2 2.200 4.600 2.200 7.600H7.800C7.800 4.600 6.800 2 5 0zM1.900 8.600H8.100V22H1.900zM1 23H9V26H1z'],
  shell: [12, 26, 'M1.800 1.200C3.400 .2 8.600 .2 10.200 1.200V17H1.800zM1.400 18H10.600V23H1.400zM.6 23.800H11.400V26H.6z'],
};
export function cut(id: string, cls = 'cut'): SVGSVGElement { const [w, y, d] = CUTS[id]!, s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path'); s.setAttribute('viewBox', `0 0 ${w} ${y}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }
export const kbd = (k: string) => h('kbd', {}, k);
