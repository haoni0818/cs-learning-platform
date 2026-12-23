"""Small conceptual checks for unique distractors, never a claim about intent.

Only closed, version-stable codes are persisted. Public copy is independent of
the entered value, solution, grade and learner. No template parsing at runtime.
"""
from dataclasses import replace

import daily_items


# Each pair tests a method on a separate example, not the pending calculation.
# Index counts from zero. This is optional, ungraded browser-side practice.
_CHECKS = {
    "prefix": ("Which unit uses a factor of 1024?","kB","KiB",1,
               "KiB uses a binary prefix and kB uses a decimal one. For MiB and MB, apply the corresponding factor twice."),
    "difference": ("The question asks how many more. Once both values use the same unit, what do you find?","The difference","The sum",0,
                   "Subtract the smaller total from the larger total. Multiply each by its stated quantity first."),
    "order": ("When dividing by two repeatedly, where does the first remainder go?","Left end","Right end",1,
              "The first remainder gives the units bit. Write subsequent remainders to its left."),
    "bcd": ("Which parts of denary 37 do you encode separately in BCD?","3 and 7","32 and 5",0,
            "BCD uses four bits for each denary digit. Ordinary binary uses place values for the whole number."),
    "hex": ("After splitting a byte into nibbles, where does the high nibble go?","Left","Right",0,
            "Each group gives one hexadecimal digit. Keep the groups in order and read each from highest to lowest place value."),
    "ones": ("How do you form the ones' complement of a negative value from its positive magnitude?","Change only the first bit","Invert every bit",1,
             "Invert every bit, including leading zeros. For two's complement, add 1 afterwards."),
    "twos": ("For two's complement, what comes after inverting all the bits of the positive value?","Add 1","Stop",0,
             "Inverting gives ones' complement. Add 1 to get two's complement. Keep the specified bit width throughout."),
    "signed": ("What is the weight of the most significant bit in four-bit two's complement?","+8","−8",1,
               "The most significant bit has a negative weight. Add the positive contributions of the remaining bits."),
    "overflow": ("What does a fixed-width register retain after overflow in two's complement addition?","Low-order bits","Maximum possible value",0,
                 "Keep the low-order bits that fit and interpret them as a signed value. The mathematical sum can exceed the available range."),
    "ascii": ("How many steps separate uppercase D and uppercase F?","Three","Two",1,
              "D to E takes one step and E to F takes another. Add the steps to the starting code before converting."),
    "case": ("Do uppercase M and lowercase m have the same ASCII code?","No","Yes",0,
             "Each case has its own sequence of consecutive codes. The first letter has offset zero."),
    "utf": ("How should you start when UTF-8 characters use different numbers of bytes?","Use the character count as bytes","Group characters by byte length",1,
            "Multiply each group size by its stated bytes per character, then add the results."),
    "pack": ("How do you store the final bit when packing 17 bits into bytes?","Pad the final byte","Discard the remaining bit",0,
             "Each byte holds eight bits. Keep all the data and pad only at the end."),
    "depth": ("Three bits represent eight colours. Do nine colours need another bit?","No","Yes",1,
              "Choose the smallest bit count that gives enough codes. An exact fit is sufficient."),
    "header": ("How often should you count the file header for several objects in one file?","Once per file","Once per object",0,
               "Find the total object or pixel data first. Convert to the same units and add the header once."),
    "object": ("Which parts of a circle record repeat for every object?","Coordinates only","All properties",1,
               "List the bytes for coordinates, radius and fill colour for one circle. Multiply the total by the number of circles."),
    "bytes": ("How do you convert 24 bits to bytes?","Divide by 8","Multiply by 8",0,
              "Each byte contains eight bits. Label the starting and target units before choosing the operation."),
    "bpp": ("To find bits per pixel, first convert the pixel data size in bytes to what?","Total pixel count","Total bits of pixel data",1,
            "Remove the header. Multiply the remaining bytes by eight, then divide by width × height."),
    "levels": ("How many two-bit values are there from 00 to 11?","Four","Three",0,
               "Include zero. Each extra bit doubles the number of possible values."),
    "channel": ("A recording has 2 channels, left and right. For the left channel's sample count, do you include the right channel?","Yes","No",1,
                "The given rate applies to each channel separately. Multiply one channel's rate by the duration."),
    "time": ("Which time unit matches a rate in samples per second?","Seconds","Milliseconds",0,
             "Use seconds with Hz. Multiply kHz by 1000 and divide milliseconds by 1000. The factors cancel."),
    "stereo": ("A recording has 2 channels. How do you find the total amount of raw audio data?","Use only the left channel","Add both channels",1,
               "The rate is per channel. Each channel stores its own samples, so include both sets."),
    "khz": ("How do you convert 3 kHz to Hz?","Multiply by 1000","Divide by 1000",0,
            "The k means one thousand. Express the rate in samples per second before multiplying by seconds."),
    "sample": ("What do you multiply the total sample count by to obtain the total bits?","Sample rate again","Bits per sample",1,
               "Multiply the sample count by the bits per sample. Divide by eight if the answer must be in bytes."),
    "duration": ("Which rate lets you divide a size in bytes directly to find the duration?","Bytes per second","Bits per second",0,
                 "Dividing total bytes by bytes per second gives seconds. You can also convert both quantities to bits."),
    "runs": ("Can the first and last B in BWWB share a run?","Yes","No",1,
             "Run-length encoding merges only consecutive identical symbols. Store the length and colour of each run."),
    "limit": ("A run holds at most ten pixels. How many runs store twenty identical pixels?","Two","Three",0,
              "Use the longest possible runs. Add a run only if pixels remain."),
    "dict": ("What must the compressed size include in dictionary compression?","Replacement codes only","Dictionary and all replacement codes",1,
             "Store the word and its code in the dictionary, plus one code for each occurrence. Subtract all these bytes from the original size."),
    "saved": ("Which denominator gives the percentage of the original size saved?","Original size","Compressed size",0,
              "Divide the difference between the original and new sizes by the original size. Multiply by 100."),
}

