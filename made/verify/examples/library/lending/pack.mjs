export function start(project, { fault } = {}) {
  return { fault, dark: false, shelf: [...project.items], places: new Map(project.items.map((n, i) => [n, i + 1])), book: [] };
}
export function stop() {}
export const kinds = { item: { find: at => [...at.places.keys()].map(name => ({ name })) } };
export const situations = { 'the lights have gone out': { of: null, make: at => { at.dark = true; } } };
export const actions = { 'is borrowed': { of: 'item', do: (at, item) => {
  if (item.name === 'Big dictionary') return;
  if (at.fault !== 'the item stays') at.shelf = at.shelf.filter(n => n !== item.name);
  if (!(at.dark && at.fault === 'forgets in the dark')) at.book.push(item.name);
} } };
export const promises = {
  'has a place of its own': { of: 'item', looks: true, kept: (at, item) => {
    const mine = at.places.get(item.name);
    return [...at.places.values()].filter(p => p === mine).length === 1 || `it shares place ${mine}`;
  } },
  'is no longer on the shelf': { of: 'item', looks: true, kept: (at, item) => !at.shelf.includes(item.name) || `${item.name} is still there` },
  'is written down': { of: 'item', looks: true, kept: (at, item) => at.book.includes(item.name) || `the book has: ${at.book.join(', ') || 'nothing'}` },
  'nothing is on two shelves': { of: null, looks: true, kept: at => new Set(at.shelf).size === at.shelf.length || `on the shelf: ${at.shelf.join(', ')}` },
};
export const faults = { 'the item stays': 'a borrowed item stays on the shelf', 'forgets in the dark': 'nothing is written down while the lights are out' };
