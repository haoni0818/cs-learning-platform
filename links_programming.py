"""Paper 2 practice by subpart, using the published bank's chapter assignment.

The focus tells the learner where to practise, without changing whole-question
marking. The first ID of a family is its only recommendation target.
"""

_PROGRAMMING = {
    "表达式求值": (
        ("9618_s22_21_q1", "(c) · Evaluate functions, operators and conversions"),
        ("9618_s23_21_q1", "(c)(i)–(ii) · Evaluate and simplify logical expressions"),
        ("9618_w25_23_q1", "(c) · Substitute variables into compound expressions"),
    ),
    "条件分支": (
        ("9618_s22_21_q6", "(b) · Rewrite a multi-way selection with the same effect"),
        ("9618_s24_21_q5", "(b)(i)–(ii) · Add a branch for unexpected characters"),
        ("9618_w22_22_q5", "Full question · Rewrite nested tests and simplify the logic"),
        ("9618_s26_21_q2", "(a)(ii)–(iii) · Set washer display and start conditions"),
        ("9618_s24_22_q4", "Full question · Test for a right triangle in any side order"),
    ),
    "循环控制": (
        ("9618_s26_21_q1", "(a)–(b) · Identify loops and count iterations"),
        ("9618_w21_22_q4", "(c)(i)–(ii) · Justify a loop and remove redundant statements"),
        ("9618_s22_23_q6", "(a) · Write a factorial function with special cases"),
        ("9618_s23_22_q6", "Full question · Use parameters to print a square of digits"),
        ("9618_s26_23_q8", "(a)(ii) · Report unused spaces in a warehouse"),
    ),
    "累计与统计": (
        ("9618_w24_23_q2", "(a)–(b) · Filter and sum inputs, then explain the logic"),
        ("9618_s24_23_q4", "(a) · Sum each group and average the totals"),
        ("9618_s25_23_q3", "Full question · Simulate dice rolls and return the mean"),
        ("9618_s22_22_q6", "Full question · Sum and average comma-separated numbers"),
    ),
    "字符串处理": (
        ("9618_s23_23_q4", "Full question · Build a string by repeating a character"),
        ("9618_s23_22_q4", "Full question · Count characters with case sensitivity"),
        ("9618_s23_21_q4", "Full question · Replace characters and return a new string"),
        ("9618_s22_22_q7", "(a)–(b) · Extract a substring and check its parameters"),
        ("9618_s22_21_q7", "(a) · Write a palindrome test"),
        ("9618_w25_22_q6", "Full question · Compare strings by position and case"),
        ("9618_s24_23_q8", "(a) · Identify module headers and describe modules"),
    ),
    "子程序接口": (
        ("9618_w22_21_q7", "(a)(i)–(ii) · Evaluate a formula and write a function header"),
        ("9618_s24_23_q6", "(b)(i) · Revise the progress bar module header"),
        ("9618_s26_21_q5", "(a)–(b) · Write and call a pricing function"),
        ("9618_s23_23_q6", "(b) · Design and justify a reusable digit check"),
    ),
    "参数传递与作用域": (
        ("9618_s24_23_q7", "(a)(ii) · Compare parameter passing effects on callers"),
        ("9618_w24_22_q2", "(b)(ii) · Choose how to pass an array for editing"),
        ("9618_s23_22_q5", "(a)–(b) · Explain unexpected output and compiler limits"),
        ("9618_w23_21_q6", "(b) · Trace output after changing variable scope"),
    ),
    "输入检查与校验": (
        ("9618_s23_23_q2", "(b)(i)–(ii) · Check date fields individually and together"),
        ("9618_w23_23_q6", "Full question · Classify digit strings by matching patterns"),
        ("9618_s25_23_q5", "Full question · Add a parity bit to a binary string"),
        ("9618_w25_21_q6", "(b) · Generate a number with a check digit"),
        ("9618_w24_21_q4", "(c) · Validate input and return a calculated record"),
    ),
    "日期与时间运算": (
        ("9618_w24_21_q2", "Full question · Update a clock across midnight"),
        ("9618_w24_22_q4", "Full question · Write a countdown with timed warnings"),
        ("9618_w24_23_q6", "Full question · Calculate the start date of daylight saving"),
    ),
}

