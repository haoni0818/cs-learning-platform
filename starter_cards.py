"""Original 9618 Chapter 1 review cards. IDs are persistent study and bookmark keys."""

CARDS = [
    {
        "id": "ch1-01",
        "topic": "数制与单位",
        "front": "How many more bytes are in 2 MiB than in 2 MB?",
        "back": "2 × (1024² − 1000²) = 97,152 more bytes. MiB uses powers of 1024 and MB uses powers of 1000.",
    },
    {
        "id": "ch1-02",
        "topic": "数制与单位",
        "front": "Write denary 46 as an unsigned 8-bit binary number.",
        "back": "00101110. Set the bits for 32 + 8 + 4 + 2 = 46 and include both leading zeros.",
    },
    {
        "id": "ch1-03",
        "topic": "数制与单位",
        "front": "An address ends in binary 10101101. What are its last two hex digits?",
        "back": "AD. Split the byte into two groups of four bits. 1010 gives A and 1101 gives D.",
    },
    {
        "id": "ch1-04",
        "topic": "数制与单位",
        "front": "A two-digit display shows 58. How would standard BCD store it?",
        "back": "0101 1000. BCD encodes 5 and 8 in four bits each. Ordinary binary for 58 would be 00111010.",
    },
    {
        "id": "ch1-05",
        "topic": "补码运算",
        "front": "In 8 bits, how do one’s and two’s complement represent −13?",
        "back": "Invert 00001101 (+13) for one’s complement, 11110010. Add 1 for two’s complement, 11110011.",
    },
    {
        "id": "ch1-06",
        "topic": "补码运算",
        "front": "What does 10000000 mean as unsigned binary and as 8-bit two’s complement?",
        "back": "Unsigned, 128. In two’s complement, −128. The top bit weighs −128, so the range is −128 to +127.",
    },
    {
        "id": "ch1-07",
        "topic": "补码运算",
        "front": "Use 8-bit two’s complement addition to calculate 23 − 34.",
        "back": "11110101, or −11. Invert 00100010 (+34) and add 1 to get 11011110 (−34). Add this to 00010111 (+23).",
    },
    {
        "id": "ch1-08",
        "topic": "补码运算",
        "front": "In 8-bit two’s complement, does 01111110 + 00000011 overflow?",
        "back": "Yes. 126 + 3 = 129 exceeds 127. The stored result 10000001 means −127 despite two positive inputs.",
    },
    {
        "id": "ch1-09",
        "topic": "字符编码",
        "front": "ASCII capital P has denary code 80. Write the 7-bit code for capital S.",
        "back": "1010011. S is three places after P, so its code is 80 + 3 = 83 = 64 + 16 + 2 + 1.",
    },
    {
        "id": "ch1-10",
        "topic": "字符编码",
        "front": "Why can two extended ASCII systems display the same byte differently?",
        "back": "Standard ASCII uses 7 bits. Different 8-bit code pages can map codes 128 to 255 differently.",
    },
    {
        "id": "ch1-11",
        "topic": "字符编码",
        "front": "Does every Unicode code point take two bytes in UTF-8?",
        "back": "No. UTF-8 uses 1 to 4 bytes per code point. A uses one byte and the euro sign uses three.",
    },
    {
        "id": "ch1-12",
        "topic": "图像表示",
        "front": "A bitmap needs 257 distinct colours. What is the minimum fixed colour depth?",
        "back": "9 bits per pixel. Eight bits give 2⁸ = 256 codes, one too few. Nine bits give 2⁹ = 512 codes.",
    },
    {
        "id": "ch1-13",
        "topic": "图像表示",
        "front": "A file has only a 64-byte header and a raw 128 × 96 bitmap at 8 bits per pixel. How many bytes?",
        "back": "The pixels take 128 × 96 × 8 ÷ 8 = 12,288 bytes. Add the 64-byte header to get 12,352 bytes.",
    },
    {
        "id": "ch1-14",
        "topic": "图像表示",
        "front": "A viewer doubles a bitmap’s displayed width and height. Does the file grow?",
        "back": "No. Zooming changes only the display. Doubling both stored dimensions quadruples the pixel count.",
    },
    {
        "id": "ch1-15",
        "topic": "图像表示",
        "front": "What could a vector drawing list store for a filled circle?",
        "back": "The circle’s centre coordinates, radius, fill colour, outline colour and line width.",
    },
    {
        "id": "ch1-16",
        "topic": "图像表示",
        "front": "Choose a graphic type for a simple logo on a billboard and one for a photograph. Why?",
        "back": "A vector logo stays sharp when enlarged. A bitmap captures fine colour detail in the photograph.",
    },
    {
        "id": "ch1-17",
        "topic": "声音采样",
        "front": "How does a recorder turn 1 channel of analogue sound into a sequence of binary samples?",
        "back": "Sample the amplitude at regular intervals. Quantise each sample and encode its level in binary.",
    },
    {
        "id": "ch1-18",
        "topic": "声音采样",
        "front": "A recording has 1 channel. Only its sampling rate rises from 8 kHz to 16 kHz. What changes?",
        "back": "Samples per second rise from 8,000 to 16,000. Raw size doubles. Amplitude levels stay the same.",
    },
    {
        "id": "ch1-19",
        "topic": "声音采样",
        "front": "A clip has 1 channel. Only sample resolution rises from 8 to 16 bits. Compare levels and raw size.",
        "back": "Levels rise from 256 to 65,536 (×256). Each sample takes two bytes instead of one. Raw size doubles.",
    },
    {
        "id": "ch1-20",
        "topic": "声音采样",
        "front": "A 4-second clip has 2 channels at 24 kHz each and 16 bits per sample. How many bytes of raw audio?",
        "back": "24,000 × 4 × 2 channels × 16 bits ÷ 8 = 384,000 bytes. A recording with 2 channels is stereo.",
    },
    {
        "id": "ch1-21",
        "topic": "数据压缩",
        "front": "How could a dictionary compress repeated words or vector drawing commands?",
        "back": "Replace repeated sequences with short codes. Store each sequence once in a dictionary for lookup.",
    },
    {
        "id": "ch1-22",
        "topic": "数据压缩",
        "front": "Encode BBBBBBBBWWB as RLE pairs in (count, value) order. How many bytes at one byte per field?",
        "back": "(8,B) (2,W) (1,B). Three pairs take 3 × 2 = 6 bytes. The final B starts a new run.",
    },
    {
        "id": "ch1-23",
        "topic": "数据压缩",
        "front": "Eight 1-byte pixels alternate black and white. Will 2-byte RLE pairs save space?",
        "back": "No. The colours alternate so each run has one pixel. Eight pairs need 16 bytes instead of 8.",
    },
    {
        "id": "ch1-24",
        "topic": "数据压缩",
        "front": "Why can lossy compression suit a podcast but not an executable program?",
        "back": "A podcast can omit less audible sounds. Losing one bit of an executable can change an instruction.",
    },
]


