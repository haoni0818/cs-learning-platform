"""Topic-specific practice targets for published 9618 questions.

Curated from the local question papers and marking schemes, at subpart level.
A focus is a reading guide. It neither changes the total marks nor discloses
a marking point. Consumers must intersect the IDs with their published bank.
"""

import links_programming
import links_software
import links_systems

# One entry per (topic, question), in recommendation order. Different topics
# can point to different subparts of the same underlying question.
_TARGETS: dict[str, tuple[tuple[str, str], ...]] = {
    "数制与单位": (
        ("9618_w22_13_q9", "(a)(i)–(ii)、(b) · Convert unsigned binary and justify BCD"),
        ("9618_s22_11_q1", "(a)、(c)–(d) · Storage units, hex and unsigned addition"),
        ("9618_w23_12_q3", "(a)、(b)(ii)–(iii)、(c) · Storage prefixes, codes and BCD"),
        ("9618_s24_12_q7", "(a)–(c) · Compare sizes, subtract in binary and convert hex"),
        ("9618_s25_12_q2", "(a)、(c) · Convert fixed-width numbers and justify using BCD"),
        ("9618_s26_12_q5", "(a) · Complete a denary, binary, hex and BCD table"),
        ("9618_s24_13_q1", "(a)–(b) · Convert storage units and hexadecimal values"),
    ),
    "补码运算": (
        ("9618_w24_13_q8", "(b) · Convert eight-bit two’s complement to denary"),
        ("9618_s23_12_q4", "(b) · Encode a negative number in ones’ complement"),
        ("9618_s25_12_q2", "(b)(i)–(ii) · Decode two’s complement and find its range"),
        ("9618_w24_11_q1", "(b)(ii)、(c)–(d) · Signed decoding, subtraction and overflow"),
        ("9618_s26_13_q6", "(c)–(d) · Decode signed values and find each minimum"),
        ("9618_w25_11_q1", "(a)(iii) · Show a twelve-bit two’s complement conversion"),
        ("9618_s22_11_q1", "(b) · Write a negative in eight-bit two’s complement"),
    ),
    "字符编码": (
        ("9618_s21_12_q6", "(a)–(b)、(c)(i)–(ii) · Character sets, words and Unicode"),
        ("9618_s25_11_q3", "(b)(i)–(iii) · Compare sets and convert Unicode values"),
        ("9618_w25_13_q1", "(b)–(c) · ASCII filenames and character set differences"),
        ("9618_w24_13_q6", "(a) · Identify and describe a character set"),
    ),
    "图像表示": (
        ("9618_w23_13_q2", "(a)–(b) · Assess image quality and estimate bitmap size"),
        ("9618_w24_12_q7", "(a)(i)–(ii)、(b) · Bitmap quality and vector graphics terms"),
        ("9618_s26_12_q1", "(a)–(c)、(d)(i) · Resolution, headers and colour depth"),
        ("9618_s24_13_q2", "(a)、(c) · Estimate photo size and explain what affects it"),
        ("9618_s26_11_q5", "(a)–(c) · Compare bitmaps and vectors for a logo"),
        ("9618_s26_13_q3", "(b)(i)–(ii) · Bitmap coding and storage for multiple frames"),
    ),
    "声音采样": (
        ("9618_w22_13_q1", "(a)–(b) · Assess recording accuracy and calculate file size"),
        ("9618_s23_13_q3", "(c)(i)–(ii) · Explain how sampling affects sound accuracy"),
        ("9618_w23_13_q1", "(a)–(b) · Distinguish analogue data and sound sampling terms"),
        ("9618_w25_13_q1", "(a) · Relate recording settings to accuracy and size"),
        ("9618_w21_11_q7", "(a)(i)–(ii) · Relate sample rate to quality and file size"),
        ("9618_w22_11_q1", "(d)(i)–(ii) · Explain sample rate and sample resolution"),
    ),
    "数据压缩": (
        ("9618_w22_12_q8", "(c)(i)–(ii) · Use RLE and choose a text compression method"),
        ("9618_s24_13_q2", "(b)(i)–(ii) · Compare photo compression and describe RLE"),
        ("9618_s23_11_q1", "(c)(i)–(ii) · Explain compression benefits and limits of RLE"),
        ("9618_s22_12_q1", "(d) · Describe lossless compression for a row of pixels"),
        ("9618_w24_11_q4", "(b)(i)–(ii) · Compress attachments and preserve text exactly"),
        ("9618_s26_13_q3", "(c)(i) · Describe lossless methods for images and audio"),
        ("9618_w21_11_q7", "(b)(i)–(ii) · Explain lossless audio compression and its use"),
    ),
    "Linked list": (
        ("9618_s21_21_q6", "(a)–(b) · Describe a linked list and insert a node in order"),
        ("9618_s24_21_q3", "(a)–(b) · Design storage and initialise a linked list"),
        ("9618_w23_22_q3", "(a)–(b) · Store a list in arrays and complete insertion"),
        ("9618_w24_23_q3", "(a)(i)–(ii)、(b)–(c) · Trace pointers, setup and traversal"),
        ("9618_s26_23_q6", "(b)、(c)(i)–(ii)、(d) · Null pointers, deletion and insertion"),
        ("9618_w22_21_q4", "(a)(i)–(iii)、(b) · Trace edits and compare lists with arrays"),
    ),
    "Circular queue": (
        ("9618_s26_21_q7", "(b)(i)–(iii)、(c) · Set up and trace a circular queue"),
        ("9618_s23_22_q3", "(a)(i)–(ii) · Circular insertion and queue length"),
        ("9618_w23_23_q3", "(a)–(b) · Rebuild a queue and finish circular insertion"),
        ("9618_w21_21_q3", "(a)(i)–(iii)、(b)(i)–(ii)、(c) · Trace queue pointers"),
    ),
    "Stack": (
        ("9618_s22_21_q4", "(a)–(b) · Read a stack diagram and trace pushes and pops"),
        ("9618_w24_22_q3", "(a)(i)–(ii)、(b) · Initialise a stack and complete push"),
        ("9618_s23_23_q3", "(a)(i)–(ii) · Find the pop limit and trace stack changes"),
        ("9618_s26_22_q4", "(a) · Trace browser navigation with two stacks"),
        ("9618_w23_21_q3", "(a)–(b) · Store a stack in an array and design push"),
    ),
    "Stepwise refinement": (
        ("9618_w23_21_q2", "(a) · Refine an algorithm for summing a range of values"),
        ("9618_s24_23_q2", "(a) · Refine a file-to-array copy into five steps"),
        ("9618_s23_21_q3", "(b) · Refine an algorithm for spending rewards"),
        ("9618_w21_21_q2", "(a) · Refine an array sort in structured English"),
        ("9618_s25_22_q2", "(a) · Describe stepwise refinement in program design"),
    ),
    "Arrays": (
        ("9618_w22_21_q3", "Full question · Describe how to find the maximum in an array"),
        ("9618_w22_21_q5", "Full question · Process grouped data across two arrays"),
        ("9618_w21_22_q1", "(b) · Identify array dimensions, bounds and indices"),
        ("9618_s26_21_q9", "(a)–(b) · Declare a room array and find vacancies by floor"),
        ("9618_s21_21_q5", "Full question · Sort a two-dimensional table of marks"),
        ("9618_s23_21_q3", "(a)(ii) · Describe storage for multiple customer records"),
    ),
    "Files": (
        ("9618_s22_21_q5", "Full question · Find text records using fixed-width fields"),
        ("9618_s26_22_q3", "Full question · Find a word and report its line numbers"),
        ("9618_s26_23_q5", "(b) · Complete a text file search in pseudocode"),
        ("9618_w24_21_q3", "(a)–(c) · Complete and rewrite a line-by-line file reader"),
        ("9618_s23_23_q3", "(b)(i)–(ii) · Explain file storage and how to save a stack"),
    ),
    "Records": (
        ("9618_s24_23_q3", "(a)(i)–(ii) · Access record fields and mark unused elements"),
        ("9618_s24_22_q3", "(a)(i)–(ii)、(b) · Declare and justify an array of records"),
        ("9618_w22_22_q7", "(c)(i)–(iii) · Check record types and compare layouts"),
        ("9618_s26_21_q9", "(c)(i)–(ii) · Design room records and search an array"),
        ("9618_s23_21_q3", "(a)(i) · Choose and justify a structure for one customer"),
    ),
    "Constructs and loops": (
        ("9618_s24_22_q1", "(a) · Identify constructs and input/output in pseudocode"),
        ("9618_s22_22_q5", "(a)–(b) · Identify loop types and exits, then trace the code"),
        ("9618_w23_22_q2", "(a)–(b) · Draw a flowchart and justify the choice of loop"),
        ("9618_s24_23_q5", "(a)–(b) · Assess loop efficiency and repeated function calls"),
        ("9618_s22_22_q2", "Full question · Draw a flowchart with decisions and loops"),
    ),
    "Abstraction": (
        ("9618_s26_22_q2", "(a)–(b) · Explain abstraction and select data for tool hire"),
        ("9618_s23_23_q7", "(a)(i)–(ii) · Justify data choices for library notifications"),
    ),
    "Decomposition": (
        ("9618_w22_23_q2", "Full question · Define modules for a donation app"),
        ("9618_s22_21_q3", "(a) · Define modules and their roles for cinema bookings"),
        ("9618_s22_22_q3", "(b) · Explain the benefits of decomposing complex problems"),
        ("9618_w21_22_q1", "(a) · Describe decomposition in program design"),
        ("9618_s24_22_q7", "(a) · Decompose a fitness class waiting list into modules"),
    ),
    "Meaningful identifiers": (
        ("9618_w23_22_q1", "(a) · Choose variable names and types for order fields"),
        ("9618_s24_21_q1", "(c)(i)–(ii) · Assess variable names and explain naming risks"),
        ("9618_w22_23_q5", "(c) naming only · Justify meaningful identifiers"),
    ),
    "Algorithm definition": (),
}

