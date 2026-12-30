'use strict';

// Match each original template in full. A change to the task or a unit
// must be reviewed before the new question is eligible for these rewrites.
// Only source givens are inserted. Both styles retain the original key.
window.StudioRemix=(()=>{
  const versions=[
    // Number systems
    [/^How many more bytes are in (\d+) KiB than in \1 kB\?$/,
      'Calculate the difference, in bytes, between $1 KiB and $1 kB.',
      'Two files have sizes of $1 KiB and $1 kB.\nCalculate how many more bytes the first file contains.',
      'Find the difference in bytes for one unit of each kind.\nMultiply that difference by the number of units.'],
    [/^Write denary (\d+) as an unsigned 8-bit binary number\. Include any leading zeros\.$/,
      'Convert the denary integer $1 to unsigned 8-bit binary.',
      'An unsigned integer is stored using 8 bits.\nGive the binary representation of the denary integer $1.',
      'Start at the largest place value that fits in one byte.\nWork left to right, halving the place value each time.'],
    [/^Convert the binary byte ([01]{8}) to exactly two hexadecimal digits\.$/,
      'Convert the positive binary integer $1 into two hexadecimal digits.',
      'Convert the following unsigned binary integer into hexadecimal. Give two digits.\n$1',
      'Split the byte into two equal groups.\nConvert each group to one hex digit, starting on the left.'],
    [/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{2}) in 8 bits\.$/,
      'Convert the denary number $1 to 8-bit Binary Coded Decimal (8421 BCD).',
      'A display uses 8421 Binary Coded Decimal (BCD).\nGive the 8-bit representation of the denary number $1.',
      'Separate the tens from the units.\nEncode each digit in four bits and put the tens first.'],

    // Signed integers
    [/^Represent denary (-\d+) in 8-bit one's complement\.$/,
      'Convert the denary integer $1 into 8-bit one’s complement.',
      'An integer is stored using 8-bit one’s complement.\nGive the binary representation of the denary integer $1.',
      'Write the positive magnitude as an eight-bit number.\nFlip each bit, including any leading zeros.'],
    [/^Represent denary (-\d+) in 8-bit two's complement\.$/,
      'Convert the denary integer $1 into 8-bit two’s complement.',
      'An integer is stored using 8-bit two’s complement.\nGive the binary representation of the denary integer $1.',
      'Write the positive magnitude in eight bits and flip every bit.\nAdd one, keeping the result to eight bits.'],
    [/^An 8-bit two's complement register holds ([01]{8})\. State its signed denary value\.$/,
      'Convert the 8-bit two’s complement integer $1 into denary.',
      'A register contains the following 8-bit two’s complement integer.\n$1\nConvert this integer into denary.',
      'Give the leftmost bit a negative weight.\nAdd the positive weights of the other bits that are set.'],
    [/^An 8-bit two's complement adder adds (\+\d+) and (\+\d+) and keeps the low 8 bits\. What signed denary value is stored\?$/,
      'Add $1 and $2 using 8-bit two’s complement. Give the signed denary value of the least significant 8 bits.',
      'The denary integers $1 and $2 are added using 8-bit two’s complement.\nOnly the least significant 8 bits are stored.\nGive the signed denary value stored.',
      'Write the sum in binary and keep its rightmost byte.\nRead the leading bit of that byte with a negative weight.'],

    // Character encoding
    [/^Capital ([A-Z]) has ASCII code (\d+) in denary\. Capital letters have consecutive codes in alphabetical order\. Write the 7-bit ASCII code for capital ([A-Z])\.$/,
      'The ASCII code for $1 is denary $2. Capital letters have consecutive codes in alphabetical order. Give the 7-bit ASCII code for $3.',
      'Capital letters have consecutive ASCII codes in alphabetical order.\nThe code for $1 is denary $2.\nGive the code for $3 as a 7-bit binary number.',
      'Count the moves from the first capital letter to the second.\nAdd the moves to the given code, then convert it to binary.'],
    [/^Lowercase a has ASCII code 97 in denary\. Lowercase letters have consecutive codes in alphabetical order\. Which lowercase letter has denary ASCII code (\d+)\?$/,
      'The ASCII code for a is denary 97. Lower-case letters have consecutive codes in alphabetical order. Identify the letter with denary code $1.',
      'Lower-case letters have consecutive ASCII codes in alphabetical order.\nThe code for a is denary 97.\nIdentify the letter with denary code $1.',
      'Subtract the starting code from the target code.\nMove that many letters forward from lowercase a.'],
    [/^A UTF-8 label contains only (\d+) ASCII letters \(1 byte each\) and (\d+) Chinese (characters?) \(3 bytes each\)\. How many bytes does it use\?$/,
      'Calculate the size in bytes of a UTF-8 label containing only $1 ASCII letters at 1 byte each and $2 Chinese $3 at 3 bytes each.',
      'A UTF-8 label contains only the following characters.\n$1 ASCII letters at 1 byte each\n$2 Chinese $3 at 3 bytes each\nCalculate the size of the label in bytes.',
      'Multiply each group’s character count by its bytes per character.\nAdd the two byte totals.'],
    [/^Pack (\d+) 7-bit ASCII codes together\. Only the last byte may have unused bits\. How many whole bytes are needed\?$/,
      'A file contains $1 packed 7-bit ASCII codes. Only the last byte may contain unused bits. Calculate the file size in bytes.',
      'A file contains $1 ASCII codes of 7 bits each.\nThe codes are stored without gaps. Only the final byte may contain unused bits.\nCalculate the file size in bytes.',
      'Find the total bit count before padding.\nDivide by eight and round up if any bits remain.'],

    // Images
    [/^A bitmap uses (\d+) colours\. What is the minimum fixed colour depth\?$/,
      'State the minimum colour depth in bits per pixel for a bitmap with $1 colours.',
      'A bitmap uses $1 colours. Each pixel uses the same number of bits.\nCalculate the minimum number of bits needed to store one pixel.',
      'Start with one bit and double the number of codes for each extra bit.\nStop as soon as every colour has its own code.'],
    [/^A vector file has a header of (\d+) bytes and (\d+) circles\. Each circle stores x, y and radius \((\d+) B each\) and a 3-byte RGB fill\. How many bytes does the file use\?$/,
      'A vector file has a $1-byte header and $2 circles. Each circle stores x, y and radius ($3 B each) and a 3-byte RGB fill. Calculate the file size in bytes.',
      'A vector file contains a $1-byte header and $2 circles.\nFor each circle, x, y and radius each use $3 B. The RGB fill uses 3 bytes per circle.\nCalculate the total file size in bytes.',
      'Add the three number fields and the fill to size one circle.\nMultiply by the circle count and add the header once.'],
    [/^An uncompressed icon is 8 × (\d+) pixels at (\d+) (bits?) per pixel\. The header takes (\d+) bytes\. Find the file size in bytes, assuming no padding\.$/,
      'An uncompressed 8 × $1 pixel icon uses $2 $3 per pixel and a $4-byte header. Calculate its file size in bytes without padding.',
      'An uncompressed icon measures 8 × $1 pixels.\nEach pixel uses $2 $3. The file has a $4-byte header and no padding.\nCalculate the file size in bytes.',
      'Multiply the pixel count by the bits per pixel.\nConvert the result to bytes before adding the header.'],
    [/^A file of (\d+) bytes contains only a header of (\d+) bytes and an uncompressed icon measuring 8 × (\d+) pixels\. Find its fixed colour depth, assuming no padding\.$/,
      'A $1-byte file contains only a $2-byte header and an uncompressed 8 × $3 pixel icon. There is no padding. Calculate the colour depth in bits per pixel.',
      'The file size of a bitmap is $1 bytes.\nThe file contains only a $2-byte header and an 8 × $3 pixel icon. There is no compression or padding.\nCalculate the colour depth in bits per pixel.',
      'Subtract the header and convert the remaining bytes to bits.\nDivide by the total number of pixels.'],

    // Sound
    [/^Each sound sample uses (\d+) bits\. How many amplitude levels are possible\?$/,
      'Calculate the number of amplitude levels that a $1-bit sound sample can represent.',
      'Each sample of a sound uses $1 bits.\nCalculate the number of different amplitude levels that can be represented.',
      'Count the possible bit patterns, including all zeros.\nEach pattern represents one amplitude level.'],
    [/^A recorder has two channels, left and right\. It samples each at (\d+) kHz for (\d+) ms\. How many samples are on the left channel\?$/,
      'A recorder samples each of two channels at $1 kHz for $2 ms. Calculate the number of samples taken on the left channel.',
      'A sound recording has two channels, left and right.\nThe sampling rate for each channel is $1 kHz. The duration is $2 ms.\nCalculate the number of samples taken on the left channel.',
      'Express the rate as samples per millisecond on one channel.\nMultiply by the number of milliseconds.'],
    [/^A sound clip lasts (\d+) ms and has two channels\. Each channel is sampled at (\d+) kHz \(\2 samples per ms\) using (\d+) bits per sample\. How many bytes of uncompressed audio are needed for both channels in total\?$/,
      'A $1 ms recording has two channels sampled at $2 kHz ($2 samples per ms) per channel and $3 bits per sample. Calculate the uncompressed size of both channels in bytes.',
      'A recording lasts $1 ms and has two channels.\nEach channel is sampled at $2 kHz ($2 samples per ms). The sampling resolution is $3 bits per sample.\nCalculate the total size of the uncompressed data for both channels in bytes.',
      'Find the sample count for one channel and double it.\nMultiply by bits per sample, then convert the total to bytes.'],
    [/^A recording has one channel and contains (\d+) kB of uncompressed audio at (\d+) kHz and (\d+) bits per sample\. How long is it in seconds\? Use 1 kB = 1000 bytes\.$/,
      'A recording has one channel with $1 kB of uncompressed audio at $2 kHz and $3 bits per sample. Use 1 kB = 1000 bytes. Calculate the duration in seconds.',
      'A recording has one channel containing $1 kB of uncompressed sound data.\nThe sampling rate is $2 kHz and the sampling resolution is $3 bits. Use 1 kB = 1000 bytes.\nCalculate the duration of the recording in seconds.',
      'Find the number of bytes recorded in one second at this rate.\nDivide the total bytes by the bytes per second.'],
    [/^Encode the row ([BW]+) using run-length encoding\. Each run stores a 1-byte count and a 1-byte colour\. How many bytes are needed\?$/,
      'The row $1 is compressed using run-length encoding. Each run stores a 1-byte count and a 1-byte colour. Calculate the size in bytes.',
      'The following row of pixels is compressed using run-length encoding.\n$1\nEach run stores a 1-byte count and a 1-byte colour.\nCalculate the size of the compressed row in bytes.',
      'Mark a boundary wherever the colour changes.\nCount the runs and include both fields for every run.'],
    [/^A row has (\d+) identical pixels\. One RLE byte stores a colour and a count from 1 to 15\. What is the minimum size in bytes\?$/,
      'A row contains $1 identical pixels. Each byte stores a colour and a count from 1 to 15. Calculate the minimum size of the encoded row in bytes.',
      'A row contains $1 identical pixels.\nRun-length encoding stores the colour and a count from 1 to 15 in each byte.\nCalculate the minimum number of bytes required.',
      'Fill each run to the maximum count when possible.\nAllow one more byte if any pixels remain.'],
    [/^A word of (\d+) bytes occurs (\d+) times\. Replace each occurrence with a 1-byte code\. Store the word and its code once in a dictionary\. How many bytes are saved\?$/,
      'A $1-byte word occurs $2 times. A 1-byte code replaces each occurrence. The dictionary stores the word and its code once. Calculate the number of bytes saved.',
      'A word of $1 bytes occurs $2 times in a file.\nEach occurrence is replaced by a 1-byte code. The dictionary contains one copy of the word and its code.\nCalculate the total saving in bytes.',
      'Compare the original word copies with their replacement codes.\nDeduct the cost of the single dictionary entry from the saving.'],
    [/^Compression reduces a file from (\d+) bytes to (\d+) bytes\. What percentage of the original size is saved\?$/,
      'A file of $1 bytes is compressed to $2 bytes. Calculate the percentage reduction in file size.',
      'Before compression a file contains $1 bytes.\nAfter compression it contains $2 bytes.\nCalculate the percentage reduction in file size.',
      'Subtract the compressed size from the original size.\nDivide the saving by the original size and express it as a percentage.']
  ];

  // The first sixteen variants retain their original direction and width.
  // These appended prompts use a different width or ask for the inverse.
  const twelveBit={
    1:[/^Write denary (\d+) in unsigned 12-bit binary\. Include any leading zeros\.$/,
      'Convert the denary integer $1 to unsigned 12-bit binary. Include any leading zeros.',
      'A register stores unsigned integers using 12 bits.\nWrite the bit pattern for denary $1, including any leading zeros.',
      'Write the place values from 2048 on the left to 1 on the right.\nPut a 1 wherever the value fits, subtract it and fill the other positions with zeros.'],
    2:[/^Convert the unsigned 12-bit binary number ([01]{4} [01]{4} [01]{4}) to exactly three hexadecimal digits\.$/,
      'Write the unsigned 12-bit binary integer $1 as three hexadecimal digits.',
      'An unsigned 12-bit binary integer is shown below.\n$1\nConvert it to hexadecimal. Give exactly three digits.',
      'Convert each four-bit group to one hexadecimal digit.\nKeep the groups in order and use A to F for values from 10 to 15.'],
    3:[/^A counter stores ([01]{4} [01]{4} [01]{4}) in 8421 BCD\. What denary number does it show\?$/,
      'Convert the 8421 BCD value $1 into denary.',
      'A counter uses 8421 Binary Coded Decimal (BCD).\n$1\nGive the denary reading.',
      'Read each four-bit group as one decimal digit.\nWrite the digits in order, keeping any zeros between them or at the end.'],
    5:[/^Represent denary (-\d+) in 12-bit two's complement\.$/,
      'Convert the denary integer $1 into 12-bit two’s complement.',
      'An integer is stored using 12-bit two’s complement.\nGive the binary representation of the denary integer $1.',
      'Write the positive magnitude in all 12 bits, including the leading zeros.\nInvert every bit and add one.'],
    6:[/^A 12-bit two’s complement register holds ([01]{4} [01]{4} [01]{4})\. What is its denary value\?$/,
      'Convert the 12-bit two’s complement integer $1 into denary.',
      'A register contains the following 12-bit two’s complement integer.\n$1\nGive its denary value.',
      'Give the leftmost bit a weight of −2048.\nAdd the positive place values for the other bits that are set.']
  };
  const encodeBCD=[/^A display uses 8421 binary coded decimal \(BCD\)\. Encode denary (\d{3}) in 12 bits\.$/,
    'Convert the denary number $1 into 12-bit 8421 Binary Coded Decimal (BCD).',
    'A display uses 8421 Binary Coded Decimal (BCD).\nGive the 12-bit representation of the denary number $1.',
    'Encode the hundreds, tens and units separately in four bits each.\nKeep the group of four zeros for any zero digit.'];
  const toKiB=[/^A file contains (\d+) bytes\. Calculate its size in KiB\.$/,
    'Convert $1 bytes to KiB.',
    'A file occupies $1 bytes.\nGive its size in KiB.',
    'One KiB contains 1024 bytes.\nDivide the number of bytes by 1024.'];
  const rawBitmap=[/^A bitmap is 8 × (\d+) pixels at (\d+) bits per pixel\. Calculate the size of the pixel data in (bits|bytes)\. Ignore metadata, padding and compression\.$/,
    'Find the size in $3 of an 8 × $1 bitmap at $2 bits per pixel. Ignore metadata, padding and compression.',
    'A bitmap is 8 pixels wide and $1 pixels high. Each pixel uses $2 bits.\nCalculate the pixel data size in $3. Ignore metadata, padding and compression.'];
  // Version 2 recipes retain their published bounds as practice grows.
  const size=skill=>({0:13,1:20,2:20,3:24,5:20,6:24,14:24,16:9}[skill]??16);
  function wording(skill,index,source){
    if(skill===0&&index>=9)return source.unit==='KiB'?toKiB:null;
    if(index<16)return versions[skill];
    if(skill===14){
      const unit=index<20?'bits':'bytes';
      if(source.unit!==unit||rawBitmap[0].exec(source.prompt)?.[3]!==unit)return null;
      const guide='Multiply width by height to count the pixels.\nMultiply by the bits per pixel.';
      return [...rawBitmap,guide+(unit==='bytes'?' Divide by 8 to convert bits to bytes.':' The result is already in bits.')];
    }
    return skill===3&&index>=20?encodeBCD:twelveBit[skill];
  }
  function make(topics,skill,index,style){
    if(!Array.isArray(topics)||!Number.isInteger(skill)||skill<0||skill>=versions.length||
       !Number.isInteger(index)||index<0||index>=size(skill)||
       (style!==0&&style!==1))return null;
    const items=topics[Math.floor(skill/4)]?.skills?.[skill%4]?.items;
    const source=Array.isArray(items)&&items[index];
    if(!source||![source.prompt,source.hint,source.answer,source.explanation,source.unit].every(
      text=>typeof text==='string'&&text.trim()))return null;
    const template=wording(skill,index,source);
    if(!template)return null;
    const [pattern,short,steps,guide]=template;
    if(!pattern.test(source.prompt))return null;
    const prompt=source.prompt.replace(pattern,style===0?short:steps);
    return {prompt,hint:style===0?source.hint:guide,answer:source.answer,
      explanation:source.explanation,unit:source.unit};
  }
  return Object.freeze({make,size});
})();
