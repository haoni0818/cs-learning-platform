"""Teacher-curated Chapter 1 self-checks, bound to reviewed local paper images.

These are server-only keys for individual fields or specific intermediate
results. A correct check cannot award exam marks or certify a whole subpart.
Publish only an explicit allowlist of student fields, never these objects.
"""
from dataclasses import dataclass, field
import re


@dataclass(frozen=True, slots=True)
class Drill:
    key: str
    topic: str
    question_id: str
    part: str
    task: str
    start: float
    end: float
    format: str
    hint: str
    explanation: str = field(repr=False)
    image_sha256: str
    answer: str = field(repr=False)


def _item(topic, qid, part, start, end, fmt, answer, task, hint, explanation, image):
    # A key identifies *one* checked field. Increment v1 if the field changes.
    return Drill(
        key="v1-" + qid + "-" + "-".join(re.findall(r"[a-z]+", part)),
        topic=topic, question_id="9618_" + qid, part=part,
        task=task, start=start, end=end, format=fmt, hint=hint, explanation=explanation,
        image_sha256=image, answer=answer,
    )


# Fractions are measured from the top of the complete published PNG, including
# any stitched pages. Cover the context needed to answer the chosen field.
DRILLS = (
    _item("数制与单位", "s24_13_q1", "(a)", 0, .196, "integer", "3072",
          "Fill the second gap only. Give the number of bytes.",
          "The prefix is kibi. Find the bytes in one KiB, then multiply by the quantity.",
          "Kibi means 2¹⁰. Therefore 3 KiB = 3 × 1024 = 3072 bytes.",
          "30a46235cd4e9fd9388a23cdbe5bc7fff28759c3a02caa7fa622aef3f0b9f2e6"),
    _item("数制与单位", "w22_13_q9", "(a)(i)", 0, .329, "hex", "93",
          "Answer (i) only. Enter two hexadecimal digits.",
          "Group the bits in fours from the right. Convert each group separately.",
          "The left group 1001 gives 8 + 1 and the right group 0011 gives 2 + 1. Together they form 93 in hexadecimal.",
          "d76008a6419faa6fc5f61d9fb0840f244c128bcbb61a96f833af5137ceacf84a"),
    _item("数制与单位", "w23_12_q3", "(b)(ii)", .315, .513, "integer", "865",
          "Convert the BCD value shown to a denary integer.",
          "Each four-bit group represents one denary digit. Read the digits in order.",
          "1000, 0110 and 0101 represent 8, 6 and 5 respectively, giving 865.",
          "bf7fb6379640dc70889e77981398f2694441f6cf7f0f64f16cf5b623d6d90ea3"),
    _item("数制与单位", "s25_12_q2", "(a)", 0, .177, "binary", "001000101110",
          "Complete only the Binary column. Use all 12 bits.",
          "Find powers of two that sum to the target value. Set those bits to 1 and include leading zeros.",
          "558 = 512 + 32 + 8 + 4 + 2. In 12 bits this is 0010 0010 1110.",
          "53ef5dc60eb6601a978352cf1d85ee23ffc472a352450f1d800145b67ee3959c"),

    _item("补码运算", "s22_11_q1", "(b)", .189, .384, "binary", "10011100",
          "Write the negative value in eight-bit two's complement.",
          "Write the magnitude in eight bits. Invert all the bits, then recall the final step for two's complement.",
          "The positive value is 0110 0100. Invert to obtain 1001 1011. Adding 1 gives 1001 1100.",
          "398fe6276934835306c1bfadc7983af2edaf60e27b50848084fc4961d148a3f8"),
    _item("补码运算", "s23_12_q4", "(b)", .140, .496, "binary", "10000111",
          "Enter the eight-bit ones' complement result. The exam also requires working.",
          "Write the magnitude in eight bits and invert every bit. Check which complement is required.",
          "120 is 0111 1000. Inverting all bits gives 1000 0111. This completes the ones' complement conversion.",
          "2831919ba2429c2beea9043ff8f5d685e303673edf5692709e2c79a64cfc2024"),
    _item("补码运算", "s26_13_q6", "(c)", .551, .626, "integer", "1713",
          "Convert the 12-bit two's complement value shown to a signed denary integer.",
          "Check whether the most significant bit contributes a negative value.",
          "The leading bit is 0. Add the positive place values to obtain 1024 + 512 + 128 + 32 + 16 + 1 = 1713.",
          "a3e3a2c3891b77fc24edaecbbb7fca691567365f0572ea5b13db4d26c5d8a20f"),
    _item("补码运算", "w25_11_q1", "(a)(iii)", .159, .320, "integer", "-68",
          "Enter the signed denary result. The exam also requires working.",
          "The leading bit is 1. Invert all 12 bits and add 1 to find the magnitude.",
          "Inverting gives 0000 0100 0011. Adding 1 gives 0000 0100 0100. The magnitude is 64 + 4, so the original value is −68.",
          "5621204645063dc48c1ba52078f54963070955c831709a926db06e0043e8e430"),

    _item("字符编码", "s21_12_q6", "(c)(ii)", .624, 1, "integer", "53",
          "Answer (ii) only. Give the character code in denary.",
          "Unicode codes for the decimal digits are consecutive. Count the steps from the given character.",
          "The character 5 is four places after 1. Its code is 49 + 4 = 53.",
          "ad4061bcc44c0c49725fb41082c7aad0d4ef5bbacb406c356f71ab3b07a997ef"),
    _item("字符编码", "w25_12_q7", "(c)(ii)", .409, .590, "hex", "68",
          "Answer (ii) only. Write the ASCII code of h in two hexadecimal digits.",
          "Divide the given denary value by 16. Use the quotient and remainder as the two digits.",
          "104 = 6 × 16 + 8. The quotient 6 and remainder 8 give 68 in hexadecimal.",
          "e4ac7afa78e48a2e720f29ca567603af923e28a7f39e275548183bdf6613a939"),
    _item("字符编码", "s26_11_q1", "(a)(i)", 0, .170, "hex", "38F",
          "In the row for denary 911, enter the three hexadecimal digits.",
          "Check the binary value in the same row. Four final ones correspond to a hexadecimal letter.",
          "0011, 1000 and 1111 give 3, 8 and F. Check 3 × 256 + 8 × 16 + 15 = 911.",
          "c325d4cb0f8a92a6f8f645c69e0fcf9f8e9738782045f8f3554a1e20e2630fea"),
    _item("字符编码", "s25_11_q3", "(b)(ii)", .741, .870, "integer", "10094",
          "Answer (ii) only. Convert the binary character code to a denary integer.",
          "Group the bits in fours. Convert to four hexadecimal digits, then expand using powers of 16.",
          "The groups give 2, 7, 6 and E. The code is 2 × 4096 + 7 × 256 + 6 × 16 + 14 = 10094.",
          "0f500d044603855245a30236085da2c75f9d9701f85fb358159b2e7e8d341928"),

    _item("图像表示", "w24_13_q6", "(b)(i)", .111, .169, "integer", "256",
          "Give the maximum number of colours at this bit depth as a denary integer.",
          "Each bit has two possible states. Count every combination, including all zeros.",
          "Eight bits per pixel give 2⁸ = 256 codes. The highest code is 255 and the count includes zero.",
          "91d05d820016db84941e77606e400216c0defec63b36e6deb8d518305c55a799"),
    _item("图像表示", "w23_13_q2", "(b)", .325, 1, "integer", "4096",
          "Enter the file size in KiB. The exam also requires working.",
          "Multiply the width by the height in pixels. Convert bits per pixel to bytes, then convert the total to KiB.",
          "Each pixel uses 16 ÷ 8 = 2 bytes. The size is 2048 × 1024 × 2 ÷ 1024 = 4096 KiB.",
          "71fe345df4a6bbb103c083ccb4a14ca9db1a8561388b8a899820e1bfa12cd38e"),
    _item("图像表示", "s24_13_q2", "(a)", 0, .317, "integer", "48",
          "Enter the photograph size in MB. The exam also requires working.",
          "The size of each pixel is already in bytes. Check the decimal multiplier for MB.",
          "4000 × 3000 × 4 = 48,000,000 bytes. Divide by 1,000,000 to obtain 48 MB.",
          "090220a7baffc6be9e325f0fd607bb5d596ca3677fcc79af9bcdd4f53cf9eff5"),
    _item("图像表示", "s26_11_q5", "(b)", .293, .570, "word", "property",
          "Fill the second gap only. Enter the vector graphics term as one word.",
          "A line is an object. What do its width and colour describe?",
          "Width and colour can each be changed independently. Each is a property of the object.",
          "564a941d1ec159484ddad26d43230a267abf81241e520a2ffaf926e240951af8"),

    _item("声音采样", "s26_12_q4", "(a)", 0, .146, "integer", "44100",
          "Enter the samples per second as an integer. The exam also requires a definition of sampling rate.",
          "Convert kHz to Hz. Relate frequency to the number of measurements per second.",
          "44.1 kHz = 44,100 Hz. The amplitude of the sound wave is sampled 44,100 times per second.",
          "7bcd8d4ec709dfe8d2b840f86f4580acbeaf665e696ba3c013c53a4be9c01a85"),
    _item("声音采样", "s26_13_q3", "(a)", 0, .092, "integer", "16",
          "Enter the bits per sample as an integer. The exam also requires a definition of sampling resolution.",
          "The question gives bytes per sample. How many bits make up each byte?",
          "Each byte has 8 bits, so 2 × 8 = 16 bits. Each amplitude can be stored as a 16-bit binary value.",
          "595ec9a06888a5d04c6e3a82ce52b8a91a92ba007ce1d538beea30716eb2b84c"),
    _item("声音采样", "s25_13_q1", "(b)", .344, .499, "word", "sampling resolution",
          "Complete the second row only. Enter two words beginning with sampling.",
          "This row describes how many bits represent each sample. A different quantity measures samples per second.",
          "Sampling resolution is the number of bits per sample. More bits allow more distinct amplitude levels.",
          "aac99d5531197ddc3507410f6619d7dd8974e5e46679edc61a7656a7aaefa713"),
    _item("声音采样", "w22_13_q1", "(b)", .325, .700, "integer", "120",
          "For (b), enter the recording size in MB. The exam also requires working.",
          "Convert the rate to samples per second and the duration to seconds. Multiply the sample count by the bytes per sample.",
          "50,000 × 1200 = 60,000,000 samples. At 2 bytes each, the recording takes 120,000,000 bytes, or 120 MB.",
          "4f69f823f2a98d941f8063d2f3fb961c4fa80a1142c62cd903ed556419cfbdf4"),

    _item("数据压缩", "s22_12_q1", "(d)", .844, 1, "word", "10B",
          "Give the RLE for this row using a count and colour letter. The exam also requires an explanation.",
          "Start a new run only when the colour changes. Include the first occurrence in the count.",
          "The row contains ten consecutive B pixels. A single run, 10B, represents them all.",
          "db5819f7ef19b19e14c686c21659cb89f5a28aa629ffab4a749bad8bcb7dc8ef"),
    _item("数据压缩", "s26_12_q1", "(d)(ii)", .501, .849, "word", "2R4W",
          "Encode only the first row from left to right using RLE count and colour pairs. The exam also requires an explanation.",
          "Count each run from the left. Start a new group at each colour change and keep the runs in order.",
          "The first row contains two R pixels followed by four W pixels. Write 2R 4W, or R2 W4 if colour comes first.",
          "8a632ae3e9bae8c5b446f8b860426c4560614e80d3e7ba13efc43e74604f7bdb"),
    _item("数据压缩", "w22_12_q8", "(c)(i)", .600, .840, "word", "AB AB FF FF 1D 67",
          "Fill the blank row on the left. Decode the runs on the right into two-digit hexadecimal colour values separated by spaces.",
          "Follow the example. Each group starts with a count followed by two digits representing one colour.",
          "Each of the first two runs contains two pixels. Each of the last two contains one. The row is AB AB FF FF 1D 67.",
          "25c4332f63ab09fb52f3ff6efa5a2d70788ff3385269704ad2a03c32aa4b39ab"),
    _item("数据压缩", "w25_12_q6", "(b)", .132, .438, "word", "Science is Amazing!",
          "Use the dictionary to decode the three words in order. Separate them with spaces and keep the punctuation.",
          "Each group of eight bits gives one identifier. Convert each to denary, then look it up in the table.",
          "The identifiers are 56, 60 and 62. Each short code refers to a dictionary entry, giving Science is Amazing!",
          "61bd11a42a69839271c7928432a9c3aab35cf7b01f53c731e45915818383d905"),
)


