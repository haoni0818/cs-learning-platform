"""Small checks after marked Cambridge 9618 questions. No exam marks are changed.

Only the approved school publication may use this index. Its caller verifies
the fingerprint and the complete score sheet before passing any missed parts.
Keep v1 keys, templates and seed convention stable for saved receipts.
"""
from dataclasses import dataclass
from hashlib import sha256
import json
from random import Random

import daily_items
import daily_quick
import exam_points
import learning_links
import network_items
import network_papers
import paper_drills
import paper_variants
import part_marks


# Explicit primary-chapter allowlist for reviewed drills. Some fields in the
# Chapter 1 drill library come from questions assigned to other chapters.
_DIRECT = (
    "s24_13_q1 w22_13_q9 w23_12_q3 s25_12_q2 s22_11_q1 s23_12_q4 s26_13_q6 "
    "w25_11_q1 s21_12_q6 w25_12_q7 s26_11_q1 s25_11_q3 w24_13_q6 w23_13_q2 "
    "s24_13_q2 s26_11_q5 s26_12_q4 s26_13_q3 s25_13_q1 w22_13_q1 s22_12_q1 "
    "s26_12_q1 w22_12_q8",
    "w21_11_q8 s23_12_q1 s21_11_q4 s23_13_q2 s24_11_q8 w21_12_q3 s22_12_q9 "
    "w22_12_q10 w22_13_q7 w25_13_q4 s24_13_q5 w22_11_q8 w23_12_q7 s22_13_q8 "
    "w25_12_q8 w25_11_q7",
)

# Additional checked links. Each key identifies one leaf, never an inferred
# descendant of a parent. Intersect with the current curated scopes below.
_INFO = {
    "s21_12_q6": {"(a)": "ascii", "(b)": "text", "(c)(i)": "tohex"},
    "s22_11_q1": {"(a)": "prefix", "(c)": "tohex", "(d)": "add"},
    "s23_11_q1": {"(c)(i)": "transfer", "(c)(ii)": "short-runs"},
    "s23_13_q3": {"(c)(i)": "digitise", "(c)(ii)": "precision"},
    "s24_12_q7": {"(a)": "prefix", "(b)": "subtract", "(c)": "readhex"},
    "s24_13_q1": {"(b)": "tohex"},
    "s24_13_q2": {"(b)(i)": "lossy", "(b)(ii)": "encode", "(c)": "reduce"},
    "s25_11_q3": {"(b)(i)": "unicode", "(b)(iii)": "readhex"},
    "s25_12_q2": {"(b)(i)": "signed", "(b)(ii)": "range", "(c)": "bcd"},
    "s26_11_q5": {"(a)": "pixels", "(c)": "resize"},
    "s26_12_q1": {"(a)": "pixel", "(b)": "resolution", "(c)": "header", "(d)(i)": "depth"},
    "s26_12_q5": {"(a)": "binary"},
    "s26_13_q3": {"(b)(i)": "pixels", "(b)(ii)": "frames", "(c)(i)": "encode"},
    "s26_13_q6": {"(d)": "range"},
    "w21_11_q7": {"(a)(i)": "rate", "(a)(ii)": "audio-size", "(b)(i)": "transfer", "(b)(ii)": "lossless"},
    "w22_11_q1": {"(d)(i)": "frequency", "(d)(ii)": "precision"},
    "w22_12_q8": {"(c)(ii)": "exact"},
    "w22_13_q1": {"(a)": "rate"},
    "w22_13_q9": {"(a)(ii)": "unsigned", "(b)": "bcd"},
    "w23_12_q3": {"(a)": "prefix", "(b)(iii)": "unsigned", "(c)": "bcd"},
    "w23_13_q1": {"(a)": "analogue", "(b)": "frequency"},
    "w23_13_q2": {"(a)": "detail"},
    "w24_11_q1": {"(b)(ii)": "signed", "(c)": "subtract", "(d)": "overflow-cause"},
    "w24_12_q7": {"(a)(i)": "colour-bits", "(a)(ii)": "detail", "(b)": "object"},
    "w24_13_q6": {"(a)": "ascii"},
    "w24_13_q8": {"(b)": "signed"},
    "w25_13_q1": {"(a)": "rate", "(b)": "text", "(c)": "unicode"},
}
_COMMS = {
    "s21_11_q4": {"(b)": "peers"},
    "s22_12_q9": {"(b)": "copper"},
    "s22_13_q8": {"(a)": "cloud", "(c)": "scaling"},
    "s23_12_q1": {"(b)": "lan", "(d)": "ethernet", "(e)": "thick"},
    "s23_13_q2": {"(b)(i)": "mesh", "(b)(ii)": "routes", "(d)": "wifi"},
    "s24_11_q8": {"(b)(i)": "public", "(b)(ii)": "ipv6"},
    "s24_13_q5": {"(a)(i)": "private", "(a)(ii)": "control", "(c)(ii)": "collisions"},
    "s25_12_q6": {"(a)": "wan", "(b)": "mobile", "(d)": "star", "(e)": "switch"},
    "s26_11_q7": {"(b)(i)": "bus", "(b)(ii)": "busybus"},
    "w21_11_q8": {"(b)": "connectors", "(c)": "wnic"},
    "w22_12_q10": {"(b)(ii)": "router"},
    "w22_13_q7": {"(c)(i)": "subnets", "(c)(ii)": "mask"},
    "w23_11_q2": {"(a)": "router", "(b)": "bridge"},
    "w23_12_q7": {"(a)": "ipv6", "(b)(iii)": "subnets", "(c)": "recovery"},
    "w23_13_q3": {"(a)(i)": "shared", "(a)(ii)": "outage"},
    "w24_13_q9": {"(a)": "wan", "(b)": "link", "(d)(i)": "public", "(d)(ii)": "subnets"},
    "w25_11_q7": {"(a)": "static", "(b)": "ipv4"},
    "w25_12_q5": {"(b)": "star", "(c)": "switch"},
    "w25_12_q8": {"(a)(ii)": "outage"},
    "w25_13_q4": {"(b)": "contention"},
}

