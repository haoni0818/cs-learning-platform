'use strict';

// Match each original template in full. A change to the task or a unit
// must be reviewed before the new question is eligible for these rewrites.
// Only source givens are inserted. Both styles retain the original key.
window.StudioRemix=(()=>{
  const versions=[
    // Number systems
    [/^How many more bytes are in (\d+) KiB than in \1 kB\?$/,
      'How many extra bytes in $1 KiB over $1 kB?',
      'Compare $1 KiB with $1 kB.\nHow many extra bytes does the KiB amount hold?',
      'Find the difference in bytes for one unit of each kind.\nMultiply that difference by the number of units.'],
    [/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
      'Write denary $1 in unsigned 8-bit binary. Keep leading zeros.',
      'Start with denary $1.\nConvert it to unsigned binary.\nUse all 8 bits, including leading zeros.',
      'Start at the largest place value that fits in one byte.\nWork left to right, halving the place value each time.'],
    [/^Convert the binary byte ([01]{8}) to exactly two hexadecimal digits\.$/,
      'Write binary $1 as exactly two hexadecimal digits.',
      'Read this binary byte.\n$1\nWrite two hexadecimal digits, keeping any leading zero.',
      'Split the byte into two equal groups.\nConvert each group to one hex digit, starting on the left.'],
    [/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{2}) in 8 bits\.$/,
      'Encode denary $1 in 8 bits using 8421 BCD.',
      'A display shows the denary number $1.\nIt uses 8421 binary coded decimal (BCD).\nWhich 8 bits does it store?',
      'Separate the tens from the units.\nEncode each digit in four bits and put the tens first.'],

    // Signed integers
    [/^Represent denary (-\d+) in 8-bit one's complement\.$/,
      "Use 8-bit one's complement for denary $1.",
      "The denary value is $1.\nUse one's complement.\nWrite the full 8-bit pattern.",
      'Write the positive magnitude as an eight-bit number.\nFlip each bit, including any leading zeros.'],
    [/^Represent denary (-\d+) in 8-bit two's complement\.$/,
      "Use 8-bit two's complement for denary $1.",
      "The denary value is $1.\nUse two's complement.\nWrite the full 8-bit pattern.",
      'Write the positive magnitude in eight bits and flip every bit.\nAdd one, keeping the result to eight bits.'],
    [/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
      "Read $1 as 8-bit two's complement. Give its signed denary value.",
      "A register holds $1.\nIt uses 8-bit two's complement.\nWhat signed denary value is stored?",
      'Give the leftmost bit a negative weight.\nAdd the positive weights of the other bits that are set.'],
    [/^An 8-bit two's complement adder adds (\+\d+) and (\+\d+) and keeps the low 8 bits\. What signed denary value is stored\?$/,
      "Add $1 and $2 in 8-bit two's complement. Read the low 8 bits as signed denary.",
      "An 8-bit two's complement adder adds $1 and $2.\nKeep only the low 8 bits.\nWhat signed denary value do these bits represent?",
      'Write the sum in binary and keep its rightmost byte.\nRead the leading bit of that byte with a negative weight.'],

    // Character encoding
    [/^Capital ([A-Z]) has ASCII code (\d+) in denary\. Capital letters have consecutive codes in alphabetical order\. Write the 7-bit ASCII code for capital ([A-Z])\.$/,
      'Capital $1 is ASCII $2 in denary. Capitals have consecutive codes in alphabetical order. Give capital $3 in 7-bit ASCII.',
      'The denary ASCII code for capital $1 is $2.\nCapital letters have consecutive codes in alphabetical order.\nFind the code for capital $3.\nWrite the result as a 7-bit binary number.',
      'Count the moves from the first capital letter to the second.\nAdd the moves to the given code, then convert it to binary.'],
    [/^Lowercase a has ASCII code 97 in denary\. Lowercase letters have consecutive codes in alphabetical order\. Which lowercase letter has denary ASCII code (\d+)\?$/,
      'Lowercase a is ASCII 97 in denary. Lowercase codes follow alphabetic order with no gaps. Which lowercase letter has code $1?',
      'Start with lowercase a at denary ASCII code 97.\nLowercase letters have consecutive codes in alphabetical order.\nThe target code is $1 in denary.\nWhich lowercase letter is it?',
      'Subtract the starting code from the target code.\nMove that many letters forward from lowercase a.'],
    [/^A UTF-8 label contains only (\d+) ASCII letters \(1 byte each\) and (\d+) Chinese (characters?) \(3 bytes each\)\. How many bytes does it use\?$/,
      'Find the UTF-8 size in bytes of $1 ASCII letters at 1 byte each and $2 Chinese $3 at 3 bytes each.',
      'A UTF-8 label contains only these characters.\n$1 ASCII letters at 1 byte each\n$2 Chinese $3 at 3 bytes each\nHow many bytes does the label use?',
      'Multiply each group’s character count by its bytes per character.\nAdd the two byte totals.'],
    [/^Pack (\d+) 7-bit ASCII codes together\. Only the last byte may have unused bits\. How many whole bytes are needed\?$/,
      'Pack $1 ASCII codes of 7 bits each. Only the last byte may have unused bits. How many bytes?',
      'There are $1 ASCII codes of 7 bits each.\nPack the codes without gaps. Only the last byte may have unused bits.\nHow many whole bytes are needed?',
      'Find the total bit count before padding.\nDivide by eight and round up if any bits remain.'],

    // Images
    [/^A bitmap uses (\d+) colours\. What is the minimum fixed colour depth\?$/,
      'Find the minimum fixed bit depth for a $1-colour bitmap.',
      'A bitmap has $1 colours.\nEvery pixel uses the same number of bits.\nWhat is the minimum colour depth in bits per pixel?',
      'Start with one bit and double the number of codes for each extra bit.\nStop as soon as every colour has its own code.'],
    [/^A vector file has a header of (\d+) bytes and (\d+) circles\. Each circle stores x, y and radius \((\d+) B each\) and a 3-byte RGB fill\. How many bytes does the file use\?$/,
      'A vector file has a $1-byte header and $2 circles. Each stores x, y and radius ($3 B each) plus a 3-byte RGB fill. Find the total bytes.',
      'The vector file has a $1-byte header and $2 circles.\nFor each circle, x, y and radius each take $3 B.\nEach circle also has a 3-byte RGB fill.\nHow many bytes does the file use?',
      'Add the three number fields and the fill to size one circle.\nMultiply by the circle count and add the header once.'],
    [/^An uncompressed icon is 8 × (\d+) pixels at (\d+) (bits?) per pixel\. The header takes (\d+) bytes\. Find the file size in bytes, assuming no padding\.$/,
      'An uncompressed 8 × $1 icon uses $2 $3 per pixel and a $4-byte header. Find its size in bytes with no padding.',
      'The uncompressed icon has 8 × $1 pixels.\nEach pixel uses $2 $3.\nThe file has a $4-byte header and no padding.\nHow many bytes does the file use?',
      'Multiply the pixel count by the bits per pixel.\nConvert the result to bytes before adding the header.'],
    [/^A file of (\d+) bytes contains only a header of (\d+) bytes and an uncompressed icon measuring 8 × (\d+) pixels\. Find its fixed colour depth, assuming no padding\.$/,
      'A $1-byte file holds only a $2-byte header and an uncompressed 8 × $3 icon. Without padding, how many fixed bits per pixel?',
      'The entire file is $1 bytes.\nIt contains only a $2-byte header and an 8 × $3 pixel icon.\nThere is no compression or padding.\nFind the fixed colour depth in bits per pixel.',
      'Subtract the header and convert the remaining bytes to bits.\nDivide by the total number of pixels.'],

    // Sound
    [/^Each sound sample uses (\d+) bits\. How many amplitude levels are possible\?$/,
      'How many amplitude levels can a $1-bit sound sample represent?',
      'A sound sample records the signal level at one instant.\nEach sample uses $1 bits.\nHow many different amplitude levels can it represent?',
      'Count the possible bit patterns, including all zeros.\nEach pattern represents one amplitude level.'],
    [/^A recorder has two channels, left and right\. It samples each at (\d+) kHz for (\d+) ms\. How many samples are on the left channel\?$/,
      'Two channels are sampled at $1 kHz each for $2 ms. How many samples are on the left channel alone?',
      'A recorder has two channels, left and right.\nIt samples each channel at $1 kHz for $2 ms.\nHow many samples does it record on the left channel?',
      'Express the rate as samples per millisecond on one channel.\nMultiply by the number of milliseconds.'],
    [/^A sound clip lasts (\d+) ms and has two channels\. Each channel is sampled at (\d+) kHz \(\2 samples per ms\) using (\d+) bits per sample\. How many bytes of uncompressed audio are needed for both channels in total\?$/,
      'A $1 ms clip has two channels at $2 kHz each ($2 samples per ms per channel) and $3 bits per sample. How many uncompressed audio bytes in total?',
      'A clip lasts $1 ms and has two channels.\nEach channel is sampled at $2 kHz ($2 samples per ms).\nEach sample takes $3 bits.\nHow many bytes of uncompressed audio do both channels need in total?',
      'Find the sample count for one channel and double it.\nMultiply by bits per sample, then convert the total to bytes.'],
    [/^A recording has one channel and contains (\d+) kB of uncompressed audio at (\d+) kHz and (\d+) bits per sample\. How long is it in seconds\? Use 1 kB = 1000 bytes\.$/,
      'A $1 kB uncompressed clip has one channel at $2 kHz and $3 bits per sample. Find its length in seconds. Use 1 kB = 1000 bytes.',
      'One channel contains $1 kB of uncompressed audio.\nIt uses $2 kHz and $3 bits per sample.\nUse 1 kB = 1000 bytes.\nHow many seconds does the clip last?',
      'Find the number of bytes recorded in one second at this rate.\nDivide the total bytes by the bytes per second.'],
    [/^Encode the row ([BW]+) using run-length encoding\. Each run stores a 1-byte count and a 1-byte colour\. How many bytes are needed\?$/,
      'Encode $1 with RLE. Each run needs 1 byte for count and 1 byte for colour. How many bytes in total?',
      'Read the row from left to right.\n$1\nRun-length encoding stores a 1-byte count and a 1-byte colour per run.\nHow many bytes are needed?',
      'Mark a boundary wherever the colour changes.\nCount the runs and include both fields for every run.'],
    [/^A row has (\d+) identical pixels\. One RLE byte stores a colour and a count from 1 to 15\. What is the minimum size in bytes\?$/,
      'Encode $1 identical pixels. Each RLE byte holds a colour and a count from 1 to 15. Find the fewest bytes.',
      'A row contains $1 identical pixels.\nEach RLE byte stores both colour and count.\nThe count ranges from 1 to 15.\nWhat is the minimum size in bytes?',
      'Fill each run to the maximum count when possible.\nAllow one more byte if any pixels remain.'],
    [/^A word of (\d+) bytes occurs (\d+) times\. Replace each occurrence with a 1-byte code\. Store the word and its code once in a dictionary\. How many bytes are saved\?$/,
      'A $1-byte word appears $2 times. Use a 1-byte code each time. Store the word and code once in a dictionary. How many bytes are saved?',
      'A $1-byte word occurs $2 times.\nReplace every copy with a 1-byte code.\nStore one dictionary entry containing the word and code.\nHow many bytes are saved overall?',
      'Compare the original word copies with their replacement codes.\nDeduct the cost of the single dictionary entry from the saving.'],
    [/^Compression reduces a file from (\d+) bytes to (\d+) bytes\. What percentage of the original size is saved\?$/,
      'A $1-byte file compresses to $2 bytes. What percentage of the original size is saved?',
      'Before compression the file uses $1 bytes.\nAfter compression it uses $2 bytes.\nWhat percentage of the original size was saved?',
      'Subtract the compressed size from the original size.\nDivide the saving by the original size and express it as a percentage.']
  ];

  function make(topics,skill,index,style){
    if(!Array.isArray(topics)||!Number.isInteger(skill)||skill<0||skill>=versions.length||
       !Number.isInteger(index)||index<0||index>=(skill===0||skill===16?9:16)||
       (style!==0&&style!==1))return null;
    const items=topics[Math.floor(skill/4)]?.skills?.[skill%4]?.items;
    const source=Array.isArray(items)&&items[index];
    if(!source||![source.prompt,source.hint,source.answer,source.explanation,source.unit].every(
      text=>typeof text==='string'&&text.trim()))return null;
    const [pattern,short,steps,guide]=versions[skill];
    if(!pattern.test(source.prompt))return null;
    const prompt=source.prompt.replace(pattern,style===0?short:steps);
    return {prompt,hint:style===0?source.hint:guide,answer:source.answer,
      explanation:source.explanation,unit:source.unit};
  }
  return Object.freeze({make});
})();