# Accept keyboard variants deliberately. General Unicode compatibility folding
# would also turn exponents and circled numbers into ordinary digits.
_WIDTH = str.maketrans({
    **{chr(c + 0xFEE0): chr(c) for c in range(0x21, 0x7F)},
    "−": "-", "–": "-", "﹣": "-", "　": " ", "\u00a0": " ", "\u202f": " ",
})
_UNITS = {
    "9618_s24_13_q1": ("B", "byte", "bytes", "字节"),
    "9618_w23_13_q2": ("KiB", "kibibyte", "kibibytes"),
    "9618_s24_13_q2": ("MB", "megabyte", "megabytes"),
    "9618_w22_13_q1": ("MB", "megabyte", "megabytes"),
    "9618_s26_12_q4": ("Hz", "samples/s", "samples per second", "次/秒"),
    "9618_s26_13_q3": ("bits", "bit", "位"),
}


def _integer(drill, text):
    for unit in _UNITS.get(drill.question_id, ()):
        if text.endswith(unit):
            text = text[:-len(unit)].rstrip(" ")
            break
    if not re.fullmatch(r"[+-]? *(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?: [0-9]{3})+)", text):
        raise ValueError("Enter a denary integer, including the minus sign if negative. Omit units and working.")
    return int(text.replace(",", "").replace(" ", "")) == int(drill.answer)


