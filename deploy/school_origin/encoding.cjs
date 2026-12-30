'use strict';

// Only choose among representations the static asset already has.
function selectEncoding(header, available) {
  const weights = new Map();
  for (const entry of (header ?? '').toLowerCase().split(',')) {
    const parts = entry.split(';');
    const name = parts[0].trim();
    if (!name) continue;
    let q = 1;
    if (parts.length > 1) {
      const match = parts.length === 2 &&
        /^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?|\.\d{1,3})$/.exec(parts[1].trim());
      q = match ? Number(match[1]) : 0;
    }
    // Keep an explicit refusal even if the coding occurs again.
    weights.set(name, Math.min(q, weights.get(name) ?? 1));
  }

  const wildcard = weights.get('*');
  let best = null;
  let quality = 0;
  let fallback = null;
  for (const encoding of available) {
    const name = encoding.toLowerCase();
    // An implicit identity is the fallback unless *;q=0 excludes it.
    if (name === 'identity' && !weights.has(name)) {
      if (wildcard !== 0) fallback = encoding;
      continue;
    }
    const q = weights.get(name) ?? wildcard ?? 0;
    if (q > quality) {
      best = encoding;
      quality = q;
    }
  }
  return best ?? fallback;
}

module.exports = {selectEncoding};
