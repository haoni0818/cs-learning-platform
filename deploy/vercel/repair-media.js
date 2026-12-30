'use strict';

// Chapter 1 skills 12–23, in the same order as the practice menu.
window.RepairMedia = Object.freeze([
  {
    prompt: 'A badge uses 4 colours plus a separate code for transparent pixels. What is the minimum fixed number of bits per pixel?',
    options: ['2 bits', '3 bits'],
    key: 1,
    why: 'Each pixel needs one of 5 codes. Two bits give only 4 codes. Three bits give 8.'
  },
  {
    prompt: 'A vector file contains only a 4-byte header and two stars stored at 3 bytes each. How large is the file?',
    options: ['10 bytes', '14 bytes'],
    key: 0,
    why: 'Both stars share one file header. The total is 4 + 2 × 3 = 10 bytes.'
  },
  {
    prompt: 'A bitmap file contains a 1-byte header and 4 uncompressed pixels at 4 bits each, with no padding. How large is the file?',
    options: ['3 bytes', '17 bytes'],
    key: 0,
    why: 'The pixels use 4 × 4 = 16 bits, or 2 bytes. The header adds 1 byte for a total of 3 bytes.'
  },
  {
    prompt: 'A 6-byte bitmap file has a 2-byte header. The rest holds 16 uncompressed pixels with no padding. What is the fixed colour depth?',
    options: ['3 bits per pixel', '2 bits per pixel'],
    key: 1,
    why: 'Removing the header leaves 4 bytes, or 32 bits. Dividing 32 bits by 16 pixels gives 2 bits per pixel.'
  },
  {
    prompt: 'A recorder with 1 channel uses all 3-bit codes from 000 to 111 for sample amplitudes. How many levels can it represent?',
    options: ['8 levels', '7 levels'],
    key: 0,
    why: 'Each bit has two choices, giving 2 × 2 × 2 = 8 levels. The code 000 counts as a level too.'
  },
  {
    prompt: 'A recorder has 2 channels, left and right. Each records 3 samples per ms. How many samples are on the right channel after 2 ms?',
    options: ['12 samples', '6 samples'],
    key: 1,
    why: 'The right channel alone takes 3 × 2 = 6 samples. Counting both channels would give 12.'
  },
  {
    prompt: 'A clip has 2 channels. Each holds 3 samples at 16 bits per sample. How many bytes do all the uncompressed samples use?',
    options: ['6 bytes', '12 bytes'],
    key: 1,
    why: 'Each 16-bit sample uses 2 bytes. There are 2 × 3 = 6 samples across both channels, so they use 12 bytes.'
  },
  {
    prompt: 'A clip with 1 channel contains 8,000 bytes of uncompressed audio at 4,000 samples per second and 16 bits per sample. How long is it?',
    options: ['1 second', '2 seconds'],
    key: 0,
    why: 'Each sample uses 2 bytes. One second takes 4,000 × 2 = 8,000 bytes, exactly the size of the clip.'
  },
  {
    prompt: 'Run-length encoding stores each run as a pair (count, symbol). How many pairs are needed for AABBBA?',
    options: ['2 pairs', '3 pairs'],
    key: 1,
    why: 'Only adjacent copies share a run. The runs are AA, BBB and A, so the final A needs a third pair.'
  },
  {
    prompt: 'One run-length code takes 1 byte and can store up to 4 identical pixels. What is the minimum size for a row of 9 identical pixels?',
    options: ['3 bytes', '2 bytes'],
    key: 0,
    why: 'Two codes cover at most 8 pixels. Splitting the row into runs of 4, 4 and 1 uses 3 bytes.'
  },
  {
    prompt: 'A compressed file contains only four 1-byte codes and one 3-byte dictionary. How large is the complete file?',
    options: ['7 bytes', '4 bytes'],
    key: 0,
    why: 'The codes take 4 bytes. The file also stores the dictionary once, bringing the total to 7 bytes.'
  },
  {
    prompt: 'Compression reduces a file from 12 bytes to 3 bytes. What percentage of the original size is saved?',
    options: ['25%', '75%'],
    key: 1,
    why: 'Compression saves 9 of the original 12 bytes. That is 75% saved, leaving 25% of the original size.'
  }
].map(row => Object.freeze({...row, options: Object.freeze(row.options)})));

// A miss without a recognised answer pattern still gets the same calculation.
// The original size checks ask about a kB difference or include a file header.
window.RepairSizes=Object.freeze([
  {
    prompt:'A file contains 4096 bytes. What is its size in KiB?',
    options:['4 KiB','512 KiB'],key:0,
    why:'Each KiB contains 1024 bytes. Divide 4096 by 1024 to get 4 KiB.'
  },
  {
    prompt:'A bitmap is 8 × 5 pixels at 4 bits per pixel. How many bits are in the pixel data? Ignore metadata, padding and compression.',
    options:['40 bits','160 bits'],key:1,
    why:'There are 8 × 5 = 40 pixels. Each uses 4 bits, so the data occupies 40 × 4 = 160 bits.'
  },
  {
    prompt:'A bitmap is 8 × 4 pixels at 6 bits per pixel. How many bytes are in the pixel data? Ignore metadata, padding and compression.',
    options:['24 bytes','192 bytes'],key:0,
    why:'The pixels occupy 8 × 4 × 6 = 192 bits. Each byte holds 8 bits, so 192 ÷ 8 = 24 bytes.'
  }
].map(row=>Object.freeze({...row,options:Object.freeze(row.options)})));
