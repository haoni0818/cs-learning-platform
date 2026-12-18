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
          "只填第二个空，写出换算后的字节数。",
          "注意前缀是 kibi。先确定一个 KiB 含多少字节，再乘数量。",
          "kibi 表示 2¹⁰。3 KiB 对应 3 × 1024 = 3072 字节。",
          "30a46235cd4e9fd9388a23cdbe5bc7fff28759c3a02caa7fa622aef3f0b9f2e6"),
    _item("数制与单位", "w22_13_q9", "(a)(i)", 0, .329, "hex", "93",
          "只做 (i)，填两位十六进制数。",
          "从右往左每四个二进制位分一组，每组分别换算。",
          "左边 1001 是 8 + 1，右边 0011 是 2 + 1。两组依次写成 93。",
          "d76008a6419faa6fc5f61d9fb0840f244c128bcbb61a96f833af5137ceacf84a"),
    _item("数制与单位", "w23_12_q3", "(b)(ii)", .315, .513, "integer", "865",
          "把图中的 BCD 编码还原为十进制整数。",
          "BCD 中，每四位表示一个十进制数字。先分组，再把各组的结果依次写出。",
          "1000、0110、0101 分别表示 8、6、5，依次组成 865。",
          "bf7fb6379640dc70889e77981398f2694441f6cf7f0f64f16cf5b623d6d90ea3"),
    _item("数制与单位", "s25_12_q2", "(a)", 0, .177, "binary", "001000101110",
          "只填 Binary 一栏，必须写满 12 位。",
          "找出能相加得到目标数的二的幂，把对应位设为 1，左边补足位数。",
          "558 = 512 + 32 + 8 + 4 + 2。对应的 12 位是 0010 0010 1110。",
          "53ef5dc60eb6601a978352cf1d85ee23ffc472a352450f1d800145b67ee3959c"),

    _item("补码运算", "s22_11_q1", "(b)", .189, .384, "binary", "10011100",
          "写出负数的 8 位补码。",
          "先把绝对值写满八位。逐位取反后，想想求补码还要做什么。",
          "正数表示为 0110 0100，取反得 1001 1011，加 1 后为 1001 1100。",
          "398fe6276934835306c1bfadc7983af2edaf60e27b50848084fc4961d148a3f8"),
    _item("补码运算", "s23_12_q4", "(b)", .140, .496, "binary", "10000111",
          "只核对 8 位反码结果。原卷还要求写出过程。",
          "留意 one’s complement 的要求。先写出绝对值的八位表示，再逐位取反。",
          "120 写成 0111 1000，逐位取反得 1000 0111。反码在这一步就完成了。",
          "2831919ba2429c2beea9043ff8f5d685e303673edf5692709e2c79a64cfc2024"),
    _item("补码运算", "s26_13_q6", "(c)", .551, .626, "integer", "1713",
          "将图中 12 位补码还原为有符号十进制整数。",
          "先看最高位是否为 1，再判断是否需要使用负位权。",
          "最高位为 0，其余各位按正位权相加。1024 + 512 + 128 + 32 + 16 + 1 = 1713。",
          "a3e3a2c3891b77fc24edaecbbb7fca691567365f0572ea5b13db4d26c5d8a20f"),
    _item("补码运算", "w25_11_q1", "(a)(iii)", .159, .320, "integer", "-68",
          "只核对十进制结果，须保留符号。原卷另写计算过程。",
          "最高位为 1。试着在全部 12 位上取反再加 1，求出绝对值。",
          "逐位取反得到 0000 0100 0011，再加 1 得 0000 0100 0100。绝对值为 64 + 4，原数为 −68。",
          "5621204645063dc48c1ba52078f54963070955c831709a926db06e0043e8e430"),

    _item("字符编码", "s21_12_q6", "(c)(ii)", .624, 1, "integer", "53",
          "只做 (ii)，填写所求字符的十进制码值。",
          "数字字符的 Unicode 码值是连续的。先数出目标字符相对已知字符向后几位。",
          "从字符 1 到字符 5 相差 4 个位置，所以码值为 49 + 4 = 53。",
          "ad4061bcc44c0c49725fb41082c7aad0d4ef5bbacb406c356f71ab3b07a997ef"),
    _item("字符编码", "w25_12_q7", "(c)(ii)", .409, .590, "hex", "68",
          "只做 (ii)，把字符 h 的 ASCII 码值写成两位十六进制数。",
          "将给出的十进制码值整体除以 16，用商和余数表示两位。",
          "104 = 6 × 16 + 8。商 6 和余数 8 依次写为十六进制的 68。",
          "e4ac7afa78e48a2e720f29ca567603af923e28a7f39e275548183bdf6613a939"),
    _item("字符编码", "s26_11_q1", "(a)(i)", 0, .170, "hex", "38F",
          "只填十进制值为 911 那一行的十六进制栏，写三位。",
          "用同一行的二进制码值核对。最后四位全是 1 时，应写一个十六进制字母。",
          "0011、1000、1111 对应 3、8、F。验算时 3 × 256 + 8 × 16 + 15 = 911。",
          "c325d4cb0f8a92a6f8f645c69e0fcf9f8e9738782045f8f3554a1e20e2630fea"),
    _item("字符编码", "s25_11_q3", "(b)(ii)", .741, .870, "integer", "10094",
          "只做 (ii)，将这个字符的二进制码值换成十进制整数。",
          "四位一组。先得到四个十六进制数字，再按 16 的幂展开。",
          "四组分别为 2、7、6、E，所以码值是 2 × 4096 + 7 × 256 + 6 × 16 + 14 = 10094。",
          "0f500d044603855245a30236085da2c75f9d9701f85fb358159b2e7e8d341928"),

    _item("图像表示", "w24_13_q6", "(b)(i)", .111, .169, "integer", "256",
          "填写这种位深能表示的最大颜色数量，用十进制整数表示。",
          "每个二进制位有两种状态。要数所有组合，包括全零组合。",
          "每个像素有 8 位，可组成 2⁸ = 256 种编码。最大编号为 255，但总数包含编号 0。",
          "91d05d820016db84941e77606e400216c0defec63b36e6deb8d518305c55a799"),
    _item("图像表示", "w23_13_q2", "(b)", .325, 1, "integer", "4096",
          "只核对文件大小的 KiB 数值。原卷另写计算过程。",
          "横向与纵向像素数相乘，再把每像素的位数换成字节，最后换成 KiB。",
          "每像素占 16 ÷ 8 = 2 字节。2048 × 1024 × 2 ÷ 1024 = 4096 KiB。",
          "71fe345df4a6bbb103c083ccb4a14ca9db1a8561388b8a899820e1bfa12cd38e"),
    _item("图像表示", "s24_13_q2", "(a)", 0, .317, "integer", "48",
          "只核对照片大小的 MB 数值。原卷另写计算过程。",
          "这里每个像素的大小已经以字节给出。再确认 MB 的十进制换算倍率。",
          "4000 × 3000 × 4 = 48000000 字节。除以 1000000 得到 48 MB。",
          "090220a7baffc6be9e325f0fd607bb5d596ca3677fcc79af9bcdd4f53cf9eff5"),
    _item("图像表示", "s26_11_q5", "(b)", .293, .570, "word", "property",
          "只填第二个空，用一个英文单词写出矢量图术语。",
          "线条本身是一个对象。想一想，线宽或线色属于这个对象的什么信息？",
          "线宽、线色都是对象可单独改变的属性。这个术语写作 property。",
          "564a941d1ec159484ddad26d43230a267abf81241e520a2ffaf926e240951af8"),

    _item("声音采样", "s26_12_q4", "(a)", 0, .146, "integer", "44100",
          "只核对每秒采样次数，填整数。原卷需解释采样率的含义。",
          "先把 kHz 换成 Hz，再用每秒测量的次数来理解频率。",
          "44.1 kHz = 44100 Hz，表示每秒对声波振幅采样 44100 次。",
          "7bcd8d4ec709dfe8d2b840f86f4580acbeaf665e696ba3c013c53a4be9c01a85"),
    _item("声音采样", "s26_13_q3", "(a)", 0, .092, "integer", "16",
          "换成每个样本的位数，只填整数。原卷需解释采样分辨率。",
          "题目给的是每个样本的字节数。注意一个字节含多个二进制位。",
          "每字节有 8 位，2 × 8 = 16 位。所以每次采样的振幅可以用 16 位二进制数表示。",
          "595ec9a06888a5d04c6e3a82ce52b8a91a92ba007ce1d538beea30716eb2b84c"),
    _item("声音采样", "s25_13_q1", "(b)", .344, .499, "word", "sampling resolution",
          "只填表中第二行。用以 sampling 开头的两个英文单词作答。",
          "这一行问的是每个采样值占多少位。另一个容易混淆的量才是每秒测量次数。",
          "决定每个样本位数的是采样分辨率，英文为 sampling resolution。位数越多，能区分的振幅等级通常也越多。",
          "aac99d5531197ddc3507410f6619d7dd8974e5e46679edc61a7656a7aaefa713"),
    _item("声音采样", "w22_13_q1", "(b)", .325, .700, "integer", "120",
          "只核对 (b) 中录音大小的 MB 数值。原卷另写计算过程。",
          "采样率换成每秒次数，时长换成秒。先算样本总数，再乘每个样本的字节数。",
          "50000 × 1200 = 60000000 次采样，每次占 2 字节。总共 120000000 字节，即 120 MB。",
          "4f69f823f2a98d941f8063d2f3fb961c4fa80a1142c62cd903ed556419cfbdf4"),

    _item("数据压缩", "s22_12_q1", "(d)", .844, 1, "word", "10B",
          "只核对这一行的 RLE 表示，用次数和颜色字母组成一组。原卷另写原理。",
          "扫描这行像素，颜色变化时才开始下一组。计数时要包括第一次出现。",
          "从左到右都是 B，连续出现 10 次。一个计数和一个颜色就能还原整行，可记作 10B。",
          "db5819f7ef19b19e14c686c21659cb89f5a28aa629ffab4a749bad8bcb7dc8ef"),
    _item("数据压缩", "s26_12_q1", "(d)(ii)", .501, .849, "word", "2R4W",
          "只核对第一行从左到右的 RLE 编码。每组用次数和颜色字母表示。原卷另写原理。",
          "从最左边开始，同色就累加，换色就另记一组。保持原来的先后顺序。",
          "第一行先是两个 R，然后是四个 W。可写成 2R 4W，也可按颜色在前的约定写作 R2 W4。",
          "8a632ae3e9bae8c5b446f8b860426c4560614e80d3e7ba13efc43e74604f7bdb"),
    _item("数据压缩", "w22_12_q8", "(c)(i)", .600, .840, "word", "AB AB FF FF 1D 67",
          "只填左栏空白行。将右侧的游程依次解码为两位十六进制颜色值，用空格分开。",
          "对照示例。每组的第一位是重复次数，后面两位共同表示一种颜色。",
          "前两组各有两个同色像素，末两组各有一个。按顺序展开为 AB AB FF FF 1D 67。",
          "25c4332f63ab09fb52f3ff6efa5a2d70788ff3385269704ad2a03c32aa4b39ab"),
    _item("数据压缩", "w25_12_q6", "(b)", .132, .438, "word", "Science is Amazing!",
          "按字典依次还原三个单词。空格分隔，保留表中的标点。",
          "每八位是一个独立编号。先逐个转成十进制，再按顺序查上方的词表。",
          "三个编号依次为 56、60、62。用较短的编号引用字典中的词，依次取回 Science is Amazing!",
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
        raise ValueError("请只填十进制整数，负数保留负号。无需输入单位或计算过程。")
    return int(text.replace(",", "").replace(" ", "")) == int(drill.answer)


def _word(drill, text):
    if drill.question_id in ("9618_s22_12_q1", "9618_s26_12_q1"):
        code = text.upper().replace(" ", "")
        if not re.fullmatch(r"(?:[1-9][0-9]*[A-Z],?)+|(?:[A-Z][1-9][0-9]*,?)+", code) or code.endswith(","):
            raise ValueError("每组用正整数和一个颜色字母表示，整行保持相同顺序。")
        return code.replace(",", "") in (drill.answer, re.sub(r"([0-9]+)([A-Z])", r"\2\1", drill.answer))
    if drill.question_id == "9618_w22_12_q8":
        if not re.fullmatch(r"[A-Fa-f0-9]{2}(?:(?:, ?| )?[A-Fa-f0-9]{2})*", text):
            raise ValueError("每个颜色值写两位十六进制数，各组可用空格分开。")
        return text.upper().replace(",", "").replace(" ", "") == drill.answer.replace(" ", "")
    if drill.question_id == "9618_w25_12_q6":
        if not re.fullmatch(r"[A-Za-z]+!?(?: [A-Za-z]+!?){2}", text):
            raise ValueError("请按顺序输入三个英文单词，用空格分开，并保留词表中的标点。")
        return text.casefold() == drill.answer.casefold()
    if not re.fullmatch(r"[A-Za-z]+(?: [A-Za-z]+)*", text):
        raise ValueError("请填写英文术语。")
    return text.casefold() == drill.answer.casefold()


def check(drill: Drill, value: str) -> bool:
    """Return correctness for a well-formed response. Malformed input costs no try."""
    if not isinstance(value, str) or not 1 <= len(value) <= 64:
        raise ValueError("请输入 1 至 64 个字符。")
    text = re.sub(" +", " ", value.translate(_WIDTH).strip(" "))
    if not text or any(ord(c) < 32 or ord(c) == 127 for c in text):
        raise ValueError("请填写单行答案。")
    if drill.format == "integer":
        return _integer(drill, text)
    if drill.format in ("binary", "hex"):
        binary = drill.format == "binary"
        number = text.upper().removeprefix("0B" if binary else "0X").replace(" ", "")
        if (len(number) != len(drill.answer) or
                not re.fullmatch(r"[01]+" if binary else r"[0-9A-F]+", number)):
            base = "二进制" if binary else "十六进制"
            raise ValueError(f"请写满 {len(drill.answer)} 位{base}数，可用空格分组。")
        return number == drill.answer
    if drill.format == "word":
        return _word(drill, text)
    raise ValueError("不支持的答案格式。")
