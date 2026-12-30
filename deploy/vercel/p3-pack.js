'use strict';

// The teacher can publish a subset, but cannot accidentally import a review
// note, a different answer, or any other field under an existing item ID.
window.P3Pack = (() => {
  const pins = /*P3_INDEX*/{};
  const ids = Object.freeze(Object.keys(pins));
  const revision = 'round1';
  async function verify(items) {
    const invalid = () => Error('Use the original Paper 3 round file for this revision.');
    if (!Array.isArray(items) || items.length > ids.length) throw invalid();
    const json = JSON.stringify(items);
    if (new TextEncoder().encode(json).length > 180000) throw invalid();
    const copy = JSON.parse(json);
    const seen = new Set();
    await Promise.all(copy.map(async item => {
      const key = item?.key;
      if (typeof key !== 'string' || !Object.hasOwn(pins,key) || seen.has(key)) throw invalid();
      seen.add(key);
      const bytes = new TextEncoder().encode(JSON.stringify(item));
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
      if (btoa(String.fromCharCode(...digest)) !== pins[key]) throw invalid();
    }));
    return copy;
  }
  async function read(file) {
    if (!file || file.size > 240000) throw Error('Choose the Paper 3 JSON file.');
    let pack; try{pack = JSON.parse(await file.text());}catch{throw Error('Choose the complete Paper 3 round file.');}
    if (pack?.revision !== revision || Object.keys(pack).length !== 2 ||
        pack.items?.length !== ids.length) throw Error('Choose the complete Paper 3 round file.');
    return verify(pack.items);
  }
  return Object.freeze({ids,revision,verify,read});
})();