def _word(drill, text):
    if drill.question_id in ("9618_s22_12_q1", "9618_s26_12_q1"):
        code = text.upper().replace(" ", "")
        if not re.fullmatch(r"(?:[1-9][0-9]*[A-Z],?)+|(?:[A-Z][1-9][0-9]*,?)+", code) or code.endswith(","):
            raise ValueError("Use a positive count and one colour letter per run. Keep the same order throughout.")
        return code.replace(",", "") in (drill.answer, re.sub(r"([0-9]+)([A-Z])", r"\2\1", drill.answer))
    if drill.question_id == "9618_w22_12_q8":
        if not re.fullmatch(r"[A-Fa-f0-9]{2}(?:(?:, ?| )?[A-Fa-f0-9]{2})*", text):
            raise ValueError("Use two hexadecimal digits per colour. You may separate the values with spaces.")
        return text.upper().replace(",", "").replace(" ", "") == drill.answer.replace(" ", "")
    if drill.question_id == "9618_w25_12_q6":
        if not re.fullmatch(r"[A-Za-z]+!?(?: [A-Za-z]+!?){2}", text):
            raise ValueError("Enter three words in order, separated by spaces. Keep the punctuation shown in the dictionary.")
        return text.casefold() == drill.answer.casefold()
    if not re.fullmatch(r"[A-Za-z]+(?: [A-Za-z]+)*", text):
        raise ValueError("Enter the term in English.")
    return text.casefold() == drill.answer.casefold()


def check(drill: Drill, value: str) -> bool:
    """Return correctness for a well-formed response. Malformed input costs no try."""
    if not isinstance(value, str) or not 1 <= len(value) <= 64:
        raise ValueError("Enter 1 to 64 characters.")
    text = re.sub(" +", " ", value.translate(_WIDTH).strip(" "))
    if not text or any(ord(c) < 32 or ord(c) == 127 for c in text):
        raise ValueError("Enter your answer on one line.")
    if drill.format == "integer":
        return _integer(drill, text)
    if drill.format in ("binary", "hex"):
        binary = drill.format == "binary"
        number = text.upper().removeprefix("0B" if binary else "0X").replace(" ", "")
        if (len(number) != len(drill.answer) or
                not re.fullmatch(r"[01]+" if binary else r"[0-9A-F]+", number)):
            base = "binary" if binary else "hexadecimal"
            raise ValueError(f"Use exactly {len(drill.answer)} {base} digits. You may group the digits with spaces.")
        return number == drill.answer
    if drill.format == "word":
        return _word(drill, text)
    raise ValueError("Unsupported answer format.")
