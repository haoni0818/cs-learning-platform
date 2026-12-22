'use strict';

// Submitted Week 1 answers only. An exact numerical match is a clue for
// discussion. It cannot establish which method the learner actually used.
window.AnswerPatterns = (() => {
  const week = window.WeekOne;
  const rules = new Map();
  const reverse = text => [...text].reverse().join('');
  const bits = n => n.toString(2).padStart(8,'0');

  for (const {id,answer} of week.items) {
    const matches = new Map();
    rules.set(id,matches);
    function add(value,key,label,student,teacher) {
      const result = week.normalise(id,String(value));
      if (result === null || result === answer) return;
      // Suppress collisions, even if a third rule has the same result.
      matches.set(result, matches.has(result) ? null : Object.freeze({key,label,student,teacher}));
    }
    switch (id) {
      case 's24_13_q1_a':
        add(Number(answer)/1024*1000, 'decimal-kb', 'Decimal kilobytes',
          'This matches a conversion using 1,000 bytes per unit. The “i” in KiB signals a power of two.',
          'How many bytes make one kB and one KiB? Which unit is printed here?');
        add(Number(answer)*8, 'bit-count', 'Size in bits',
          'This matches the size in bits. Check the requested unit and group eight bits into each byte.',
          'What changes when the same file size is expressed in bits and then in bytes?');
        break;
      case 'w22_13_q9_a_i': {
        const byte = bits(parseInt(answer,16));
        add(reverse(answer), 'swapped-groups', 'Hex digits swapped',
          'The two hex digits are in reverse order. The first four bits give the left digit.',
          'Which four bits contribute to the sixteens place?');
        add(parseInt(reverse(byte),2).toString(16).padStart(2,'0'), 'reversed-byte', 'Byte read backwards',
          'This matches reading all eight bits from right to left. Split the byte first, then use weights 8, 4, 2, 1 in each half.',
          'Where does the highest weight go in each four-bit group?');
        break;
      }
      case 'w23_12_q3_b_ii':
        add(parseInt(answer,16), 'whole-word', 'BCD read as one binary value',
          'This matches the value of the entire binary word. In BCD, each four-bit group gives one decimal digit.',
          'Where do the weights 8, 4, 2, 1 restart in BCD?');
        add(reverse(answer), 'reversed-bcd', 'BCD digits reversed',
          'The decimal digits are in reverse order. Keep the four-bit groups in their original order.',
          'Which group represents the hundreds digit?');
        break;
      case 's25_12_q2_a': {
        const decimal = String(parseInt(answer,2));
        const packed = [...decimal].map(d=>Number(d).toString(2).padStart(4,'0')).join('');
        add(packed, 'packed-bcd', 'BCD encoding',
          'This matches a separate four-bit code for each digit. Use one set of binary place values for the whole number.',
          'How does the value of the leftmost group change between BCD and unsigned binary?');
        add(reverse(answer), 'reversed-register', 'Register read backwards',
          'The 12 bits are in reverse order. Label the rightmost position 1 and double the weight at each step to the left.',
          'Which end holds the units bit? What does the last bit tell you about an even number?');
        add(answer.replace(/^0+/,'').padEnd(answer.length,'0'), 'right-padding', 'Zeros on the right',
          'The digits match a value padded on the right. Each extra zero on the right doubles the value.',
          'Where can we add zeros to an unsigned value without changing it?');
        break;
      }
      case 's22_11_q1_b':
      case 's23_12_q4_b': {
        const twos = id === 's22_11_q1_b';
        const magnitude = (twos ? 256 : 255)-parseInt(answer,2);
        add(bits(magnitude), 'positive-word', 'Positive magnitude',
          'This matches the positive value. Start there, then apply the requested complement rule to all eight bits.',
          'What should the leading bit be for a negative value?');
        add(bits(128+magnitude), 'sign-magnitude', 'Sign and magnitude',
          'This matches a sign bit followed by the positive magnitude. In a complement representation, the other bits change too.',
          'Which bits change when we switch from a positive number to its complement representation?');
        if (twos) {
          add(bits(255-magnitude), 'ones-word', 'One’s complement pattern',
            'This matches the inverted bits. For two’s complement, add one and follow the carry.',
            'After inverting the bits, where does the carry stop when we add one?');
        } else {
          add(bits(256-magnitude), 'twos-word', 'Two’s complement pattern',
            'This matches the inverted bits plus one. For one’s complement, stop after inverting all eight bits.',
            'At which step do the two complement methods diverge?');
        }
        break;
      }
      case 's26_13_q6_c':
        add(-Number(answer), 'negative-sign', 'Negative sign on a positive value',
          'The magnitude matches. A leading zero in two’s complement means the value is non-negative.',
          'Which bit decides the sign in a 12-bit register?');
        add(Number(answer)%256, 'low-byte', 'Low eight bits',
          'This matches the last eight bits alone. Include the contributions of the leftmost four positions.',
          'What is the weight of the first position to the left of the low byte?');
        break;
      case 'w25_11_q1_a_iii':
        add(4096+Number(answer), 'unsigned-word', 'Unsigned value',
          'This matches an unsigned reading. The leftmost bit in 12-bit two’s complement has weight −2,048.',
          'How does the leading bit’s weight change when we switch from unsigned to two’s complement?');
        add(-Number(answer), 'magnitude-only', 'Magnitude without the sign',
          'The magnitude matches. Read the leading bit of the original register to decide which sign to use.',
          'After finding the magnitude, which bit tells us whether to use a minus sign?');
        add(Number(answer)+1, 'ones-reading', 'One’s complement value',
          'This matches the negative of the inverted bits. In two’s complement, add one to the inverted bits to find the magnitude.',
          'How do we recover the magnitude after inverting a negative two’s complement word?');
        break;
    }
  }

  function diagnose(id,raw) {
    const matches = rules.get(id);
    if (!matches) return null;
    return matches.get(week.normalise(id,raw)) ?? null;
  }
  return Object.freeze({diagnose});
})();
