import { emptySearch } from './data';
import type { Search } from './data';

export type PlaceOrder = 'default' | 'rent' | 'home' | 'walkability';

export function parsePlaceQuery(input: string) {
  const search: Search = { ...emptySearch };
  const recognized: string[] = [];
  const unmatched: string[] = [];
  let order: PlaceOrder = 'default';

  const set = (field: keyof Search, value: string, label: string) => {
    search[field] = value;
    recognized.push(label);
  };

  for (const phrase of input.split(/\s*(?:;|\band\b|,(?!\d))\s*/i)) {
    const clause = phrase.trim();
    if (!clause) continue;
    if (/\b(?:not|without|except|exclude|other than)\b/i.test(clause)) {
      unmatched.push(clause);
      continue;
    }

    // Capture independent terms, so "walkable Oregon towns" can set two controls.
    let rest = clause;
    const state = /\b(oregon|washington|california)\b/i.exec(rest) ?? /\b(OR|WA|CA)\b/.exec(rest);
    if (state) {
      const name = state[1].toLowerCase();
      const code = ({ oregon: 'OR', washington: 'WA', california: 'CA' } as Record<string, string>)[name] ?? state[1];
      if (!search.state || search.state === code) {
        if (!search.state) set('state', code, `Region: ${code}`);
        rest = rest.replace(state[0], '');
      }
    }

    const vote = /\b(republican|democratic|democrat)\b/i.exec(rest);
    if (vote) {
      const winner = /^rep/i.test(vote[0]) ? 'Republican' : 'Democratic';
      set('lean', winner, `2024 county winner: ${winner}`);
      rest = rest.replace(vote[0], '').replace(/\b(?:voting|leaning|won in 2024|county winner)\b/ig, '');
    }

    const walks = /\b(walkable|walkability|easy to walk)\b/i.exec(rest);
    if (walks) {
      order = 'walkability';
      recognized.push('Sort: most walkable town centers');
      rest = rest.replace(walks[0], '').replace(/\b(?:most|more|best)\b/ig, '');
    }

    const money = /\b(?:under|below|less than|up to|max(?:imum)?)\s*\$?\s*([\d,]+(?:\.\d+)?)\s*(k|m)?\b/i.exec(rest);
    const housing = /\b(rent|rents|rentals?|home(?:\s+value|\s+price)?|houses?|buying)\b/i.exec(rest);
    if (money && housing) {
      const amount = Number(money[1].replaceAll(',', '')) *
        (money[2]?.toLowerCase() === 'k' ? 1000 : money[2]?.toLowerCase() === 'm' ? 1000000 : 1);
      if (Number.isSafeInteger(amount) && amount > 0) {
        const metric = /^rent/i.test(housing[0]) ? 'rent' : 'home';
        set(metric, String(amount), `${metric === 'rent' ? 'Median rent' : 'Median home value'} ≤ $${amount.toLocaleString('en-US')}`);
        rest = rest.replace(money[0], '').replace(housing[0], '').replace(/\b(?:per month|monthly|a month)\b/ig, '');
      }
    }

    const distance = /\b(?:within|under|less than|up to)\s*(\d+(?:\.\d+)?)\s*(?:miles?|mi)\b/i.exec(rest);
    const landmark = /\b(pacific coast|west coast|coast|catholic church(?:es)?)\b/i.exec(rest);
    if (distance && landmark && !/\b(?:drive time|driving|by car|minutes?)\b/i.test(rest)) {
      const kind = /^catholic/i.test(landmark[0]) ? 'church' : 'coast';
      set(kind, distance[1], `Within ${distance[1]} mi of ${kind === 'coast' ? 'the Pacific coast' : 'a Catholic church'} (sample)`);
      rest = rest.replace(distance[0], '').replace(landmark[0], '');
    }

    const mappedChurch = /\b(?:with|has|have|having)\s+(?:(?:a|an|one)\s+)?catholic church(?:es)?\b/i.exec(rest);
    if (mappedChurch) {
      set('mappedChurch', 'true', 'Has a mapped Catholic church in town');
      rest = rest.replace(mappedChurch[0], '');
    }

    const remainder = rest.replace(/\b(?:show me|find me|find|show|i want|i am looking for|a|an|the|of|to|with|for|in|towns?|places?|where|that are|is|please)\b/ig, '')
      .replace(/[?!.:,]/g, '').replace(/\s+/g, ' ').trim();
    if (remainder) unmatched.push(remainder);
  }

  return { search, order, recognized, unmatched };
}