# Daily builder, variant and display name. Selecting the variant directly
# prevents a random draw from silently changing the assessed skill.
_QUICK = {
    "prefix": (1, 0, "Storage prefixes"), "binary": (1, 1, "Unsigned binary"),
    "signed": (2, 2, "Reading two's complement"),
    "depth": (4, 0, "Colour depth"),
}

# network_items unit, skill, variant. Two scenarios within a skill can
# exercise different concepts, e.g. an access point vs a network adapter.
_NETWORK = {
    "lan": (1, 0, 0), "wan": (1, 0, 1),
    "peers": (2, 1, 1), "thick": (2, 2, 1),
    "bus": (3, 0, 0),
    "switch": (4, 0, 0), "bridge": (4, 0, 1),
    "router": (4, 2, 1), "copper": (5, 0, 0), "wifi": (5, 1, 0),
    "contention": (5, 1, 1),
    "recovery": (6, 2, 0),
    "ipv4": (7, 0, 0), "ipv6": (7, 0, 1), "static": (7, 1, 1), "mask": (7, 2, 0),
    "private": (8, 0, 0), "scaling": (8, 1, 0), "outage": (8, 2, 0),
}

# The general practice library covers neighbouring skills too. Limit each
# transfer question to the scenarios that address the marked part.
_NETWORK_SLOTS = {
    "net1-4-w22_12_q10-b-i": (3,),
    "net1-5-w25_13_q4-a": (0, 1),
    "net1-8-w25_12_q8-a-i": (1, 3),
}

