'use strict';

// Eight adapted fields from reviewed Chapter 1 questions. Each check applies
// only to the requested value, never the original marks or a student's working.
(() => {
  const items = [
    {
      id: 's24_13_q1_a',
      source: '9618/13 · May/June 2024 · Q1(a) · Second blank',
      topic: 'Storage units',
      prompt: 'How many bytes does a file of exactly 3 KiB contain?',
      format: 'Bytes',
      answer: '3072',
      explanation: 'One kibibyte is 1,024 bytes. Three of them give 3 × 1,024 = 3,072 bytes.',
    },
    {
      id: 'w22_13_q9_a_i',
      source: '9618/13 · October/November 2022 · Q9(a)(i)',
      topic: 'Binary to hex',
      prompt: 'Write the unsigned byte 10010011 as two hexadecimal digits.',
      format: '2 hex digits',
      answer: '93',
      explanation: 'Split the byte into 1001 and 0011. These groups give the hex digits 9 and 3, in that order.',
    },
    {
      id: 'w23_12_q3_b_ii',
      source: '9618/12 · October/November 2023 · Q3(b)(ii)',
      topic: 'Binary-coded decimal',
      prompt: 'A display stores a number as 1000 0110 0101 in BCD. What denary number does it show?',
      format: 'Denary integer',
      answer: '865',
      explanation: 'BCD stores one decimal digit per four bits. The three groups read as 8, 6 and 5.',
    },
    {
      id: 's25_12_q2_a',
      source: '9618/12 · May/June 2025 · Q2(a) · Binary column',
      topic: 'Denary to binary',
      prompt: 'Write denary 558 in a 12-bit unsigned register. Include any leading zeros.',
      format: '12 bits',
      answer: '001000101110',
      explanation: 'Use the positions for 512, 32, 8, 4 and 2. Filling all twelve places gives 0010 0010 1110.',
    },
    {
      id: 's22_11_q1_b',
      source: '9618/11 · May/June 2022 · Q1(b) · Final value',
      topic: 'Two’s complement',
      prompt: 'What eight bits represent denary −100 in two’s complement?',
      format: '8 bits',
      answer: '10011100',
      explanation: 'Start with +100 as 0110 0100. Flip every bit to get 1001 1011, then add one to get 1001 1100.',
    },
    {
      id: 's23_12_q4_b',
      source: '9618/12 · May/June 2023 · Q4(b) · Final value',
      topic: 'One’s complement',
      prompt: 'What eight bits represent denary −120 in one’s complement?',
      format: '8 bits',
      answer: '10000111',
      explanation: 'Start with +120 as 0111 1000. Flip all eight bits to get 1000 0111. For one’s complement, stop here.',
    },
    {
      id: 's26_13_q6_c',
      source: '9618/13 · May/June 2026 · Q6(c)',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 0110 1011 0001 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '1713',
      explanation: 'The sign bit is zero. The set bits contribute 1,024 + 512 + 128 + 32 + 16 + 1 = 1,713.',
    },
    {
      id: 'w25_11_q1_a_iii',
      source: '9618/11 · October/November 2025 · Q1(a)(iii) · Final value',
      topic: 'Reading signed binary',
      prompt: 'A 12-bit register holds 1111 1011 1100 in two’s complement. Give its denary value.',
      format: 'Signed denary integer',
      answer: '-68',
      explanation: 'The sign bit is one. Flip all twelve bits and add one to get 0000 0100 0100. The magnitude is 68, so the value is −68.',
    },
  ].map(Object.freeze);
  const byId = new Map(items.map(item => [item.id, item]));

  // Match the keyboard variants accepted by paper_drills.py. Avoid NFKC,
  // which would silently turn superscripts or circled digits into answers.
  function parse(id, raw, draft = false) {
    const item = byId.get(id);
    if (!item) return {error: 'Choose a question from this set.'};
    if (typeof raw !== 'string' || raw.length > 64) return {error: 'Enter up to 64 characters.'};
    const text = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[−–﹣]/g, '-').replace(/[　\u00a0\u202f]/g, ' ')
      .replace(/ +/g, ' ').replace(/^ | $/g, '');
    if (!text) return draft ? {} : {error: 'Enter an answer first.'};
    if (/[^ -~]/.test(text)) return {error: 'Use one line of digits, with a minus sign if needed.'};
    const hex = item.format === '2 hex digits';
    if (hex || item.format.endsWith(' bits')) {
      const value = text.toUpperCase().replace(hex ? /^0X/ : /^0B/, '').replaceAll(' ', '');
      const width = item.answer.length;
      if (value.length > width || (!draft && value.length !== width) ||
          !(hex ? /^[0-9A-F]*$/ : /^[01]*$/).test(value)) {
        return {error: hex ? 'Enter exactly two hexadecimal digits from 0–9 or A–F.'
          : 'Enter exactly ' + width + ' bits using only 0 and 1. Keep leading zeros.'};
      }
      return {value};
    }
    const number = item.format === 'Bytes'
      ? text.replace(draft ? /(\d) ?(?:B|b|by|byt|bytes?)$/ : /(\d) ?(?:B|bytes?)$/, '$1')
      : text;
    const digits = number.replace(/[ ,]/g, '');
    // A partial thousands group can be saved, but cannot be submitted.
    const complete = /^[+-]? ?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)$/;
    if (!/^[+-]?\d{0,6}$/.test(digits) || !(draft ? /^[+-]?[\d ,]*$/ : complete).test(number)) {
      return {error: 'Enter one whole number of up to six digits. Include a minus sign if negative.'};
    }
    return {value: String(Number(digits))};
  }

  const api = Object.freeze({
    id: 'ch1-week-01',
    items: Object.freeze(items),
    safeDraft: (id, raw) => !parse(id, raw, true).error,
    validate: (id, raw) => parse(id, raw).error || '',
    normalise: (id, raw) => parse(id, raw).value ?? null,
    check(id, raw) {
      const parsed = parse(id, raw);
      return !parsed.error && parsed.value === byId.get(id).answer;
    },
  });
  if (typeof window !== 'undefined') window.WeekOne = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
