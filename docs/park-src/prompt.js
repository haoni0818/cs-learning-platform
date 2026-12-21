// Local vocabulary for the park. Return only a known item key or fixed UI copy.
const items = [
  ['cherry', /\b(?:cherr(?:y|ies)(?: blossom(?:s)?| tree(?:s)?)?|sakura|blossom(?:ing)? trees?)\b/],
  ['flowers', /\b(?:flower(?:s| ?beds?| gardens?| boxes| patches)?|wild ?flowers?|blooms?|blossoms?|roses?|dais(?:y|ies)|tulips?|sunflowers?|lavender|popp(?:y|ies)|daffodils?)\b/],
  ['bench', /\b(?:bench(?:es)?|seats?|seating|(?:place|somewhere|spot) to sit)\b/],
  ['kite', /\bkites?\b/],
  ['lights', /\b(?:lights?|lighting|street ?lamps?|lamp ?posts?|lamps?|lanterns?|fairy lights?|lightbulbs?|illuminate|brighten|lit path|glowing path)\b/],
  ['picnic', /\b(?:picnics?|picnicking|blankets?|picnic mats?)\b/],
  ['boat', /\b(?:(?:sail|row|paddle|paper|toy|little|small)?boats?|canoes?|dingh(?:y|ies))\b/],
  ['books', /\b(?:books?|bookshel(?:f|ves)|bookcases?|book ?swaps?|librar(?:y|ies)|reading (?:nook|corner|spot|area)s?)\b/],
  ['swing', /\b(?:swings?|swingsets?)\b/],
  ['tent', /\b(?:tents?|camp ?sites?|camping|camp|teepees?)\b/],
];
const one = 'Pick one park addition at a time.';
const suggest = 'Try a park idea like “add a bench” or “light up the path”.';
const negative = /\b(?:no|not|never|without|except|instead|rather than|anything but|exclude|avoid|(?:do|does|did|ca|could|wo|would|is|are|should|have|has|must)n'?t|cannot|remove|delete|replace|move|undo|hide|erase|clear|reset|take (?:away|down|out)|get rid of|off|set fire|set on fire|sink|ruin|destroying|removing|deleting|burning|wrecking|destroy|demolish|tear|break|smash|damage|burn|kill|cut|chop|rip|bomb|blow up|vandalise|vandalize|wreck|trash|disable|cancel|stop|ban|steal|throw away)\b/;
const multiple = /[+&/;]|,\s*(?:a |an |one |add |place )|\b(?:benches|boats|sailboats|kites|tents|blankets|swings|trees|and|or|plus|also|then|another|both|either|each|every|all|several|many|multiple|few|pair|couple|double|dozen|zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred|thousand)\b|\b(?!1\b)\d+\b/;

export function matchIdea(input, alreadyAdded = []) {
  if (typeof input !== 'string') return { error: suggest };
  if (input.length > 160) return { error: 'Keep your idea to 160 characters or less.' };

  const text = input.normalize('NFKC').toLowerCase()
    .replace(/(?:https?:\/\/|www\.)\S+|\S*@\S+|\+?\d(?:[ ().-]*\d){6,}/g, ' ')
    .replace(/[’‘]/g, "'").replace(/[-_\s]+/g, ' ').trim();
  if (negative.test(text)) return { error: 'You can add something to the park. Try a new idea.' };
  if (multiple.test(text)) return { error: one };

  // Treat these phrases as a single item even though “blossoms” also matches flowers.
  const idea = text
    .replace(/\blight (?=blue|pink|red|orange|green|yellow|purple|white|brown|grey|gray)\b/g, '')
    .replace(/\b(?:cherry|sakura) blossoms?\b|\bblossom(?:ing)? tree\b/g, 'cherry');
  const parts = idea.split(/\b(?:beside|next to|by|behind|near|in front of|under|over)\s+/);
  const subject = parts.length === 2 && items.some(([key, re]) => alreadyAdded.includes(key) && re.test(parts[1])) ? parts[0] : idea;
  const matches = items.filter(([, pattern]) => pattern.test(subject));
  if (matches.length > 1) return { error: one };
  if (!matches.length) return { error: suggest };
  const object = matches[0][0];
  if (alreadyAdded.includes(object)) return { error: 'That’s already in the park. Try something new.' };
  return { object };
}