# Short original checks for linked concepts that have no matching daily
# variant. The first option is the key before shuffling.
_CONCEPTS = {
    "connectors": ("Connecting computers", "Six wired PCs have network cards. Which device can connect all six directly on one LAN?",
                   "An eight-port Ethernet switch", "A single-port modem", "A wireless card in one PC",
                   "Count the Ethernet ports available for the computers.",
                   "A switch connects several computers over separate cables. A network card connects one computer to the network."),
    "wnic": ("Wireless network cards", "A laptop receives a Wi-Fi frame. What does its wireless network card do?",
             "Recover bits from the radio signal", "Choose a route between networks", "Assign IP addresses to other devices",
             "Trace the signal from the antenna into the laptop.",
             "The card receives radio waves and recovers the digital data. It checks the destination address to decide whether to accept the frame."),
    "text": ("ASCII character order", "ASCII assigns 65 to A and 66 to B. Which sequence stores the text BAA?",
             "66 65 65", "65 65 66", "66 65 66",
             "Read from left to right. A repeated letter keeps its code.",
             "B gives 66, followed by 65 for each copy of A. The sequence is 66 65 65."),
    "pixels": ("Bitmap colour codes", "A bitmap stores red as 01 and blue as 10. Which bits store red, blue, blue from left to right?",
               "01 10 10", "10 10 01", "01 01 10",
               "Read in the stated direction. Use one colour code per pixel.",
               "Red contributes 01. Each blue pixel contributes 10, giving 01 10 10 in order."),
    "colour-bits": ("Colour depth", "A bitmap has a colour depth of 8 bits. What does the 8 measure?",
                    "Bits used for one pixel's colour", "Pixels in each row", "Different colours used in the image",
                    "Distinguish the length of a code from the number of possible codes.",
                    "Each pixel uses an 8-bit colour code, allowing up to 256 different codes."),
    "reduce": ("Reducing bitmap size", "A designer must keep the pixel dimensions fixed. Which change reduces the raw size of a tightly packed bitmap?",
               "Use fewer bits per pixel", "Reorder the rows of pixels", "Use fewer colours at the same bit depth",
               "The pixel count is fixed. What determines the space reserved for each pixel?",
               "Raw size in bits is pixel count × bit depth. Using fewer colours at the same bit depth keeps the same space per pixel."),
    "frames": ("Bitmap frames", "An animation has three uncompressed frames. Each has 4 × 2 pixels at 2 bytes per pixel. How many bytes hold all the pixels?",
               "48", "16", "24", "Find the bytes in one frame first, then include every frame.",
               "Each frame uses 4 × 2 × 2 = 16 bytes. Three frames use 3 × 16 = 48 bytes."),
    "digitise": ("Recording sound", "A recorder samples 1 channel of sound at regular intervals. What does it store for uncompressed audio?",
                 "Amplitude codes in time order", "Amplitude codes sorted by size", "Only the largest amplitude each second",
                 "Consider how the player will reconstruct the changes over time.",
                 "Each reading becomes a binary code for the measured amplitude. Keeping the codes in time order preserves the sequence of changes."),
    "frequency": ("Sampling rate", "A recorder samples 1 channel at 8000 Hz. What does 8000 count?",
                  "Samples taken each second", "Bits used for each sample", "Possible amplitude levels",
                  "Which quantity does a time interval help you measure?",
                  "Sampling rate counts readings per second. Sampling resolution gives the bits per reading and determines the number of levels."),
    "precision": ("Sampling resolution", "A recorder samples 1 channel at a fixed rate. Why can 16 bits per sample represent amplitude more accurately than 8 bits?",
                  "There are more amplitude levels", "The gaps between readings get shorter", "The recorder adds a second audio channel",
                  "Separate the timing of a reading from the precision of its stored value.",
                  "More bits give more levels over the same amplitude range. This reduces the maximum rounding error. The timing stays the same."),
    "audio-size": ("Sampling rate and file size", "A recording has 1 channel. The sampling rate doubles, with duration and bits per sample fixed. Why does the raw data size increase?",
                   "It stores twice as many samples", "Each sample needs twice as many bits", "It stores twice as many channels",
                   "Compare how many values are stored in the same second.",
                   "Twice the rate gives twice the sample count for the same duration. Each sample takes the same space, so the raw data size doubles."),
    "transfer": ("Compression benefits", "A compressed copy of a file is smaller. On a connection with the same transfer rate, what changes for the recipient?",
                 "The download takes less time", "The connection transfers more bits per second", "The download takes longer because of compression",
                 "Consider how much data must cross the connection before the file can be opened.",
                 "Fewer bits cross the connection at the same rate, so the transfer finishes sooner. The compressed copy also takes less storage space."),
    "short-runs": ("Limits of run-length encoding", "A pixel takes one byte. Run-length encoding stores a one-byte count and a one-byte colour per run. Which row becomes larger?",
                   "RBRBRB", "RRRBBB", "BBBBBB",
                   "Start a new run at each colour change. Compare the encoded length with six bytes.",
                   "RBRBRB has six runs of length one. Counts and colours take 12 bytes. RRRBBB needs four bytes and BBBBBB needs two."),
    "encode": ("Run-length encoding", "Which count–colour pairs encode the row GGGBG from left to right?",
               "3G 1B 1G", "4G 1B", "1G 1B 3G",
               "Only adjacent pixels of the same colour belong to one run.",
               "Three green pixels come first, then one blue and a separate green. Combining all four greens would lose their positions."),
    "overflow-cause": ("Signed overflow", "Why does adding 120 and 10 overflow an 8-bit two's complement register?",
                       "The sum exceeds the largest positive value", "The carry out of the eighth bit is 1", "The inputs have opposite signs",
                       "Compare the sum with the range of signed values the register can represent.",
                       "The signed range is −128 to 127. The sum is 130, which fits an unsigned byte but exceeds the signed maximum."),
    "ascii": ("ASCII character set", "A terminal uses standard 7-bit ASCII. How many distinct codes fit?",
              "128", "127", "256", "Count every possible pattern, including all zeros.",
              "Seven bits give 2⁷ = 128 codes. The last code is 127 because numbering starts at zero."),
    "add": ("Binary addition", "An unsigned counter holds 00001111. What will it hold after adding one?",
            "00010000", "00001110", "00011111", "Follow the carry through each trailing one.",
            "The four low bits become zeros. The carry sets the next bit, giving 00010000."),
    "subtract": ("Binary subtraction", "An 8-bit counter starts at 00100000. Subtract 00000011. What remains?",
                 "00011101", "00011111", "00100011", "Borrow across the zeros or check by adding the amount back.",
                 "32 − 3 = 29. In eight bits, 16 + 8 + 4 + 1 gives 00011101."),
    "readhex": ("Hexadecimal place values", "A device reports code 2B in hexadecimal. What is its denary value?",
                "43", "31", "42", "Use base 16 for the left digit and count A as ten.",
                "The left digit gives 2 × 16 = 32 and B adds 11, giving 43."),
    "tohex": ("Denary to hexadecimal", "A character has the denary code 75. How is its code written in hexadecimal?",
              "4B", "4A", "B4", "Divide by 16. The remainder gives the right-hand digit.",
              "75 = 4 × 16 + 11. The hexadecimal digit for 11 is B, so the code is 4B."),
    "unicode": ("Character sets", "A caption uses both English and Greek letters. Why choose Unicode over standard ASCII?",
                "It includes both alphabets", "It gives every letter a 7-bit code", "It stores every character in one byte",
                "Consider which symbols each character set contains.",
                "Unicode assigns code points to both alphabets. Standard ASCII has no Greek letters."),
    "unsigned": ("Unsigned place values", "An unsigned byte is 10010010. What is its denary value?",
                 "146", "18", "−110", "For unsigned values, every set bit contributes a positive amount.",
                 "The set bits have weights 128, 16 and 2. Their sum is 146."),
    "range": ("Signed range", "Which 8-bit two's complement pattern represents the lowest possible integer?",
              "10000000", "11111111", "01111111", "Which bit has a negative weight?",
              "Only the leading bit has a negative weight, −128. Every other set bit would increase the value."),
    "bcd": ("BCD on displays", "Why might a decimal clock use BCD for its display?",
            "Each digit has its own four bits", "It always needs fewer bits than binary", "It gives each digit a single bit",
            "Consider how to update just one decimal digit.",
            "BCD encodes each decimal digit separately, so each display position can be driven from its own group."),
    "resize": ("Vector graphics", "A badge must stay sharp on both a ticket and a large banner. Why store its shapes as vectors?",
               "The outlines can be redrawn at each size", "Each pixel can hold more colours", "The header contains every possible size",
               "Consider what the file stores before it is displayed.",
               "Vector shapes store geometry. A renderer uses it to draw a fresh outline at the required size."),
    "pixel": ("Bitmap pixels", "What is one pixel in a stored bitmap?",
              "One picture element on the grid", "A whole row of colour codes", "The number of bits used for a colour",
              "Distinguish a location in the image from a measurement.",
              "Each grid location is a pixel. Its stored value represents the colour at that location."),
    "resolution": ("Image and screen resolution", "A 400 × 300 bitmap is shown on a 1920 × 1080 display. Which describes the stored image?",
                   "400 × 300 pixels", "1920 × 1080 pixels", "1920 × 300 pixels",
                   "Which dimensions travel with the file if it moves to another display?",
                   "The file holds 400 × 300 pixels. The display dimensions describe the screen."),
    "header": ("Bitmap headers", "Which bitmap header field tells the viewer how to unpack the stored pixel data?",
               "Compression method", "Image width", "Colour depth", "Consider what the decoder must undo to recover the pixels.",
               "A compression field identifies the decoding method. Width and colour depth describe the image layout."),
    "detail": ("Bitmap resolution", "Why can a new scan at higher resolution show finer detail in the same photo?",
               "More pixels cover the same area", "Every pixel must store more colours", "The file needs fewer pixels per row",
               "Consider how many positions are recorded across a small feature.",
               "A finer grid records more positions across each edge. Colour depth can remain unchanged."),
    "object": ("Vector properties", "A vector drawing list includes a circle. Which value is a property of that object?",
               "Its radius", "The monitor resolution", "The file size", "Which value would change the shape when redrawn?",
               "The radius determines the circle's size and belongs to its drawing instructions."),
    "rate": ("Sampling rate", "Why can recording more samples per second capture a rapid change in sound more accurately?",
             "There is less time between readings", "Each reading gets more amplitude levels", "The clip plays for longer",
             "Imagine the positions of the readings on a time axis.",
             "More readings in the same second reduce the gaps. The number of amplitude levels depends on bits per sample."),
    "analogue": ("Analogue signals", "What makes the voltage from an analogue microphone an analogue signal?",
                 "It can vary continuously", "It has only two possible levels", "It is stored as fixed-width codes",
                 "Think about the signal before a converter samples it.",
                 "An analogue voltage can take intermediate values. Digitisation assigns readings to discrete levels."),
    "lossy": ("Lossy compression", "A photo preview must download quickly. What trade-off can lossy compression offer?",
              "A smaller file by dropping some detail", "A smaller file with guaranteed exact recovery", "More detail than the original",
              "Consider what information must survive decompression.",
              "Discarding less noticeable detail can save space and download time, but exact recovery is no longer guaranteed."),
    "lossless": ("Lossless audio", "Which change to a sequence of sound samples is reversible?",
                 "Replace repeated identical values with a count and the value", "Drop alternate samples", "Round each sample to fewer bits",
                 "Could a decoder reconstruct every original reading?",
                 "The count tells the decoder how many times to repeat the exact sample. Rounding or dropping samples can lose information."),
    "exact": ("Lossless compression", "A compressed program must run exactly as before. Why use a lossless method?",
              "It restores every original byte", "It removes rarely used instructions", "It always halves the file size",
              "Consider what a single changed instruction could do.",
              "Lossless decompression restores every byte. Even a small change to the program could alter its behaviour."),
    "routes": ("Mesh resilience", "In a full mesh of four routers, one direct link fails. Why can the two endpoints still communicate?",
               "A path through another router remains", "A terminator rebuilds the link", "Each router now shares a single backbone",
               "Sketch the links that remain between the four routers.",
               "Each endpoint still has direct links to the other routers, so packets can use an alternative path."),
    "mobile": ("Cellular transmission", "A phone sends data over a mobile network. Which link carries its data out of the phone?",
               "A radio link to a base station", "A fibre link to the server", "A copper cable to a nearby switch",
               "Consider just the first hop from a moving phone.",
               "The handset uses radio to communicate with a base station. The provider forwards the data through its network."),
    "ethernet": ("Ethernet", "A lab replaces Wi-Fi with wired Ethernet. What does Ethernet specify?",
                 "How frames travel over a local link", "How domain names are resolved", "How browsers request web pages",
                 "Think about the link between a computer and a switch.",
                 "Ethernet standards define frame formats and transmission over local links. DNS and HTTP provide other services."),
    "control": ("Private cloud control", "Why might a company choose a private cloud for specialised equipment?",
                "It can dedicate resources to its own workloads", "It eliminates all maintenance", "It guarantees unlimited storage",
                "Consider who has use of the underlying resources.",
                "A private cloud serves one organisation, allowing dedicated resources and tailored configurations."),
    "public": ("Public and private IPs", "Why does a home gateway use a public IPv4 address on its Internet side?",
               "Replies can be routed to it across the Internet", "It must stay unchanged forever", "It identifies a single LAN switch port",
               "Think about the return journey from a remote website.",
               "Internet routers can forward replies to a public address. Private home addresses can be reused in many networks."),
    "cloud": ("Cloud computing", "A tablet runs a simulation in the cloud. Where is the main calculation done?",
              "On remote servers accessed over a network", "On the tablet processor alone", "Inside the local wireless access point",
              "The tablet sends the inputs and receives the results.",
              "Cloud computing supplies resources such as processing and storage over a network. The tablet can display the result of work done remotely."),
    "collisions": ("CSMA/CD delays", "Many stations on shared Ethernet keep colliding. Why can CSMA/CD become slow?",
                   "Stations wait before retrying frames", "Frames grow longer with each retry", "Only one station is allowed to listen",
                   "What happens immediately after a collision is detected?",
                   "Stations stop, wait a random time and try again. Repeated collisions and waits reduce useful throughput on a busy shared medium."),
    "link": ("Transmission media", "A building uses fibre-optic cable. How does a signal travel along it?",
             "As light pulses through a core", "As changes in voltage along copper", "As radio waves between antennas",
             "What does an optical receiver detect?",
             "The transmitter encodes data in light pulses. The fibre guides the light to the receiver, where it is converted to an electrical signal."),
    "star": ("Drawing a star", "A diagram shows four PCs and one switch. Which wiring gives a star topology?",
             "Run a separate cable from each PC to the switch", "Join all PCs in a ring and attach the switch to one PC",
             "Connect all the PCs to a single shared backbone", "Find the point where all the spokes meet.",
             "Each PC needs its own link to the central switch. Four PCs require four spokes."),
    "mesh": ("Mesh networks", "A sensor can reach a gateway through either of two nearby sensors. What makes this a mesh?",
             "Nodes can relay data along different paths", "Every device shares one backbone cable", "Only a central switch can forward data",
             "Trace both paths from the sensor to the gateway.",
             "Nodes can pass data on for others. The two routes let the sensor use a different relay if one is unreachable."),
    "shared": ("Public cloud costs", "How can a public cloud reduce a new club’s initial costs?",
               "The provider shares hardware across customers", "The club must buy a dedicated data centre",
               "All data transfers are guaranteed to be free", "Who pays for the physical servers up front?",
               "The provider operates the hardware and can spread costs across customers. The club can rent the resources it needs."),
    "busybus": ("A shared bus", "More computers join a busy bus network. Why might a PC wait longer to send?",
                "All computers share one transmission medium", "Every PC has a dedicated path to the server",
                "Each PC must wait for a central switch to start", "Count the cables available for simultaneous transmissions.",
                "Only one station can transmit successfully at a time on a shared bus. More stations mean more contention and potentially longer waits."),
    "subnets": ("Subnetting", "An office separates two busy groups into different IP subnets on separate VLANs. What can this reduce?",
                "Broadcast traffic reaching the other group", "The length of each IP address", "The size of every file sent",
                "Think about the boundary a local broadcast reaches.",
                "Each VLAN forms a separate broadcast domain. Ordinary local broadcasts stay within that domain."),
}


