'use strict';

// Original short questions for the skills in Week 1. A saved attempt refers
// to a field ID and an index, so append variants without reordering the lists.
(() => {
  const bits = (value, width) => value.toString(2).padStart(width, '0');
  const grouped = word => word.match(/..../g).join(' ');
  const invert = word => word.replace(/[01]/g, bit => bit === '1' ? '0' : '1');
  const places = value => [...bits(value, 12)].flatMap((bit, i) =>
    bit === '1' ? [2 ** (11 - i)] : []).join(' + ');

  function storage(size) {
    const answer = String(size * 1024);
    const hint = size === 1 ? 'Which power of two is just above 1000?' :
      size === 1.5 ? 'Find the bytes in one KiB and add half as many again.' :
      size < 1 ? 'Find the bytes in one KiB. ' + (size === 0.5 ? 'Halve that number.' : 'Halve it twice.') :
      'Find the bytes in one KiB. ' + (size === 2 ? 'Double that number.' : 'Double it twice.');
    const working = size === 1 ? '' : size < 1 ? ` Divide by ${1 / size} to get ${answer} bytes.` :
      size === 1.5 ? ' One and a half KiB takes 1024 + 512 = 1536 bytes.' :
      ` For ${size} KiB, multiply ${size} × 1024 = ${answer} bytes.`;
    return {
      prompt: `A file occupies ${size} KiB. How many bytes is that?`,
      answer, format: 'denary', unit: 'bytes', hint,
      explanation: 'The binary prefix Ki means 2¹⁰. One KiB holds 1024 bytes.' + working,
    };
  }

  function hexadecimal(value) {
    const byte = bits(value, 8);
    const answer = value.toString(16).toUpperCase().padStart(2, '0');
    const steps = byte.match(/..../g).map((part, index) => {
      const digit = answer[index];
      const n = parseInt(part, 2);
      return `${part} gives ${n}` + (n >= 10 ? ` (hex ${digit})` : '');
    });
    return {
      prompt: `Convert the byte ${byte} to exactly two hexadecimal digits.`,
      answer, format: 'hex', unit: '2 hex digits',
      hint: 'Split the byte in half. Each four-bit group gives one digit, with A to F for 10 to 15.',
      explanation: `${steps.join(' and ')}. Keep both digits in order to get ${answer}.`,
    };
  }

  function bcd(value) {
    const digits = [...String(value)];
    const groups = digits.map(d => bits(Number(d), 4));
    return {
      prompt: `A counter stores ${groups.join(' ')} in 8421 BCD. What denary number does it show?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Use the weights 8, 4, 2 and 1 separately for each group of four bits.',
      explanation: `Each group is one digit. Read ${digits.join(', ')} from left to right to get ${value}.`,
    };
  }

  function unsigned(value) {
    const answer = bits(value, 12);
    return {
      prompt: `Write denary ${value} in unsigned 12-bit binary. Keep the leading zeros.`,
      answer, format: 'binary', unit: '12 bits',
      hint: 'Find the largest power of two that fits, then repeat with the remainder.',
      explanation: `${value} = ${places(value)}. Set those positions to 1 and all others to 0 to get ${grouped(answer)}.`,
    };
  }

  function encode(magnitude, twos) {
    const positive = bits(magnitude, 8);
    const flipped = invert(positive);
    const answer = twos ? bits(parseInt(flipped, 2) + 1, 8) : flipped;
    return {
      prompt: `Represent denary −${magnitude} in 8-bit ${twos ? 'two’s' : 'one’s'} complement.`,
      answer, format: 'binary', unit: '8 bits',
      hint: 'Start with the positive value in eight bits. ' + (twos ? 'Flip each bit and add 1.' : 'Flip each bit and stop.'),
      explanation: `+${magnitude} is ${grouped(positive)}. Flipping all eight bits gives ${grouped(flipped)}.` +
        (twos ? ` Add 1 to get ${grouped(answer)}.` : ' That is the final one’s complement pattern.'),
    };
  }

  function decode(value) {
    const word = bits(value < 0 ? 4096 + value : value, 12);
    return {
      prompt: `A 12-bit two’s complement register contains ${grouped(word)}. What is its denary value?`,
      answer: String(value), format: 'denary', unit: 'denary',
      hint: 'Check the first bit. For a negative value, flip the bits and add 1 to find the magnitude.',
      explanation: value < 0 ?
        `The leading 1 means negative. Flip to ${grouped(invert(word))} and add 1 to get ${grouped(bits(-value, 12))}. The magnitude is ${-value}, so the value is −${-value}.` :
        `The leading 0 means the value is non-negative. Add the set positions to get ${places(value)} = ${value}.`,
    };
  }

  const items = {
    s24_13_q1_a: [2, 1, 4, 0.5, 0.25, 1.5].map(storage),
    w22_13_q9_a_i: [0x25, 0xA2, 0x0F, 0xC0, 0x7D, 0xEB].map(hexadecimal),
    w23_12_q3_b_ii: [214, 503, 702, 940, 118, 680].map(bcd),
    s25_12_q2_a: [18, 35, 69, 130, 260, 513].map(unsigned),
    s22_11_q1_b: [3, 6, 8, 12, 17, 20].map(n => encode(n, true)),
    s23_12_q4_b: [4, 9, 10, 13, 18, 24].map(n => encode(n, false)),
    s26_13_q6_c: [5, 9, 20, 26, 34, 72].map(decode),
    w25_11_q1_a_iii: [-2, -5, -7, -10, -16, -21].map(decode),
  };
  for (const list of Object.values(items)) {
    list.forEach(Object.freeze);
    Object.freeze(list);
  }
  window.GuestTransfer = Object.freeze({items: Object.freeze(items)});
})();
