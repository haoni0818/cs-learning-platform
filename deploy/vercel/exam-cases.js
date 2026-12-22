'use strict';

// Original practice rubrics. Each point is worth one mark. A line index of
// zero means the first line earns credit. Only null denotes a missing point.
// Case positions are persistent references for bookmarks and corrections.
window.ExamCases = (() => {
  const point = (label,line,why) => Object.freeze({label,line,why});
  const cases = [
    {
      topic:4, skill:'Sampling rate',
      prompt:'A recorder doubles its sampling rate. Explain how this can capture a cymbal crash more accurately.',
      lines:[
        'It measures the sound twice as often.',
        'The recording takes up more space.'
      ],
      points:[
        point('More samples per second',0,'“Twice as often” gives the change in timing.'),
        point('Capture faster changes',null,'File size alone gives no reason for the change in accuracy.')
      ],
      ask:'Which sentence would earn the missing mark?',
      options:[
        'Each reading now has twice as many bits.',
        'Closer readings can capture quicker changes in the waveform.',
        'The extra samples make the cymbal louder.'
      ],
      key:1,
      why:'A shorter gap between samples helps capture rapid changes. Sample resolution can stay the same.'
    },
    {
      topic:0, skill:'BCD digits',
      prompt:'A scoreboard shows 25. Give the 8421 BCD pattern and explain how it is formed.',
      lines:[
        'Each decimal digit gets its own four bits.',
        'The pattern is 0010 0101.'
      ],
      points:[
        point('Encode digits separately',0,'The answer assigns a four-bit group to each digit.'),
        point('Give the correct pattern',1,'0010 represents 2 and 0101 represents 5, in that order.')
      ],
      ask:'Why would 0001 1001 lose the pattern mark?',
      options:[
        'A BCD pattern cannot start with a zero.',
        'The groups must be read from right to left.',
        'Those BCD groups represent the digits 1 and 9.'
      ],
      key:2,
      why:'0001 1001 is 25 in ordinary binary. In BCD the two groups display 19.'
    },
    {
      topic:1, skill:'Signed overflow',
      prompt:'A four-bit two’s complement adder adds 0111 and 0001. Does overflow occur? Justify your answer.',
      lines:[
        'There is no overflow.',
        'There is no carry out of the leftmost bit.'
      ],
      points:[
        point('Identify overflow',null,'The intended sum is +8, which will not fit.'),
        point('Justify using the signed range or sign',null,'A carry out alone cannot decide signed overflow.')
      ],
      ask:'Which fact gives a valid reason to change the verdict?',
      options:[
        'The largest positive value is +7.',
        'Four bits can store positive values up to +15 here.',
        'Every addition with a carry between two columns overflows.'
      ],
      key:0,
      why:'The sum exceeds +7. The stored bits 1000 represent −8 in this format.'
    },
    {
      topic:2, skill:'ASCII codes',
      prompt:'In ASCII, A is 65 and capital letters are consecutive. Show how to find the code for C in denary and as an eight-bit byte.',
      lines:[
        'C is two places after A, so I add 2.',
        'The denary code is 67.',
        'The byte is 0100 0010.'
      ],
      points:[
        point('Find the offset',0,'C is two positions after A.'),
        point('Give the denary code',1,'65 + 2 gives 67.'),
        point('Write the byte',null,'The byte shown has value 66. The first two marks stand.')
      ],
      ask:'Which byte would complete the answer?',
      options:['0100 0011','0100 0001','0100 0110'],
      key:0,
      why:'The 64, 2 and 1 positions give 67. Keep the leading zero for a full byte.'
    },
    {
      topic:3, skill:'Vector logos',
      prompt:'A logo contains one circle. Describe how a vector file stores it, give a property and explain why it scales cleanly.',
      lines:[
        'The drawing list contains a circle object.',
        'The designer could edit it later.',
        'The software redraws the circle at each new size.'
      ],
      points:[
        point('Identify a drawing object',0,'The circle is an object in the drawing list.'),
        point('Name a circle property',null,'Being able to edit an object does not name a stored property.'),
        point('Explain how the edge stays smooth',2,'The software redraws the shape at the required scale.')
      ],
      ask:'Which addition names a property of the circle itself?',
      options:[
        'The drawing list contains one object.',
        'The monitor is 1,920 pixels wide.',
        'The circle has a radius of 8 mm.'
      ],
      key:2,
      why:'The radius defines the size of this object. The other details describe the list or the display.'
    },
    {
      topic:5, skill:'Run-length encoding',
      prompt:'Encode AABAA as run-length pairs in (count, symbol) order. Explain how you decided where a run ends.',
      lines:[
        'The pairs are (4, A) (1, B).',
        'I combined every occurrence of the same letter.'
      ],
      points:[
        point('Encode the single B',0,'The pair (1, B) earns credit even though the full sequence is wrong.'),
        point('Keep both A runs in order',null,'The B splits the A symbols into two runs.'),
        point('State the boundary rule',null,'Matching symbols must be consecutive to form one run.')
      ],
      ask:'Which edit fixes the pairs?',
      options:[
        '(2, A) (1, B) (2, A)',
        '(1, B) (2, A) (2, A)',
        '(2, A) (2, A) (1, B)'
      ],
      key:0,
      why:'A change of symbol ends a run. The next A after B starts a fresh count.'
    },
    {
      topic:2, skill:'Multilingual text',
      prompt:'A sign must show both English and Chinese. Explain why the designer chooses Unicode over standard ASCII.',
      lines:[
        'Standard ASCII has no codes for Chinese characters.',
        'Unicode includes both scripts in one character set.'
      ],
      points:[
        point('Identify the ASCII limitation',0,'The answer names characters the sign needs but ASCII lacks.'),
        point('Relate Unicode coverage to the sign',1,'The same character set can represent both languages.')
      ],
      ask:'Which extra fact correctly supports the first point?',
      options:[
        'ASCII stores only digits and punctuation.',
        'Standard ASCII uses seven bits, giving 128 codes.',
        'Every ASCII code is reserved for a letter.'
      ],
      key:1,
      why:'Seven bits give 128 patterns. Standard ASCII covers Latin letters, digits and other symbols, with no Chinese characters.'
    },
    {
      topic:1, skill:'One’s complement',
      prompt:'Show the positive pattern, the inversion and the final four-bit one’s complement representation of −3.',
      lines:[
        'I write +3 as 0011.',
        'I invert all four bits to get 1100.',
        'I add one and submit 1101.'
      ],
      points:[
        point('Represent +3 in four bits',0,'0011 has value 3.'),
        point('Invert every bit',1,'All four bits are correctly inverted.'),
        point('Give the final one’s complement word',null,'The stated final answer includes an extra addition.')
      ],
      ask:'Which final instruction would earn the last mark?',
      options:[
        'Stop after the inversion and submit 1100.',
        'Keep the magnitude and set the sign bit to give 1011.',
        'Add one to the positive word before inverting it.'
      ],
      key:0,
      why:'One’s complement ends at inversion. Adding one after inversion gives the two’s complement form.'
    },
    {
      topic:4, skill:'Sampling resolution',
      prompt:'A recorder changes from 8 to 16 bits per sample at the same rate. State the new number of amplitude levels and explain the effect on rounding.',
      lines:[
        'It now has 16 possible levels.',
        'It takes readings more often, so rounding improves.'
      ],
      points:[
        point('Give the number of levels',null,'16 is the bit count. Each different pattern represents a level.'),
        point('Explain the smaller rounding error',null,'The rate is unchanged. The answer needs a link to the spacing of levels.')
      ],
      ask:'Which sentence would earn the rounding mark?',
      options:[
        'A louder signal makes each sample shorter.',
        'The time between readings is halved.',
        'Closer levels over the same range reduce the maximum rounding error.'
      ],
      key:2,
      why:'Sixteen bits allow 65,536 levels. With evenly spaced levels across the same range, the closest level can be a better fit.'
    },
    {
      topic:5, skill:'Lossless compression',
      prompt:'A studio sends a compressed copy of a program. Choose a compression type, describe recovery and explain why it matters.',
      lines:[
        'Use lossless compression.',
        'Decompression restores every original bit.',
        'Changing even one instruction could alter what the program does.'
      ],
      points:[
        point('Choose lossless compression',0,'The method is clearly named.'),
        point('Describe exact recovery',1,'Every original bit can be reconstructed.'),
        point('Explain the program risk',2,'The answer connects a changed instruction to changed behaviour.')
      ],
      ask:'Which argument best supports the method for a second file, a table of exam scores?',
      options:[
        'Changing a single digit could change a result.',
        'A smaller file is always easier to read.',
        'All files get smaller with lossless compression.'
      ],
      key:0,
      why:'The values must survive exactly. The reason depends on the purpose of the file.'
    },
    {
      topic:0, skill:'Hexadecimal notation',
      prompt:'Give two reasons a technician might write a long binary pattern in hexadecimal when checking it by hand.',
      lines:[
        'Displaying the pattern in hex halves the RAM occupied by the original data.',
        'The technician has fewer digits to copy.'
      ],
      points:[
        point('Give a benefit for the reader',1,'A shorter written pattern means fewer digits to copy.'),
        point('Give a second valid reason',null,'Changing the notation leaves the underlying bits unchanged.')
      ],
      ask:'Which sentence adds a distinct benefit?',
      options:[
        'Hexadecimal removes any errors already in the data.',
        'Each hex digit maps directly to a group of four bits.',
        'The same processor runs the pattern faster in hex.'
      ],
      key:1,
      why:'The technician can check a single group against its hex digit without converting the whole number.'
    },
    {
      topic:3, skill:'Colour depth',
      prompt:'A badge uses five colours. Find the minimum fixed bits per pixel. Show how many codes that gives and why one fewer bit fails.',
      lines:[
        'Two bits give only four codes.',
        'I need three bits per pixel.',
        'Three bits give six codes.'
      ],
      points:[
        point('Reject two bits',0,'Four codes cannot distinguish five colours.'),
        point('Choose three bits per pixel',1,'Three is the smallest bit count that works.'),
        point('Give the three-bit capacity',null,'Each extra bit doubles the number of patterns.')
      ],
      ask:'Which calculation completes the justification?',
      options:['3 × 2 = 6 codes','3 × 3 = 9 codes','2 × 2 × 2 = 8 codes'],
      key:2,
      why:'Each of the three positions can be 0 or 1. There are eight combinations, so three codes remain unused.'
    },
    {
      topic:1, skill:'Signed place values',
      prompt:'Read 1011 as a four-bit two’s complement number. Show the sign bit’s weight, the contribution of the other bits and the final value.',
      lines:[
        'The leftmost 1 contributes −8.',
        'The two rightmost ones add 2 + 1 = 3.',
        'The value is −5.'
      ],
      points:[
        point('Use the negative weight',0,'The leftmost bit in this four-bit format has weight −8.'),
        point('Read the other positions',1,'The 4 position is zero. The remaining ones add 3.'),
        point('Combine the contributions',2,'−8 + 3 equals −5.')
      ],
      ask:'Why would the same bits mean 11 in unsigned binary?',
      options:[
        'The rightmost bit becomes the sign bit.',
        'The leftmost weight changes from −8 to +8.',
        'Each of the four bits is inverted.'
      ],
      key:1,
      why:'Only the interpretation changes. The unsigned weights give 8 + 2 + 1.'
    },
    {
      topic:2, skill:'Extended ASCII',
      prompt:'How many codes are available in seven-bit ASCII and in an eight-bit extension? Explain the effect of the extra bit.',
      lines:[
        'The two sets have 7 and 8 codes.',
        'One more bit adds one more code.'
      ],
      points:[
        point('Give the ASCII capacity',null,'Seven bits give 2⁷ distinct patterns.'),
        point('Give the extended capacity',null,'Eight is the bit count. The number of patterns is 2⁸.'),
        point('Explain why the capacity doubles',null,'A new bit gives two versions of every existing pattern.')
      ],
      ask:'Which statement explains the extra capacity?',
      options:[
        'All the existing codes are shifted up by one.',
        'The new bit can be 0 or 1 for each seven-bit pattern.',
        'Every pair of old codes is merged into one.'
      ],
      key:1,
      why:'There are 128 seven-bit patterns and 256 eight-bit patterns. The extra position doubles the possibilities.'
    },
    {
      topic:5, skill:'Dictionary compression',
      prompt:'A map repeats the word “station” many times. Describe dictionary compression and give one cost that can limit the saving.',
      lines:[
        'Store “station” once in a dictionary.',
        'Replace each occurrence with a shorter code.',
        'The result must always be smaller.'
      ],
      points:[
        point('Store the repeated word once',0,'The dictionary keeps the original word.'),
        point('Refer to the stored word',1,'The shorter code takes the place of each occurrence.'),
        point('Identify an overhead',null,'The answer assumes a saving without allowing for the dictionary.')
      ],
      ask:'Which addition explains why a short map file might grow?',
      options:[
        'A shorter code always needs more space than the word.',
        'Every word must be stored twice after compression.',
        'The dictionary itself could take more bytes than the codes save.'
      ],
      key:2,
      why:'The file must carry the dictionary if the reader lacks a copy. Repeated codes need to save enough space to cover that cost.'
    },
    {
      topic:0, skill:'Storage units',
      prompt:'Two files are labelled 1 KiB and 1 kB. Which is larger and by how many bytes?',
      lines:[
        'Both files contain the same number of bytes.',
        'The difference is zero.'
      ],
      points:[
        point('Choose the larger file',null,'The prefixes represent different multipliers.'),
        point('Find the difference in bytes',null,'The difference is greater than zero.')
      ],
      ask:'Which calculation shows how many more bytes 1 KiB holds than 1 kB?',
      options:['1,024 ÷ 8 = 128','1,024 − 1,000 = 24','1,000 − 1,024 = −24'],
      key:1,
      why:'1 KiB contains 1,024 bytes. That is 24 bytes more than 1 kB.'
    },
    {
      topic:4, skill:'Audio file size',
      prompt:'A one-second mono clip uses 8 samples per second, 16 bits each. Find the sample count and raw size in bits and bytes.',
      lines:[
        'There are eight samples.',
        'The samples need 8 × 16 = 128 bits.',
        'That gives 128 bytes.'
      ],
      points:[
        point('Count the samples',0,'One second at eight samples per second gives eight samples.'),
        point('Compute the bit count',1,'The answer multiplies the sample count by the bits per sample.'),
        point('Convert bits to bytes',null,'The final line changes the unit without changing the number.')
      ],
      ask:'Which operation converts the 128 bits to bytes?',
      options:['Divide by 16 to get 8 bytes.','Multiply by 8 to get 1,024 bytes.','Divide by 8 to get 16 bytes.'],
      key:2,
      why:'A byte contains eight bits. Sixteen bits is the size of one sample here, so each sample occupies two bytes.'
    },
    {
      topic:3, skill:'Bitmap dimensions',
      prompt:'A bitmap doubles both pixel dimensions at fixed colour depth. Explain the changes to pixel count and raw pixel data size.',
      lines:[
        'Doubling rows and columns gives four times as many pixels.',
        'Each uses the same bits as before, so storage also quadruples.'
      ],
      points:[
        point('Explain the pixel count',0,'Both dimensions double, giving a factor of 2 × 2.'),
        point('Link pixel count to storage',1,'With fixed bits per pixel, storage grows by the same factor.')
      ],
      ask:'Which change alone would double the original pixel data size?',
      options:[
        'Double only the number of rows.',
        'Double the width and halve the height.',
        'Double the width and the height.'
      ],
      key:0,
      why:'Doubling just the row count doubles the number of pixels. The number of bits for each pixel stays fixed.'
    }
  ];
  for (const entry of cases) {
    for (const field of ['lines','points','options']) Object.freeze(entry[field]);
    Object.freeze(entry);
  }
  return Object.freeze(cases);
})();
