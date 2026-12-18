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
        ("9618_w22_13_q9", "(a)(i)–(ii)、(b) · 换算无符号二进制数并说明使用 BCD 的好处"),
        ("9618_s22_11_q1", "(a)、(c)–(d) · 存储单位、十六进制转换和无符号加法"),
        ("9618_w23_12_q3", "(a)、(b)(ii)–(iii)、(c) · 存储前缀、编码辨析与 BCD 应用"),
        ("9618_s24_12_q7", "(a)–(c) · 比较文件大小、完成二进制减法和十六进制换算"),
        ("9618_s25_12_q2", "(a)、(c) · 指定位宽的数制转换与 BCD 应用论证"),
        ("9618_s26_12_q5", "(a) · 补全十进制、无符号二进制、十六进制与 BCD 对照表"),
        ("9618_s24_13_q1", "(a)–(b) · 存储单位前缀、容量换算和十六进制转换"),
    ),
    "补码运算": (
        ("9618_w24_13_q8", "(b) · 解释八位补码转十进制的过程"),
        ("9618_s23_12_q4", "(b) · 将负数写成指定位宽的反码并展示过程"),
        ("9618_s25_12_q2", "(b)(i)–(ii) · 补码解码与八位有符号数的取值边界"),
        ("9618_w24_11_q1", "(b)(ii)、(c)–(d) · 补码解码、二进制减法及溢出成因"),
        ("9618_s26_13_q6", "(c)–(d) · 不同位宽的补码读数与最小值判断"),
        ("9618_w25_11_q1", "(a)(iii) · 十二位补码换算与过程书写"),
        ("9618_s22_11_q1", "(b) · 将负的十进制整数编码为八位补码"),
    ),
    "字符编码": (
        ("9618_s21_12_q6", "(a)–(b)、(c)(i)–(ii) · 比较字符集容量、解释单词表示并推算 Unicode 码值"),
        ("9618_s25_11_q3", "(b)(i)–(iii) · 比较字符集并换算 Unicode 码值"),
        ("9618_w25_13_q1", "(b)–(c) · 文件名的 ASCII 表示与字符集差异"),
        ("9618_w24_13_q6", "(a) · 识别并描述一种字符集"),
    ),
    "图像表示": (
        ("9618_w23_13_q2", "(a)–(b) · 分辨率对画质的影响与位图容量估算"),
        ("9618_w24_12_q7", "(a)(i)–(ii)、(b) · 位图属性、画质与矢量图术语"),
        ("9618_s26_12_q1", "(a)–(c)、(d)(i) · 分辨率辨析、文件头与最小色深"),
        ("9618_s24_13_q2", "(a)、(c) · 照片容量估算与影响文件大小的图像属性"),
        ("9618_s26_11_q5", "(a)–(c) · 比较位图与矢量图并为标志设计选择表示方式"),
        ("9618_s26_13_q3", "(b)(i)–(ii) · 位图编码与多帧图像容量估算"),
    ),
    "声音采样": (
        ("9618_w22_13_q1", "(a)–(b) · 录音精度判断与音频文件容量计算"),
        ("9618_s23_13_q3", "(c)(i)–(ii) · 数字声音表示与两种采样参数对精度的影响"),
        ("9618_w23_13_q1", "(a)–(b) · 模拟数据和声音采样术语辨析"),
        ("9618_w25_13_q1", "(a) · 判断录音参数变化对精度和文件大小的影响"),
        ("9618_w21_11_q7", "(a)(i)–(ii) · 解释采样率与声音还原度、文件大小的关系"),
        ("9618_w22_11_q1", "(d)(i)–(ii) · 采样率的含义与采样分辨率的影响"),
    ),
    "数据压缩": (
        ("9618_w22_12_q8", "(c)(i)–(ii) · 游程编码、解码与文本压缩方式的选择"),
        ("9618_s24_13_q2", "(b)(i)–(ii) · 比较照片压缩方式并描述游程编码"),
        ("9618_s23_11_q1", "(c)(i)–(ii) · 分析压缩收益并举例评价游程编码的局限"),
        ("9618_s22_12_q1", "(d) · 针对给定像素行描述无损压缩过程"),
        ("9618_w24_11_q4", "(b)(i)–(ii) · 附件压缩的收益与文本无损压缩方法"),
        ("9618_s26_13_q3", "(c)(i) · 分别说明图像与音频的无损压缩方法"),
        ("9618_w21_11_q7", "(b)(i)–(ii) · 解释压缩音频附件的目的与无损压缩过程"),
    ),
    "Linked list": (
        ("9618_s21_21_q6", "(a)–(b) · 在有序链表中插入节点并描述链表实现"),
        ("9618_s24_21_q3", "(a)–(b) · 链表初始化状态和存储结构设计"),
        ("9618_w23_22_q3", "(a)–(b) · 用数组表示链表并补全节点插入步骤"),
        ("9618_w24_23_q3", "(a)(i)–(ii)、(b)–(c) · 判断指针取值、补全初始化流程图并描述按链序遍历"),
        ("9618_s26_23_q6", "(b)、(c)(i)–(ii)、(d) · 解释空指针、处理删除的特殊情况并描述有序插入"),
        ("9618_w22_21_q4", "(a)(i)–(iii)、(b) · 演示有序链表增删、比较数组与链表并说明实现方式"),
    ),
    "Circular queue": (
        ("9618_s26_21_q7", "(b)(i)–(iii)、(c) · 声明循环队列、追踪出入队并编写初始化伪代码"),
        ("9618_s23_22_q3", "(a)(i)–(ii) · 解释循环入队并由指针状态判断队长"),
        ("9618_w23_23_q3", "(a)–(b) · 还原队列存储状态并补全循环入队算法"),
        ("9618_w21_21_q3", "(a)(i)–(iii)、(b)(i)–(ii)、(c) · 追踪循环队列状态并描述入队时的指针管理"),
    ),
    "Stack": (
        ("9618_s22_21_q4", "(a)–(b) · 从内存图读取栈状态并追踪多次出入栈"),
        ("9618_w24_22_q3", "(a)(i)–(ii)、(b) · 分析栈变量和数组的初始化要求并补全入栈函数"),
        ("9618_s23_23_q3", "(a)(i)–(ii) · 判断连续出栈的上限并追踪栈内数据变化"),
        ("9618_s26_22_q4", "(a) · 用双栈追踪浏览器前进和后退操作"),
        ("9618_w23_21_q3", "(a)–(b) · 将栈映射到数组并设计入栈操作"),
    ),
    "Stepwise refinement": (
        ("9618_w23_21_q2", "(a) · 将指定范围内的数值求和任务逐步细化"),
        ("9618_s24_23_q2", "(a) · 将文件内容复制到数组的算法细化为五个步骤"),
        ("9618_s23_21_q3", "(b) · 逐步细化按消费金额计算积分的算法"),
        ("9618_w21_21_q2", "(a) · 用结构化英语细化一维数组排序算法"),
        ("9618_s25_22_q2", "(a) · 描述程序设计中的逐步细化"),
    ),
    "Arrays": (
        ("9618_w22_21_q3", "整题 · 描述在一维数组中查找最大值的算法"),
        ("9618_w22_21_q5", "整题 · 编写跨两个一维数组处理成组数据的伪代码"),
        ("9618_w21_22_q1", "(b) · 辨认数组维数、边界与下标术语"),
        ("9618_s26_21_q9", "(a)–(b) · 声明二维数组并实现按楼层查询空房"),
        ("9618_s21_21_q5", "整题 · 编写二维成绩表的排序过程"),
        ("9618_s23_21_q3", "(a)(ii) · 描述多位顾客信息的存储结构"),
    ),
    "Files": (
        ("9618_s22_21_q5", "整题 · 描述按定长字段查找文本记录的算法"),
        ("9618_s26_22_q3", "整题 · 补全检索单词并报告所在行号的算法"),
        ("9618_s26_23_q5", "(b) · 补全文本文件检索过程的伪代码"),
        ("9618_w24_21_q3", "(a)–(c) · 补全并改写按行读取文本文件的算法"),
        ("9618_s23_23_q3", "(b)(i)–(ii) · 解释文件保存的用途并描述栈数据写入过程"),
    ),
    "Records": (
        ("9618_s24_23_q3", "(a)(i)–(ii) · 访问记录字段并设计未使用元素的表示方式"),
        ("9618_s24_22_q3", "(a)(i)–(ii)、(b) · 声明记录类型和记录数组并说明这种结构的优点"),
        ("9618_w22_22_q7", "(c)(i)–(iii) · 检查记录声明并比较两种数据组织方式"),
        ("9618_s26_21_q9", "(c)(i)–(ii) · 设计客房记录类型并在二维记录数组中查询"),
        ("9618_s23_21_q3", "(a)(i) · 选择单个顾客的数据结构并说明优势"),
    ),
    "Constructs and loops": (
        ("9618_s24_22_q1", "(a) · 从伪代码片段辨认程序结构与输入输出"),
        ("9618_s22_22_q5", "(a)–(b) · 识别循环类型、终止条件并完成跟踪表"),
        ("9618_w23_22_q2", "(a)–(b) · 绘制流程图并论证循环结构的选择"),
        ("9618_s24_23_q5", "(a)–(b) · 评价循环结构和循环内函数调用的效率"),
        ("9618_s22_22_q2", "整题 · 将包含判断和重复操作的算法转换为流程图"),
    ),
    "Abstraction": (
        ("9618_s26_22_q2", "(a)–(b) · 解释抽象的目的并筛选工具租赁所需数据"),
        ("9618_s23_23_q7", "(a)(i)–(ii) · 分析图书馆通知系统的信息需求并论证取舍"),
    ),
    "Decomposition": (
        ("9618_w22_23_q2", "整题 · 将捐赠应用分解成模块并描述各模块用途"),
        ("9618_s22_21_q3", "(a) · 为影院订座程序划分模块并描述职责"),
        ("9618_s22_22_q3", "(b) · 解释分解复杂问题的益处"),
        ("9618_w21_22_q1", "(a) · 描述程序设计中的问题分解"),
        ("9618_s24_22_q7", "(a) · 将健身课程候补处理分解为子模块并说明用途"),
    ),
    "Meaningful identifiers": (
        ("9618_w23_22_q1", "(a) · 依据订单字段含义补全变量名与数据类型"),
        ("9618_s24_21_q1", "(c)(i)–(ii) · 评价变量命名并分析不恰当命名造成的问题"),
        ("9618_w22_23_q5", "(c) 中的命名理由 · 说明使用有意义的标识符的价值"),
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
