"""Original 9618 Paper 1 practice. Keep the marking key on the server."""

from dataclasses import dataclass
import re


@dataclass(frozen=True)
class _Exercise:
    topic: str
    prompt: str
    unit: str
    expected: str
    hint: str
    explanation: str


_ITEMS = {
    "ch1-binary": _Exercise(
        "Unsigned binary",
        "A sensor outputs the unsigned binary value 10110110. Write its denary value.",
        "denary", "182",
        "Start with 1 on the right. Double the value for each position to the left. Add values only where the bit is 1.",
        "The top bit also contributes to the value. 128 + 32 + 16 + 4 + 2 = 182.",
    ),
    "ch1-denary": _Exercise(
        "8-bit binary",
        "Write the denary number 77 as an unsigned 8-bit binary value. Include leading zeros.",
        "8 bits", "01001101",
        "Work from 128 to 1. Write 1 and subtract a place value if it fits the remainder, otherwise write 0.",
        "77 = 64 + 8 + 4 + 1. Keep a leading zero in the 128 position to give 01001101.",
    ),
    "ch1-hex": _Exercise(
        "Hexadecimal",
        "A colour component is stored as 11011010. Write its value using two hexadecimal digits.",
        "hex", "DA",
        "Split the byte into two groups of four. Convert each group separately. Use A to F for 10 to 15.",
        "1101 is 13 or D. 1010 is 10 or A. Keep that order to obtain DA.",
    ),
    "ch1-signed": _Exercise(
        "Two’s complement",
        "A temperature reading is stored as 11101001 in 8-bit two’s complement. "
        "Write the signed value in denary.",
        "denary", "-23",
        "In eight bits the top bit is worth −128. The other place values are positive. Check the sign first.",
        "Add the place values: −128 + 64 + 32 + 8 + 1 = −23.",
    ),
    "ch1-depth": _Exercise(
        "Colour depth",
        "An icon uses 40 different colours. What is the minimum number of bits per pixel "
        "needed to give every colour a distinct fixed-length code?",
        "bits/pixel", "6",
        "Each extra bit doubles the available colours. Find the smallest power of two that covers all the colours.",
        "Five bits give 32 codes and six bits give 64. For 40 colours the minimum is six bits.",
    ),
    "ch1-bitmap": _Exercise(
        "Bitmap storage",
        "An uncompressed bitmap is 160 pixels wide and 96 pixels high. Each pixel uses 4 bits. "
        "Calculate the size of the pixel data in bytes. Ignore headers, palettes and padding.",
        "bytes", "7680",
        "Multiply width by height to count pixels, then multiply by bits per pixel. Check whether the question asks for bits or bytes.",
        "160 × 96 × 4 = 61,440 bits. Divide by 8 to get 7,680 bytes.",
    ),
    "ch1-sound": _Exercise(
        "Sound sampling",
        "A 2-second stereo recording has two channels. Each channel is sampled at 8 kHz "
        "with 16 bits per sample. Calculate the uncompressed audio size in bytes. Ignore the header.",
        "bytes", "64000",
        "Convert kHz to Hz. Multiply samples per second by duration, channels and bits per sample. Convert to bytes last.",
        "8,000 samples per second × 2 seconds × 2 channels × 16 bits ÷ 8 = 64,000 bytes.",
    ),
}


def exercises() -> list[dict[str, str]]:
    """Return fresh public records in teaching order, without marking data."""
    return [
        {"id": key, "topic": item.topic, "prompt": item.prompt, "unit": item.unit}
        for key, item in _ITEMS.items()
    ]


def _normalize(key: str, answer: str) -> str:
    if not isinstance(answer, str) or len(answer) > 48:
        raise ValueError("Use up to 48 characters.")
    value = answer.strip(" \t")
    if key == "ch1-denary":
        if not re.fullmatch(r"[01]{4} ?[01]{4}", value):
            raise ValueError("Enter exactly eight binary digits, including leading zeros.")
        return value.replace(" ", "")
    if key == "ch1-hex":
        if not re.fullmatch(r"[0-9A-Fa-f]{2}", value):
            raise ValueError("Enter two hexadecimal digits using 0–9 or A–F.")
        return value.upper()
    value = value.replace("−", "-")
    if not re.fullmatch(r"[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)", value):
        raise ValueError("Enter a denary integer without units or working.")
    return str(int(value.replace(",", "")))


def grade(id: str, answer: str) -> dict[str, bool | str]:
    """Check a single answer locally. Invalid input is distinct from a wrong answer."""
    if not isinstance(id, str) or id not in _ITEMS:
        raise ValueError("Exercise not found.")
    item = _ITEMS[id]
    value = _normalize(id, answer)
    correct = value == item.expected
    hint = item.hint
    if id == "ch1-sound" and value == "32000":
        hint = "Check both channels. Stereo stores left and right separately."
    elif item.unit == "bytes" and value == str(8 * int(item.expected)):
        hint = "You found the number of bits. Convert to bytes by dividing by 8."
    return {"correct": correct, "feedback": item.explanation if correct else hint}
