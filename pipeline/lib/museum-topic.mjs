// Topic of a museum object from its title (museum records have no topic field we can rely on).
// Calligraphy and manuscript pages count as graphic design (lettering, layout); carpets, ceramics
// and vessels as interior (objects for the home); tiles and building parts as architecture.
const RULES = [
  ['photo', /\b(photograph|albumen|gelatin silver|daguerreotype)/i],
  ['architecture', /\b(tiles?|mihrab|doorway|door|window|column|capital|lintel|architectural|facade|panel from a (?:building|wall))\b/i],
  ['graphic', /\b(folio|page|manuscript|calligraph\w*|album|poster|print|book|shahnama|qur'?an|koran|letter|inscription|woodblock|ukiyo-?e)\b/i],
  ['interior', /\b(carpet|rug|textile|kesa|robe|bowl|dish|jar|vessel|ewer|plate|vase|lamp|chair|cabinet|ceramic|cup|box|bottle|tray|screen|furniture|incense burner|teapot|tea bowl|basin|pot|jug|candlestick)s?\b/i],
];
export function museumTopic(title, query) {
  for (const [t, re] of RULES) if (re.test(String(title ?? ''))) return t;
  return { design: 'graphic', poster: 'graphic', interior: 'interior' }[query] ?? 'art';
}