_DEVELOPMENT = {
    "状态转换图": (
        ("9618_s21_22_q2", "(a)(i)–(ii) · Trace states and outputs for an input sequence"),
        ("9618_s22_21_q2", "(a)–(b) · Complete the state table for key presses"),
        ("9618_w22_22_q2", "(b) · Read a state diagram to complete a table"),
        ("9618_w23_21_q7", "Full question · Use a state table to label a diagram"),
        ("9618_s23_22_q7", "(b) · Complete a PIN validation state diagram"),
        ("9618_s25_22_q5", "(a) · Complete a camera state diagram"),
        ("9618_s26_22_q1", "(b)(i)–(ii) · Identify alarm states and trigger events"),
    ),
    "模块结构图": (
        ("9618_s22_23_q3", "(a)–(b) · Explain structure charts and draw module calls"),
        ("9618_s21_21_q2", "(a) · Draw library module calls with parameters"),
        ("9618_w23_22_q7", "(a)–(b) · Complete a structure chart and explain its diamond"),
        ("9618_w24_22_q7", "(d) · Draw a structure chart for a membership system"),
        ("9618_s25_23_q6", "(b)–(c) · Infer module headers and explain chart symbols"),
        ("9618_w25_22_q7", "(a)–(b) · Explain a curved arrow and write module headers"),
        ("9618_w24_21_q7", "(a)–(b) · Complete a chart and explain its curved arrow"),
    ),
    "跟踪表": (
        ("9618_s21_21_q4", "(a) · Trace characters, flags and the output string"),
        ("9618_w22_21_q6", "(b)(i)–(ii) · Trace string validation and its return value"),
        ("9618_w23_22_q5", "Full question · Trace indices, counters and array contents"),
        ("9618_s25_21_q4", "(b) · Trace a character array being rearranged"),
        ("9618_w25_23_q5", "(a) · Trace array processing with multi-way selection"),
        ("9618_s26_21_q8", "(a)–(c) · Trace pointers and distinguish output from returns"),
        ("9618_s26_23_q7", "(a)(i)–(ii)、(b)(i)–(ii) · Trace and explain each stage"),
    ),
    "测试数据与测试计划": (
        ("9618_w21_21_q4", "(a) · Plan and justify tests for heating controls"),
        ("9618_s22_23_q4", "Full question · Choose test weights and predict results"),
        ("9618_s21_22_q7", "(a) · Design test strings for name formatting"),
        ("9618_w23_22_q4", "(b) · Design valid input sequences and justify each"),
        ("9618_w24_21_q5", "(b)(i) · Plan range checks and expected results"),
        ("9618_s26_22_q1", "(c) · Test individual password rules"),
    ),
    "测试方法": (
        ("9618_w25_21_q1", "(b) · Identify testing methods from activities"),
        ("9618_s23_23_q5", "(a) · Describe how to conduct a code walkthrough"),
        ("9618_s23_21_q5", "(b) · Identify the final test stage before a site launch"),
        ("9618_s26_22_q1", "(f)(i)–(ii) · Test combined modules and handle failures"),
        ("9618_w25_22_q5", "(b) · Identify testing methods used before delivery"),
    ),
    "错误定位与修正": (
        ("9618_w21_21_q1", "(a)(i)–(ii) · Explain syntax checks and other error types"),
        ("9618_w22_21_q8", "(d) · Find syntax errors that span multiple lines"),
        ("9618_w23_21_q5", "(a)、(b)(i)–(ii) · Fix operators and test for logic errors"),
        ("9618_s24_22_q5", "(a)(i)–(ii)、(b) · Find invalid code and runtime issues"),
        ("9618_w24_21_q1", "(a) · Find and fix logic errors in a tax calculation"),
        ("9618_w24_22_q5", "(a)–(b) · Explain runtime errors and unresponsive programs"),
    ),
    "开发环境调试": (
        ("9618_s22_22_q1", "(a) · Identify IDE tools that pause execution"),
        ("9618_w24_22_q1", "(b) · Debug an intermittent search failure in an IDE"),
        ("9618_w25_21_q1", "(c) · Use the report window and other debugging tools"),
    ),
    "程序开发周期": (
        ("9618_s22_23_q8", "(a)–(c) · Complete the waterfall model and identify another"),
        ("9618_w21_22_q2", "(b)(i)–(ii) · Choose a web project model and design tasks"),
        ("9618_w22_23_q1", "(b)(i)–(ii)、(c)(i)–(ii) · Assess RAD and development stages"),
        ("9618_w25_22_q5", "(a) · Match activities to lifecycle stages"),
        ("9618_s26_21_q3", "(a)–(b) · Plan analysis and later work for a call centre"),
        ("9618_s26_23_q3", "(a)–(c) · Compare team development and design tasks"),
    ),
    "软件维护": (
        ("9618_s22_23_q2", "Full question · Classify browser maintenance with examples"),
        ("9618_w23_23_q1", "(d) · Classify hardware-driven maintenance and give examples"),
        ("9618_s23_23_q5", "(b) · Classify changes made after release"),
        ("9618_s25_22_q1", "(b)(i)–(ii) · Explain adaptive and other maintenance types"),
    ),
}

TARGETS: dict[str, tuple[tuple[str, str], ...]] = {**_PROGRAMMING, **_DEVELOPMENT}
CHAPTERS: dict[str, int] = {**dict.fromkeys(_PROGRAMMING, 11), **dict.fromkeys(_DEVELOPMENT, 12)}

# Fold identical papers and closely related exercises into a single recommendation.
FAMILIES: tuple[tuple[str, ...], ...] = (
    ("9618_s21_21_q2", "9618_s21_23_q2"),
    ("9618_s21_21_q4", "9618_s21_23_q4"),
    ("9618_w21_21_q1", "9618_w21_23_q1"),
    ("9618_w21_21_q4", "9618_w21_23_q4"),
    ("9618_w23_22_q5", "9618_w23_23_q5"),
    ("9618_w25_21_q6", "9618_w25_23_q6"),
    ("9618_w23_21_q7", "9618_w25_21_q7", "9618_w25_23_q7"),
    ("9618_s26_21_q1", "9618_s26_23_q1"),
    ("9618_s26_21_q2", "9618_s26_23_q2"),
    ("9618_s24_22_q4", "9618_s24_21_q6"),
    ("9618_s22_23_q4", "9618_w22_23_q6"),
    ("9618_w24_21_q5", "9618_w24_23_q5"),
)