# Codes are shared only when the same advice is appropriate on both items.
_RULES = {
    "same_prefix": ("prefix","Binary and decimal prefixes","Check whether you used the same multiplier for the units with and without i."),
    "one_block": ("difference","Check the quantity","This matches the difference for one unit. Check how many units are given on each side."),
    "binary_total": ("difference","Include the smaller amount","This matches the larger byte total. Compare it with the smaller total."),
    "decimal_total": ("difference","Compare both quantities","This matches the decimal byte total. Write both totals before subtracting."),
    "reverse_byte": ("order","Check bit order","Start at the units bit. Writing remainders from left to right can reverse their order."),
    "bcd_for_binary": ("bcd","Whole number or individual digits?","This matches encoding each denary digit separately. Check which representation the question requires."),
    "swapped_nibbles": ("hex","Check the two nibbles","Check the positions of the high and low nibbles. Keep leading zeros."),
    "reversed_hex": ("hex","Read the bits in order","Group every four bits from left to right, keeping the original order."),
    "whole_bcd": ("bcd","One BCD group per digit","This matches the whole number in ordinary binary. Check the BCD requirement."),
    "swapped_bcd": ("bcd","Align tens and units","Find the four bits for the tens digit. Give the units digit a full group too."),
    "extra_one": ("ones","When to stop in ones' complement","This matches the two's complement value. Check which representation is requested."),
    "missing_one": ("twos","After inverting","This is the ones' complement value. Check whether there is one more step."),
    "ones_sign": ("ones","Which bits change?","This matches changing only the sign bit. Check the ones' complement rule."),
    "ones_positive": ("ones","Check the sign","These bits represent the positive value. Check the minus sign in the question."),
    "sign_magnitude": ("twos","What does the sign bit mean?","This matches sign and magnitude. Check the required representation."),
    "positive_bits": ("twos","Check the sign","These bits match the positive value. Check the number you need to represent."),
    "unsigned_register": ("signed","Weight of the leading bit","This matches the unsigned value. Label each bit with its two's complement weight."),
    "sign_only": ("signed","Reading a negative number","This matches treating the first bit as just a sign. Find its contribution to the total."),
    "drop_sign": ("signed","Include the first bit","This matches the sum of the low seven bits. Check the weight of the first bit."),
    "unsigned_sum": ("overflow","Sum and stored value","This matches the mathematical sum. Read the stored bits at the stated width."),
    "saturate_sum": ("overflow","Outside the range","Read how the adder handles overflow. Look for the words “keeps the low 8 bits”."),
    "ascii_start": ("ascii","Count to the target letter","This represents the given letter. Count the steps to the target."),
    "ascii_offset": ("ascii","Offset and character code","This matches the offset alone. Include the starting character's code."),
    "ascii_lower": ("case","Check the target letter","This code represents a lowercase letter. Look for the word “capital”."),
    "ascii_upper": ("case","Check letter case","Check the word “lowercase”. Uppercase and lowercase letters have different ASCII codes."),
    "ascii_before": ("case","Count from zero","Label the offsets from the starting letter. Its own offset is zero."),
    "count_chars": ("utf","Characters and bytes","This matches the character count. Check how many bytes each character type uses."),
    "double_chars": ("utf","Variable-length codes","This assumes two bytes per character. Use the lengths stated for each group."),
    "all_triple": ("utf","Length of ASCII characters","This assumes three bytes per character. Calculate each group separately."),
    "only_han": ("utf","Include both groups","Check that you counted the storage used by all ASCII letters."),
    "only_ascii": ("utf","Include both groups","Check that you counted the storage used by the Chinese characters."),
    "pack_floor": ("pack","Count leftover bits","This counts only full bytes. Check whether any bits remain at the end."),
    "byte_each": ("pack","Where does padding go?","This uses one byte per character. The question specifies padding only at the end."),
    "pack_bits": ("bytes","From bits to whole bytes","This matches the total bits before packing. Check the units and any partial final byte."),
    "colour_count": ("depth","Colour count and bit depth","Check whether you need the number of colours or the bits needed for each colour."),
    "depth_floor": ("depth","Check the number of codes","How many colours does your bit depth allow? Check whether this covers them all."),
    "depth_extra": ("depth","Minimum colour depth","Try one fewer bit and count the available codes. Look for the word “minimum”."),
    "omit_header": ("header","Include the file header","This matches the data size alone. Check whether the question gives a header."),
    "omit_fill": ("object","Include every property","Check the fill colour storage in each circle record."),
    "repeat_header": ("header","Count the header once","Check whether you included the file header in each circle record."),
    "one_record": ("object","From one circle to the file","This matches the properties of one circle. Include the object count and the header."),
    "pixels_bits": ("bytes","Use matching units","Check whether your pixel data is still in bits. The header is already in bytes."),
    "bitmap_bits": ("bytes","Pixel data and header","This matches the total pixel bits. Check the units, then include the header."),
    "header_as_bits": ("header","Units of the header","Check whether you divided the header size by eight as well. Read its original unit."),
    "depth_bytes": ("bpp","Units per pixel","This matches bytes per pixel. Check the requested unit."),
    "depth_total": ("bpp","From the image to one pixel","This matches the total pixel bits. Use the image width and height to find the pixel count."),
    "depth_size": ("bpp","File size and colour depth","This matches the total bytes of pixel data. Find the bits for one pixel."),
    "highest_code": ("levels","Include zero","This matches the highest unsigned code. Count all the possible quantisation levels."),
    "bits_for_levels": ("levels","Bits and levels","This matches the bits per sample. Count the codes those bits can represent."),
    "both_channels": ("channel","How many channels?","This combines left and right channels. Check which channel the question asks for."),
    "sample_scale": ("time","Milliseconds and seconds","After converting the sample rate, check that the duration uses the matching time unit."),
    "sample_smaller": ("time","Match the rate and time","Check both conversions between milliseconds and seconds. Converting only one changes the result."),
    "audio_bits": ("bytes","Total bits and bytes","This matches the total bits for the recording. Check the final unit."),
    "mono_only": ("stereo","Count the channels","This matches the data for 1 channel. Check how many channels the recording stores."),
    "rate_khz": ("khz","Units of sample rate","Check whether you treated the value in kHz as samples per second."),
    "no_depth": ("sample","Bits per sample","Multiply the total samples by the bits per sample before converting the bits to bytes."),
    "divide_twice": ("bytes","Count your conversions","Label each step. Once a quantity is in bytes, there is no need to divide by eight again."),
    "duration_khz": ("khz","Convert the rate","This treats the kHz value as Hz. Check the number of samples per second."),
    "duration_stereo": ("duration","Channels and duration","This matches a recording with 2 channels. Use the channel count in the question to find bytes per second."),
    "duration_bytes": ("duration","Match the units","Check whether the size is in bytes or bits. Use the same unit for the amount recorded each second."),
    "duration_bits": ("duration","Convert before dividing","Label the total size and rate to avoid converting between bits and bytes twice."),
    "run_count": ("runs","Runs and bytes","This matches the number of runs. What information must each run store?"),
    "raw_pixels": ("runs","Original and encoded length","This matches the original pixel count. Which consecutive pixels can you combine?"),
    "separate_pixels": ("runs","Find adjacent matches","This stores each pixel as a separate run. Combine consecutive pixels of the same colour."),
    "colours_only": ("runs","Colours and runs","When a colour occurs again, check for a different colour in between."),
    "run_remainder": ("limit","Is there a partial run?","Check whether pixels left after integer division still need storage."),
    "run_extra": ("limit","Check an exact fit","Group by the maximum run length. Check whether any pixels remain."),
    "run_pixel": ("limit","Pixels and runs","Group adjacent matching pixels into runs up to the stated maximum length."),
    "dict_omitted": ("dict","Include dictionary storage","This counts only the replacement codes in the compressed data. Add the dictionary entry."),
    "dict_no_code": ("dict","Check the dictionary entry","Check that the dictionary stores both the original word and its code."),
    "compressed_total": ("dict","Compressed size and saving","This matches the total compressed size. Check which quantity the question asks for."),
    "word_total": ("dict","Find the net saving","This matches the original size. Include the space used after compression."),
    "remaining_percent": ("saved","Remaining and saved percentages","This matches the percentage remaining. Check what “saved” means here."),
    "saved_bytes": ("saved","Bytes and percentages","This matches the bytes saved. Check the required unit."),
    "changed_base": ("saved","Check the denominator","Check whether you divided by the compressed size. Use the original size to calculate the percentage saved."),
}


def identify(item,raw):
    """Match only valid wrong answers and only one unique candidate rule.

    Reuse the exact checker for alternate keyboard forms, grouped numbers,
    hex prefixes and case-sensitive ASCII. Never guess from the nearest value.
    """
    if not item._mistakes:
        return None
    try:
        if daily_items.check(item,raw):
            return None
        matches={code for code,value in item._mistakes
                 if daily_items.check(replace(item,answer=value),raw)}
    except ValueError:
        return None
    if len(matches)==1:
        code=matches.pop()
        return code if code in _RULES else None
    return None


def public(code,brief=False):
    if code not in _RULES:
        return {}
    group,title,tip=_RULES[code]
    base=dict(code=code,title=title,tip=tip)
    question,a,b,key,why=_CHECKS[group]
    if brief:
        # The completed step may show a new variant. Review the method, never
        # describe an old wrong value as if it applied to the solved example.
        return dict(reminder=dict(code=code,title=title,why=why))
    return dict(guide=dict(base,prompt=question,options=[a,b],key=key,why=why))
