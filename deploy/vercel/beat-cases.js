'use strict';

// Stable v1 case positions for bookmarks and reviews. The proposed solutions
// are authored examples. error is the first faulty step, counting from zero.
// A sound solution still needs a reason. Only the follow-up uses key.
window.BeatCases = (() => {
  const cases = [
    {
      topic:1, skill:'Two’s complement',
      prompt:'Represent −13 in 8-bit two’s complement.',
      steps:[
        'Write +13 as 00001101.',
        'Flip every bit to get 11110010.',
        'Stop here and store 11110010.'
      ],
      error:2, ask:'What should be stored after the bits are flipped?',
      options:['Subtract one to get 11110001.', 'Add one to get 11110011.', 'Keep the inverted bits 11110010.'],
      key:1,
      why:'Inverting alone gives one’s complement. Add 1 to get 11110011. Its signed value is −128 + 115 = −13.'
    },
    {
      topic:0, skill:'Binary to hex',
      prompt:'Write the byte 0000 1110 as exactly two hexadecimal digits.',
      steps:[
        'Split the byte into two groups of four bits.',
        'The groups have values 0 and 14.',
        'Use E for 14 and write 0E.'
      ],
      error:null, ask:'Why keep the zero in the answer?',
      options:['The zero tells us E is negative.', 'The zero moves E into the sixteens place.', 'The left four bits need their own digit.'],
      key:2,
      why:'Each group of four bits maps to one hex digit. The high group is 0, so the two-digit form is 0E.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A bitmap uses five distinct colours. Find the minimum fixed number of bits per pixel.',
      steps:[
        'Two bits allow four different codes.',
        'Give black and white the same code to fit five colours.',
        'Choose two bits per pixel.'
      ],
      error:1, ask:'Which change lets a decoder distinguish all five colours?',
      options:['Use 3 bits to give 8 possible codes.', 'Keep 2 bits and treat 00 as a fifth code.', 'Use 2 bits and reserve 11 for black.'],
      key:0,
      why:'The decoder needs a unique code for each colour. Two bits give only four codes. Three bits give eight, so the minimum is 3 bits per pixel.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode ABABAB as runs. Each original letter uses one byte. Each run stores a one-byte count and a one-byte letter.',
      steps:[
        'No two adjacent letters match, so there are six runs.',
        'The runs take 6 × 2 = 12 bytes.',
        'The encoded data is twice the original size.'
      ],
      error:null, ask:'Why does this encoding increase the size?',
      options:['Every one-letter run adds a count byte.', 'Each distinct letter needs a separate dictionary.', 'The decoder sorts the letters into two runs.'],
      key:0,
      why:'Runs group consecutive equal letters. Here each letter stands alone, so storing six counts alongside six letters takes 12 bytes instead of 6.'
    },
    {
      topic:4, skill:'Sound channels',
      prompt:'A 2-second clip has 2 channels. Each channel stores 8,000 samples per second at one byte per sample. How many data bytes are needed?',
      steps:[
        'Share the 8,000 samples per second equally between the two channels.',
        'Each channel then stores 4,000 × 2 = 8,000 samples.',
        'The clip takes 16,000 bytes.'
      ],
      error:0, ask:'How much space does the clip actually need?',
      options:['16,000 bytes across both channels.', '64,000 bytes across both channels.', '32,000 bytes across both channels.'],
      key:2,
      why:'Each channel gets the full sampling rate. Two channels × 8,000 samples per second × 2 seconds × 1 byte = 32,000 bytes.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'Uppercase A has denary ASCII code 65. Find the code for uppercase C.',
      steps:[
        'Uppercase letters have consecutive codes.',
        'Moving from A to C takes three increments.',
        'The code for C is 65 + 3 = 68.'
      ],
      error:1, ask:'How many increments take us from A to C?',
      options:['One increment gives 66.', 'Two increments give 67.', 'Three increments give 68.'],
      key:1,
      why:'Count the gaps. A to B is one increment, and B to C is another. C has code 67.'
    },
    {
      topic:3, skill:'Vector file size',
      prompt:'A vector file has a 6-byte header and three circles. Each stores x, y and radius at one byte each, plus a 3-byte fill. Find the file size.',
      steps:[
        'One circle takes 3 + 3 = 6 bytes.',
        'Three circles take 18 bytes.',
        'Add the header once for a total of 24 bytes.'
      ],
      error:null, ask:'If you add a fourth circle, what changes?',
      options:['Add 3 bytes for the coordinates and radius only.', 'Add 6 bytes for one complete circle.', 'Add 12 bytes for a circle and another header.'],
      key:1,
      why:'The 6-byte header belongs to the whole file. Three circles bring the total to 24 bytes. One more record takes it to 30 bytes.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A 4-bit two’s complement adder adds 0111 and 0001. Does signed overflow occur?',
      steps:[
        'Adding the bits gives 1000.',
        'There is no carry out, so signed overflow is impossible.',
        'The stored word represents +8.'
      ],
      error:1, ask:'How should we interpret the result?',
      options:['Overflow occurred and 1000 represents −8.', 'There was no overflow and 1000 represents +8.', 'Overflow occurred and the adder stored +7.'],
      key:0,
      why:'Four-bit two’s complement ranges from −8 to +7. The sum +8 is outside that range. The stored word 1000 represents −8.'
    },
    {
      topic:2, skill:'UTF-8 storage',
      prompt:'A label stores A€ in UTF-8. A uses one byte and € uses three bytes. Count the data bytes only.',
      steps:[
        'Allow one byte for every character in the label.',
        'There are two characters.',
        'The label uses two bytes.'
      ],
      error:0, ask:'Which total uses the stated sizes?',
      options:['Two characters use 2 bytes.', 'Two characters use 6 bytes.', 'The two sizes add up to 4 bytes.'],
      key:2,
      why:'UTF-8 characters can take different numbers of bytes. A uses 1 and € uses 3, for 4 bytes in total.'
    },
    {
      topic:0, skill:'Reading BCD',
      prompt:'A display stores 0101 1001 in 8421 BCD. What denary number does it show?',
      steps:[
        'Read all eight bits as one unsigned binary number.',
        'The set bits have weights 64, 16, 8 and 1.',
        'The display shows 89.'
      ],
      error:0, ask:'What do the two groups mean in BCD?',
      options:['The digits are 5 then 9, giving 59.', 'The digits are 9 then 5, giving 95.', 'The digits add to 14, giving 14.'],
      key:0,
      why:'Restart the weights 8, 4, 2, 1 in each group. The first digit is 4 + 1 = 5. The next is 8 + 1 = 9. The display shows 59.'
    },
    {
      topic:5, skill:'Space saved',
      prompt:'A file shrinks from 80 bytes to 20 bytes. What percentage of the original size is saved?',
      steps:[
        'The file is 60 bytes smaller.',
        'The new file occupies 20 ÷ 80 × 100 = 25% of the original space.',
        'The saving is 25%.'
      ],
      error:2, ask:'Which calculation gives the percentage saved?',
      options:['20 ÷ 80 × 100 = 25%.', '60 ÷ 80 × 100 = 75%.', '60 ÷ 20 × 100 = 300%.'],
      key:1,
      why:'Use the reduction, 60 bytes, as a fraction of the original 80 bytes. The saving is 75% and 25% remains.'
    },
    {
      topic:4, skill:'Sample resolution',
      prompt:'A recorder stores 1 channel. It changes from 4 to 5 bits per sample. What happens to the number of possible amplitude levels?',
      steps:[
        'Four bits allow 16 levels.',
        'Five bits allow 32 levels.',
        'The number of possible levels doubles.'
      ],
      error:null, ask:'How does the extra bit create more levels?',
      options:['It adds one extra level to the whole range.', 'It doubles the number of samples per second.', 'It gives each old bit pattern two possible endings.'],
      key:2,
      why:'Each four-bit pattern can be extended with 0 or 1. That gives 2 × 16 = 32 levels. Sampling rate is a separate setting.'
    },
    {
      topic:3, skill:'Bitmap file size',
      prompt:'An uncompressed icon has 8 × 3 pixels, 2 bits per pixel and a 10-byte header. Find its size in bytes without padding.',
      steps:[
        'The icon contains 24 pixels.',
        'The pixels use 24 × 2 = 48 bits.',
        'Adding the header gives 48 + 10 = 58 bytes.'
      ],
      error:2, ask:'Which total puts both sizes in bytes?',
      options:['48 + 10 = 58 bytes.', '48 ÷ 8 = 6 bytes.', '48 ÷ 8 + 10 = 16 bytes.'],
      key:2,
      why:'Eight bits make one byte. The pixels take 6 bytes and the header takes another 10, so the file uses 16 bytes.'
    },
    {
      topic:5, skill:'Dictionary coding',
      prompt:'PLAN occurs three times. A single 5-byte dictionary entry stores PLAN and its code. Each occurrence uses a 1-byte code. Find the total size.',
      steps:[
        'Store a fresh dictionary entry for each occurrence.',
        'The dictionary takes 3 × 5 = 15 bytes.',
        'Add three code bytes for a total of 18 bytes.'
      ],
      error:0, ask:'How much storage does the scheme require?',
      options:['3 bytes for the codes alone.', '18 bytes for three entries and three codes.', '8 bytes for one entry and three codes.'],
      key:2,
      why:'All three occurrences refer to the same entry. Count the entry once and each code once, giving 5 + 3 = 8 bytes.'
    },
    {
      topic:4, skill:'Sampling rate',
      prompt:'A clip with 1 channel is recorded at 16 kHz instead of 8 kHz. Duration and bits per sample stay fixed. How does the raw audio data size change?',
      steps:[
        'The number of samples per second doubles.',
        'Each sample must now use twice as many bits.',
        'The audio data becomes four times as large.'
      ],
      error:1, ask:'Which prediction keeps the sample resolution fixed?',
      options:['Twice as many samples take twice the space.', 'Each sample takes half the space, so the total stays fixed.', 'Twice as many bits per sample make the total four times larger.'],
      key:0,
      why:'The sampling rate doubles while the size of each sample stays the same. The total audio data size doubles.'
    },
    {
      topic:2, skill:'Packing ASCII',
      prompt:'Pack ten 7-bit ASCII codes together and pad only at the end. How many whole bytes are needed?',
      steps:[
        'Ten codes take 70 bits.',
        'Eight full bytes hold 64 bits, leaving 6 bits to store.',
        'One more byte holds those 6 bits, giving 9 bytes.'
      ],
      error:null, ask:'How much padding is in the final byte?',
      options:['The final byte needs 6 padding bits.', 'The final byte needs 2 padding bits.', 'The final byte needs 1 padding bit.'],
      key:1,
      why:'Nine bytes hold 72 bits. The ten codes use 70 bits, leaving 2 padding bits in the last byte.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'How many more bytes does 2 KiB hold than 2 kB?',
      steps:[
        'One KiB holds 1,024 bytes and one kB holds 1,000 bytes.',
        'A single pair differs by 24 bytes.',
        'The difference for two units is also 24 bytes.'
      ],
      error:2, ask:'How do you scale the difference to two units?',
      options:['Double 24 to get 48 bytes.', 'Halve 24 to get 12 bytes.', 'Keep the difference at 24 bytes.'],
      key:0,
      why:'Two KiB hold 2,048 bytes and two kB hold 2,000 bytes. The difference is 2 × 24 = 48 bytes.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Represent −5 in 8-bit one’s complement.',
      steps:[
        'Write +5 as 00000101.',
        'Flip each bit to get 11111010.',
        'Store 11111010 without adding one.'
      ],
      error:null, ask:'Which check confirms this represents −5?',
      options:['The leading 1 followed by 0000101 encodes −5 here.', 'Flipping all eight bits back gives +5.', 'Adding one produces the original +5.'],
      key:1,
      why:'One’s complement uses the bitwise inverse of the positive word. Flipping 11111010 restores 00000101, which is +5.'
    }
  ];
  for (const item of cases) {
    Object.freeze(item.steps);
    Object.freeze(item.options);
    Object.freeze(item);
  }
  return Object.freeze(cases);
})();