# Each key refers to the original worked example above. It is never a second
# school card ID. Keep the original prompts intact for saved work and relays.
_CONCEPTS = {
    "ch1-01": (
        "Why does 1 MiB hold more bytes than 1 MB?",
        "A MiB contains 1,024 KiB of 1,024 bytes each. An MB contains 1,000 kB of 1,000 bytes each.",
    ),
    "ch1-02": (
        "Why can you add leading zeros to fill an unsigned binary byte?",
        "Each added bit contributes zero. The original bits keep their place values.",
    ),
    "ch1-03": (
        "Why does one hexadecimal digit fit exactly four bits?",
        "Four bits give 16 patterns, one for each hex digit from 0 to F.",
    ),
    "ch1-04": (
        "What does each group of four bits represent in standard BCD?",
        "One decimal digit. Only the codes 0000 to 1001 are valid, even when two digits share a byte.",
    ),
    "ch1-05": (
        "How do you negate a positive value in one’s and two’s complement?",
        "Invert every bit for one’s complement. For two’s complement, invert every bit and then add 1.",
    ),
    "ch1-06": (
        "How does the leftmost bit of a byte differ in unsigned binary and two’s complement?",
        "Its weight is +128 in unsigned binary and −128 in two’s complement. The other weights stay the same.",
    ),
    "ch1-07": (
        "How can a binary adder subtract B from A using two’s complement?",
        "Invert the bits of B, add 1, then add the result to A. Keep only the original number of bits.",
    ),
    "ch1-08": (
        "How can the signs reveal overflow in two’s complement addition?",
        "Both inputs have the same sign, but the stored sum has the opposite sign.",
    ),
    "ch1-09": (
        "How can you find the ASCII code for any capital letter if you know the code for A?",
        "The capitals A to Z have consecutive codes. Each step forward adds 1 to the code.",
    ),
    "ch1-10": (
        "Why can two extended ASCII systems display the same byte differently?",
        "Different code pages can assign different characters to the same byte in the range 128 to 255.",
    ),
    "ch1-11": (
        "Why can two Unicode code points take up different amounts of space in UTF-8?",
        "UTF-8 uses one to four bytes per code point. A takes one byte and the euro sign takes three.",
    ),
    "ch1-12": (
        "How does one extra bit of colour depth affect the number of possible colours?",
        "It doubles the number of colour codes per pixel. Each old code can now end in either 0 or 1.",
    ),
    "ch1-13": (
        "Why can an uncompressed bitmap file be larger than its pixel data?",
        "The file also has a header that stores metadata such as image dimensions and colour depth.",
    ),
    "ch1-14": (
        "Does zooming in on a saved bitmap make the file larger?",
        "No. Zoom changes the view. The stored pixels and colour depth stay the same.",
    ),
    "ch1-15": (
        "How does a vector drawing list describe a filled circle?",
        "It records the centre coordinates, radius and fill colour, plus any outline colour and width.",
    ),
    "ch1-16": (
        "Why use vectors for a logo and a bitmap for a photograph?",
        "A vector logo stays sharp when enlarged. A bitmap captures fine colour detail in a photograph.",
    ),
    "ch1-17": (
        "How does a recorder turn 1 channel of analogue sound into a sequence of binary samples?",
        "Sample the amplitude at regular intervals. Quantise each sample and encode its level in binary.",
    ),
    "ch1-18": (
        "A recording has 1 channel. What changes when you increase only the sampling rate?",
        "The recorder takes more samples per second. The number of amplitude levels stays the same.",
    ),
    "ch1-19": (
        "A recording has 1 channel. How can increasing sample resolution improve it?",
        "More bits per sample give more amplitude levels, so the recorder can round to a closer level.",
    ),
    "ch1-20": (
        "Why do 2 channels need twice the raw data of 1 channel at the same rate, bit depth and duration?",
        "Each channel stores a sample at each instant. Stereo has 2 channels and mono has 1.",
    ),
    "ch1-21": (
        "How does dictionary compression avoid storing a long word many times?",
        "The dictionary stores the word once. A short code points to that entry each time the word occurs.",
    ),
    "ch1-22": (
        "When does run-length encoding (RLE) start a new count for a row of pixels?",
        "Start a new pair if the next pixel has a different value or the current count is full.",
    ),
    "ch1-23": (
        "Why can RLE make a row of alternating black and white pixels larger?",
        "Each run has just one pixel. Storing a count with every pixel adds extra data.",
    ),
    "ch1-24": (
        "Why can lossy compression suit a podcast but not an executable program?",
        "A podcast can omit less audible sounds. Losing one bit of an executable can change an instruction.",
    ),
}

CONCEPT_CARDS = [
    {**card, "front": _CONCEPTS[card["id"]][0], "back": _CONCEPTS[card["id"]][1]}
    for card in CARDS
]