@dataclass(frozen=True)
class _Check:
    chapter: int
    part: str | None
    label: str
    drill: paper_drills.Drill | network_papers.Drill | None = None
    skill: str = ""
    point_id: int | None = None
    cap: int | None = None
    variants: tuple[tuple[str, ...], ...] = ()


def _label(skill):
    if skill in _QUICK:
        return _QUICK[skill][2]
    if skill in _NETWORK:
        unit, index, _ = _NETWORK[skill]
        return network_items.SKILLS[unit - 1][index]
    return _CONCEPTS[skill][0]


_INDEX = None


def _index():
    global _INDEX
    if _INDEX is None:
        built, complete = _build_index()
        if complete:
            _INDEX = built
        return built
    return _INDEX


def _build_index():
    checks, by_question = {}, {}

    def add(qid, suffix, entry):
        # Separate keys keep the actual scope of the feedback on replay.
        for mode in (("part", "related") if entry.part else ("related",)):
            key = f"f1-{mode}-{suffix}"
            checks[key] = entry
            by_question.setdefault(qid, []).append(key)

    for chapter, drills in enumerate((paper_drills.DRILLS, network_papers.catalog()), 1):
        approved = _DIRECT[chapter - 1].split()
        for d in drills:
            if d.question_id[5:] in approved:
                label = paper_variants.label(d.key) if chapter == 1 else network_papers.label(d)
                part = part_marks.normalize(d.part, d.question_id)
                add(d.question_id, d.key, _Check(chapter, part, label, drill=d))

    for chapter, mapping in enumerate((_INFO, _COMMS), 1):
        for q, skills in mapping.items():
            qid = "9618_" + q
            linked = {p for topic, questions in learning_links.LINKS.items()
                      if learning_links.CHAPTERS[topic] == chapter and qid in questions
                      for p in part_marks.labels(topic, qid)}
            for part, skill in skills.items():
                if part in linked:
                    suffix = q + part.replace("(", "-").replace(")", "") + "-" + skill
                    add(qid, suffix, _Check(chapter, part, _label(skill), skill=skill))

    # A new link has one scope only. A mark on the whole question must
    # never silently turn into a claim about one of its children. A corrupt
    # exam-points file degrades to no f2 checks instead of 500ing every
    # feedback check, and the degraded index is not cached.
    try:
        links = exam_points.links()
    except (OSError, ValueError, TypeError, KeyError, RecursionError, AttributeError):
        return (checks, by_question), False
    for qid, part, point_id, cap in links:
        point = exam_points.get(point_id)
        variants = exam_points.variants(qid, part)
        if not variants:
            continue
        # A receipt for a retired version must not replay a different check.
        version = sha256(json.dumps(variants, separators=(",", ":")).encode()).hexdigest()[:16]
        suffix = part.replace("(", "-").replace(")", "") if part else "-whole"
        key = f"f2-{qid}{suffix}-{point_id}-{cap}-{version}"
        checks[key] = _Check(point.chapter, part, point.label, point_id=point_id, cap=cap, variants=variants)
        by_question.setdefault(qid, []).append(key)
    return (checks, by_question), True


