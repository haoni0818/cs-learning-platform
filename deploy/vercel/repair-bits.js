'use strict';

// One quick transfer per skill in the public Chapter 1 bank, positions 0–11.
window.RepairBits=Object.freeze([
  {
    prompt:'A file uses 1,010 bytes. One kB holds 1,000 bytes and one KiB holds 1,024 bytes. Which size limit allows this file?',
    options:['1 kB','1 KiB'],key:1,
    why:'The file exceeds 1 kB by 10 bytes. A limit of 1 KiB leaves 14 bytes free.'
  },
  {
    prompt:'Which unsigned 8-bit pattern represents denary 9?',
    options:['00001001','10010000'],key:0,
    why:'9 is 8 + 1. Set those two bits and fill the unused places on the left with zeros.'
  },
  {
    prompt:'Write the binary byte 0011 1010 as two hexadecimal digits. The hex digit A means 10.',
    options:['A3','3A'],key:1,
    why:'Read the groups from left to right. The first group gives 3 and the second gives 10, written A.'
  },
  {
    prompt:'A display stores 24 in 8421 BCD, using four bits per decimal digit. Which pattern does it store?',
    options:['0001 1000','0010 0100'],key:1,
    why:'Encode the digits separately. The 2 gives 0010 and the 4 gives 0100. Ordinary binary uses 0001 1000 for 24.'
  },
  {
    prompt:'In four bits, +6 is 0110. Which pattern represents −6 in one’s complement?',
    options:['1001','1010'],key:0,
    why:'One’s complement flips every bit of 0110 to give 1001. Adding one more would give two’s complement.'
  },
  {
    prompt:'To write −3 in four-bit two’s complement, you flip 0011 to get 1100. What do you store?',
    options:['1101','1100'],key:0,
    why:'Two’s complement needs one more step after flipping the bits. Add 1 to 1100 to get 1101.'
  },
  {
    prompt:'A four-bit two’s complement register holds 1001. What signed denary value does it store?',
    options:['−1','−7'],key:1,
    why:'The leading 1 has a weight of −8. The last bit adds 1, giving −8 + 1 = −7.'
  },
  {
    prompt:'A four-bit two’s complement adder can store −8 to +7. Does adding +5 and +4 cause signed overflow?',
    options:['Yes','No'],key:0,
    why:'The exact sum is +9. It exceeds the largest signed value, +7, so overflow occurs.'
  },
  {
    prompt:'Capital letters have consecutive ASCII codes in alphabetical order. If A is 1000001, which 7-bit code represents B?',
    options:['1000010','1000011'],key:0,
    why:'B is one place after A. Adding 1 to 1000001 carries into the next bit and gives 1000010.'
  },
  {
    prompt:'Lowercase ASCII codes increase by one in alphabetical order. If p has code 112, which letter has code 111?',
    options:['q','o'],key:1,
    why:'The target code is one lower. Move back one letter from p to o.'
  },
  {
    prompt:'A UTF-8 label reads B£B. Each B uses 1 byte and £ uses 2 bytes. How many data bytes does it need?',
    options:['3 bytes','4 bytes'],key:1,
    why:'The three characters use different amounts of space. Count the bytes for each one to get 1 + 2 + 1 = 4.'
  },
  {
    prompt:'Three packed 7-bit ASCII codes occupy 21 bits. Each byte holds 8 bits. How many whole bytes do you need?',
    options:['3 bytes','2 bytes'],key:0,
    why:'Two bytes hold only 16 bits. The remaining 5 bits need a third byte, with 3 bits left for padding.'
  }
].map(item=>Object.freeze({...item,options:Object.freeze(item.options)})));

// A quick check should repeat the operation, not the answer. Keys combine
// a skill with the first index of a four-question 12-bit group.
window.RepairRegisters=Object.freeze(Object.fromEntries([
  ['1/16','Which unsigned 12-bit pattern represents denary 257?',
    ['0001 0000 0001','0000 1000 0001'],0,'257 = 256 + 1. Set just those positions and keep the full width.'],
  ['2/16','Convert the unsigned binary integer 0000 1011 0101 to three hexadecimal digits.',
    ['0B5','05B'],0,'The groups give 0, B and 5, in that order. Keep the first digit.'],
  ['3/16','Convert the 8421 BCD value 0010 0000 0101 into denary.',
    ['25','205'],1,'Each four-bit group gives one digit. The middle group gives the tens digit 0.'],
  ['3/20','Which 12-bit pattern represents denary 302 in 8421 BCD?',
    ['0001 0010 1110','0011 0000 0010'],1,'Write 3, 0 and 2 in separate groups of four bits. Keep the group for 0.'],
  ['5/16','Which 12-bit two’s complement integer represents −16?',
    ['1111 1111 0000','1111 1110 1111'],0,'Invert 0000 0001 0000 to get 1111 1110 1111, then add 1.'],
  ['6/16','Convert the 12-bit two’s complement integer 0001 0000 0010 into denary.',
    ['258','−258'],0,'The sign bit is 0. The set bits contribute 256 + 2.'],
  ['6/20','Convert the 12-bit two’s complement integer 1111 1111 1010 into denary.',
    ['−5','−6'],1,'Invert to get 0000 0000 0101 and add 1. The magnitude is 6 and the sign bit is 1.']
].map(([id,prompt,options,key,why])=>[id,Object.freeze({prompt,options:Object.freeze(options),key,why})])));
