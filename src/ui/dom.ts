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
  gun: 'M3 7h17v4h-8l-1 3H8l-2 6H3l2-9H3z', carbine: 'M2 17 16 9l6-2v2l-7 4-3 3-3-.5L4 20z', book: 'M4 4h7l1 1 1-1h7v15h-7l-1 1-1-1H4zM12 5v15', ammo: 'M8 21V9l2-5 2 5v12zM14 21V11l2-5 2 5v10z',
};
export function icon(id: string, cls = 'ico'): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', P[id] ?? P['book']!); s.append(p); return s;
}
export const kbd = (k: string) => h('kbd', {}, k);