def available(question_id: str) -> bool:
    """Cheap ID filter. The caller still verifies the school publication."""
    return type(question_id) is str and question_id in _index()[1]


def choose(question_id, part_scores, seed) -> str | None:
    """None marks a verified unsplit question. {} is a total with unknown losses."""
    if not available(question_id) or not isinstance(part_scores, dict) or type(seed) is not str:
        return None
    if None in part_scores and len(part_scores) != 1:
        return None
    lost = {}
    for part, pair in part_scores.items():
        if (not isinstance(pair, (list, tuple)) or len(pair) != 2
                or any(type(n) is not int for n in pair) or not 0 <= pair[0] <= pair[1] or pair[1] <= 0):
            return None
        if pair[0] < pair[1]:
            lost[part] = pair[1] - pair[0]
    if part_scores and not lost:
        return None
    checks, by_question = _index()
    candidates = {}
    for key in by_question[question_id]:
        entry = checks[key]
        if entry.point_id is not None:
            if entry.part not in lost or entry.cap != part_scores[entry.part][1]:
                continue
        elif part_scores and None not in part_scores:
            if not key.startswith("f1-part-") or entry.part not in lost:
                continue
        elif not key.startswith("f1-related-"):
            continue
        # A larger verified loss takes priority. Prefer an exact paper
        # variant for ties and where only a total mark was published.
        candidates[key] = (lost.get(entry.part, 0), entry.drill is not None, entry.point_id is None)
    if not candidates:
        return None
    best = max(candidates.values())
    return Random("feedback-select-v1:" + seed).choice(sorted(k for k, v in candidates.items() if v == best))