CHAPTERS = {
    "数制与单位": 1, "补码运算": 1, "字符编码": 1, "图像表示": 1, "声音采样": 1, "数据压缩": 1,
    "Algorithm definition": 9, "Abstraction": 9, "Decomposition": 9, "Stepwise refinement": 9,
    "Meaningful identifiers": 9, "Constructs and loops": 9,
    "Arrays": 10, "Records": 10, "Files": 10, "Linked list": 10, "Stack": 10, "Circular queue": 10,
}

LINKS: dict[str, tuple[str, ...]] = {
    topic: tuple(qid for qid, _ in entries) for topic, entries in _TARGETS.items()
}
FOCUS: dict[tuple[str, str], str] = {
    (topic, qid): focus for topic, entries in _TARGETS.items() for qid, focus in entries
}

# Only the representative is recommended. Match previously seen siblings too,
# even when that sibling is not itself a target. For ungrouped questions use
# FAMILY.get(question_id, question_id). Shared terminology alone is insufficient.
_FAMILIES = (
    # Identical stems in different 2021 variants.
    ("9618_w21_11_q7", "9618_w21_13_q7"),
    ("9618_s21_21_q6", "9618_s21_23_q6"),
    ("9618_s21_21_q5", "9618_s21_23_q5"),
    ("9618_w21_21_q2", "9618_w21_23_q2"),
    ("9618_w21_21_q3", "9618_w21_23_q3"),
    # Same exercise with a changed context, operands or direction of transfer.
    ("9618_s26_22_q2", "9618_w22_21_q2"),  # hire-system abstraction
    ("9618_s23_23_q7", "9618_s24_21_q7"),  # notification data selection
    ("9618_s24_22_q7", "9618_s23_21_q7"),  # notification module decomposition
    ("9618_s24_23_q2", "9618_w25_23_q2"),  # refinement, text file and array
    ("9618_s22_21_q4", "9618_s25_23_q2"),  # stack memory diagram and operation trace
    ("9618_w23_22_q1", "9618_s25_21_q1", "9618_s21_21_q1", "9618_s21_23_q1"),  # identifier table
    ("9618_s24_22_q1", "9618_s22_23_q1", "9618_s21_22_q1"),  # classify constructs
)
FAMILY: dict[str, str] = {qid: group[0] for group in _FAMILIES for qid in group}


def _extend(module):
    if set(module.TARGETS)!=set(module.CHAPTERS) or LINKS.keys() & module.TARGETS.keys():
        raise ValueError("Ambiguous study topic")
    CHAPTERS.update(module.CHAPTERS)
    for topic,items in module.TARGETS.items():
        LINKS[topic]=tuple(q for q,_ in items)
        FOCUS.update({(topic,q):note for q,note in items})
    for group in module.FAMILIES:
        if FAMILY.keys() & set(group):
            raise ValueError("Overlapping study families")
        FAMILY.update(dict.fromkeys(group,group[0]))


for _module in (links_systems,links_software,links_programming):
    _extend(_module)

# Paper 3 topics carry no linked exam questions, so they only add chapter rows.
from cards_paper3 import CHAPTERS as _A2_TOPICS

for _chapter,_topics in _A2_TOPICS.items():
    for _topic in _topics:
        if _topic in CHAPTERS and CHAPTERS[_topic]!=_chapter:
            raise ValueError("Ambiguous Paper 3 topic")
        CHAPTERS[_topic]=_chapter