def _get(key):
    if type(key) is not str or key not in _index()[0]:
        raise ValueError("This practice check is unavailable.")
    return _index()[0][key]


def describe(check_key):
    entry = _get(check_key)
    related = entry.part is None or check_key.startswith("f1-related-")
    return dict(chapter=entry.chapter, label=entry.label, part=None if related else entry.part, related=related)


def _choice(stem, correct, others, hint, why, rng):
    wrong = list(dict.fromkeys(s for s in others if s != correct))
    options = [correct, *wrong[:2]]
    if len(options) != 3:
        raise ValueError("This practice check is unavailable.")
    rng.shuffle(options)
    prompt = stem + "\n" + "\n".join(f"{n}. {s}" for n, s in enumerate(options, 1))
    return daily_items.Item(prompt, "", hint, why, str(options.index(correct) + 1), "choice", stem, tuple(options))


def _adapt(item, rng):
    """Keep the worked solution but replace typing with three distinct choices."""
    stem, answer, why = item.prompt, item.answer, item.explanation
    wrong = [value for _, value in item._mistakes]
    if item.options:
        stem = item.stem
        answer = item.options[int(answer) - 1]
        wrong = [s for s in item.options if s != answer]
        rng.shuffle(wrong)
        # The source's four-option numbering is no longer applicable.
        why = why.partition(" Choose option ")[0]
    elif item.unit == "hex pixels":
        pixels = [answer[i:i+2] for i in range(0, len(answer), 2)]
        answer = " ".join(pixels)
        wrong = [" ".join(pixels[::-1]), " ".join(pixels[1:] + pixels[:1])]
    elif item._notation == "rle":
        first, *rest = answer.split()
        n = int(first[:-1])
        wrong = [" ".join([str(count) + first[-1], *rest]) for count in (n + 1, n - 1 if n > 1 else 3)]
    elif item._notation in ("binary", "hex"):
        base, fmt = (2, "b") if item._notation == "binary" else (16, "X")
        wrong.extend(format(int(answer, base) ^ mask, f"0{len(answer)}{fmt}") for mask in (1, 16))
    else:
        n = int(answer)
        if item.unit == "bytes" and n >= 1024 and n % 1024 == 0:
            wrong.extend((str(n // 1024 * 1000), str(n * 8)))
        elif item.unit in ("MB", "KiB", "bytes"):
            wrong.extend((str(n * 8), str(n // 2 if n % 2 == 0 else n * 2)))
        elif item.unit == "samples/s":
            wrong.extend((str(n // 10), str(n * 10)))
        elif item.unit == "colours":
            wrong.extend((str(n - 1), str(n // 2)))
        elif item.unit == "bits per sample":
            wrong.extend((str(n * 2), str(n // 2)))
        elif item.unit == "denary" and n > 0:
            wrong.extend((str(n ^ 1), str(n ^ 16)))
        wrong.extend((str(n - 1), str(n + 1)))
    return _choice(stem, answer, wrong, item.hint, why, rng)


def make(check_key: str, seed: str, try_no: int) -> daily_items.Item:
    entry = _get(check_key)
    if type(seed) is not str or type(try_no) is not int or try_no < 1:
        raise ValueError("Invalid practice seed or number.")
    if entry.point_id is not None:
        # The seed includes attempt and teacher revision. Keep both prompt
        # and option order fixed across retries on this publication.
        rng = Random(f"feedback-v2:{check_key}:{seed}")
        stem, correct, b, c, hint, why = rng.choice(entry.variants)
        return _choice(stem, correct, (b, c), hint, why, rng)
    salt = f"feedback-v1:{check_key}:{try_no}:{seed}"
    rng = Random(salt)
    if entry.drill:
        if entry.chapter == 2:
            slots = _NETWORK_SLOTS.get(entry.drill.key)
            return network_papers.make(entry.drill, salt, slot=rng.choice(slots) if slots else None)
        return _adapt(paper_variants.make(entry.drill.key, salt), rng)
    skill = entry.skill
    if skill in _NETWORK:
        item = network_items.item_for(*_NETWORK[skill], salt)
        return _choice(item.prompt, item.options[item.key], item.options, item.hint, item.worked, rng)
    if skill in _QUICK:
        unit, variant, _ = _QUICK[skill]
        topic = daily_items.TOPICS[unit - 1]
        return _adapt(daily_quick.BUILDERS[topic](rng, variant), rng)
    _, stem, correct, b, c, hint, why = _CONCEPTS[skill]
    return _choice(stem, correct, (b, c), hint, why, rng)
