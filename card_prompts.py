"""Original, public AS flashcard writing prompts. Topic keys match the study map."""

from learning_links import CHAPTERS, LINKS


_LABELS = {
    '数制与单位': 'Number systems',
    '补码运算': 'Signed integers',
    '字符编码': 'Character encoding',
    '图像表示': 'Images',
    '声音采样': 'Sound sampling',
    '数据压缩': 'Data compression',
    '局域网与广域网': 'LANs and WANs',
    '网络架构与客户端': 'Clients and servers',
    '网络拓扑与传输': 'Network topologies',
    '网络硬件': 'Network hardware',
    '有线与无线传输': 'Wired and wireless media',
    '以太网与冲突处理': 'Ethernet and collisions',
    'IP 地址与子网': 'IP addresses and subnets',
    '云计算': 'Cloud computing',
    '互联网与网页访问': 'The web and the Internet',
    '嵌入式系统': 'Embedded systems',
    '传感器与执行器': 'Sensors and actuators',
    '监测、控制与反馈': 'Monitoring and control',
    '主存与只读存储器': 'RAM and ROM',
    '静态与动态内存': 'SRAM and DRAM',
    '辅助存储与介质': 'Secondary storage',
    '输入与输出设备': 'Input and output devices',
    '设备缓冲区': 'Device buffers',
    '逻辑门的功能': 'Logic gates',
    '逻辑电路与表达式': 'Logic circuits',
    '真值表推演': 'Completing truth tables',
    '真值表反推与纠错': 'Checking truth tables',
    '处理器结构与总线': 'CPU and buses',
    '寄存器与主存': 'Registers and memory',
    '取指执行与寄存器传送': 'Fetch–execute cycle',
    '中断与响应': 'Interrupts',
    '处理器性能': 'Processor performance',
    '外设连接与接口': 'Peripheral interfaces',
    '汇编器与两遍扫描': 'Two-pass assemblers',
    '指令与寻址方式': 'Addressing modes',
    '汇编程序跟踪': 'Tracing assembly code',
    '移位与按位操作': 'Shifts and bitwise operations',
    '操作系统管理': 'Operating systems',
    '进程与内存管理': 'Process and memory management',
    '实用软件': 'Utility software',
    '语言翻译器': 'Translators',
    '编译与解释的选择': 'Compilers and interpreters',
    '开发环境与调试': 'IDEs and debugging',
    '程序库与动态链接': 'Libraries and dynamic linking',
    '安全、隐私与完整性': 'Security, privacy and integrity',
    '威胁识别与防护': 'Threats and safeguards',
    '访问控制与传输安全': 'Access and secure transfer',
    '输入校验与核对': 'Validation and verification',
    '传输检错': 'Transmission errors',
    '职业伦理与行为规范': 'Professional ethics',
    '软件许可与版权': 'Licensing and copyright',
    '人工智能应用': 'Applications of AI',
    '人工智能的影响': 'Impact of AI',
    '关系数据库基础': 'Relational databases',
    '关系数据库与文件系统': 'Databases and files',
    '主键、外键与表关系': 'Keys and relationships',
    '实体关系图': 'Entity–relationship diagrams',
    '范式判断': 'Normal forms',
    '规范化设计': 'Normalisation',
    '数据字典与管理工具': 'Data dictionaries and tools',
    '数据库安全与完整性': 'Database security',
    'SQL 建表与约束': 'SQL tables and constraints',
    'SQL 修改表结构': 'SQL ALTER TABLE',
    'SQL 记录增删改': 'SQL data manipulation',
    'SQL 条件查询与统计': 'SQL filters and aggregates',
    'SQL 多表查询': 'SQL joins',
    'SQL 分组统计': 'SQL grouping',
    '表达式求值': 'Expressions',
    '条件分支': 'Selection',
    '循环控制': 'Loops',
    '累计与统计': 'Totals and counters',
    '字符串处理': 'String handling',
    '子程序接口': 'Subroutine interfaces',
    '参数传递与作用域': 'Parameters and scope',
    '输入检查与校验': 'Input validation',
    '日期与时间运算': 'Dates and times',
    '状态转换图': 'State-transition diagrams',
    '模块结构图': 'Structure charts',
    '跟踪表': 'Trace tables',
    '测试数据与测试计划': 'Test data and plans',
    '测试方法': 'Testing methods',
    '错误定位与修正': 'Finding and fixing errors',
    '开发环境调试': 'Debugging tools',
    '程序开发周期': 'Development lifecycle',
    '软件维护': 'Software maintenance',
}

# Syllabus keys also identify existing submissions and must remain stable.
_GUIDES = {
    '数制与单位': (
        ('binary', 'hexadecimal', 'BCD', 'KiB'),
        'Compare two memory cards rated in MB and MiB. On the back, convert both capacities to bytes.'),
    '补码运算': (
        ("two's complement", "one's complement", 'overflow'),
        'Choose a byte starting with 1. Compare its unsigned and two’s complement values by looking at the top bit.'),
    '字符编码': (
        ('ASCII', 'Unicode', 'UTF-8', 'character set'),
        'Compare UTF-8 storage for an ASCII letter and a three-byte character. Explain why counting characters is not enough.'),
    '图像表示': (
        ('bitmap', 'vector', 'resolution', 'colour depth'),
        'Design a small bitmap. Give its dimensions and palette size, then calculate the minimum storage without a header.'),
    '声音采样': (
        ('sampling rate', 'sampling resolution'),
        'Choose a duration and sample resolution. Show what doubling only the sample rate does to an uncompressed recording.'),
    '数据压缩': (
        ('RLE', 'lossless', 'lossy'),
        'Write two equal-length pixel rows. Encode each using the same run format and compare the space saved.'),
    '局域网与广域网': (
        ('LAN', 'WAN', 'network'),
        'Describe a school with two sites. Identify the LANs and explain why the connection between sites is different.'),
    '网络架构与客户端': (
        ('peer-to-peer', 'P2P', 'client-server', 'thin client'),
        'Compare peer-to-peer sharing with a file server for a lab. Who controls access in each case?'),
    '网络拓扑与传输': (
        ('topology', 'star', 'bus', 'mesh'),
        'Sketch a network and remove a link. Explain exactly which devices lose contact.'),
    '网络硬件': (
        ('router', 'switch', 'NIC'),
        'Trace a packet from a laptop to another network. Which device handles each stage?'),
    '有线与无线传输': (
        ('fibre optic', 'copper', 'wireless', 'satellite'),
        'Choose a transmission medium for two buildings. Justify the choice using distance and interference.'),
    '以太网与冲突处理': (
        ('Ethernet', 'CSMA/CD', 'collision'),
        'Describe two devices transmitting together on shared half-duplex Ethernet. Trace CSMA/CD through the retry.'),
    'IP 地址与子网': (
        ('IPv4', 'IPv6', 'subnet mask', 'CIDR'),
        'Give a host address and subnet mask. Separate the network and host bits on the back.'),
    '云计算': (
        ('cloud computing', 'public cloud', 'private cloud'),
        'Choose public or private cloud storage for a fictional organisation. Justify the trade-off.'),
    '互联网与网页访问': (
        ('WWW', 'DNS', 'URL', 'web browser'),
        'Trace a URL from the browser to a web server. Explain the roles of DNS and HTTP.'),
    '嵌入式系统': (
        ('embedded system', 'microcontroller'),
        'Pick a household appliance. Describe a dedicated task its embedded controller performs.'),
    '传感器与执行器': (
        ('sensor', 'actuator', 'ADC', 'DAC'),
        'Trace one sensor reading through an ADC and explain how an actuator responds.'),
    '监测、控制与反馈': (
        ('monitoring', 'control system', 'feedback'),
        'Compare a thermometer with a thermostat. Show where feedback closes the loop.'),
    '主存与只读存储器': (
        ('RAM', 'ROM', 'volatile'),
        'Identify instructions needed at startup and a value that changes while running. Choose suitable memory for each.'),
    '静态与动态内存': (
        ('SRAM', 'DRAM', 'refresh'),
        'Choose SRAM or DRAM for a cache. Explain the trade-off in speed, cost and refreshing.'),
    '辅助存储与介质': (
        ('HDD', 'SSD', 'optical', 'secondary storage'),
        'Choose storage for a travelling photographer. Compare capacity, shock resistance and access time.'),
    '输入与输出设备': (
        ('input device', 'output device', 'touch screen'),
        'Choose a device that provides both input and output. Explain each role in one scenario.'),
    '设备缓冲区': (
        ('buffer', 'buffering'),
        'A printer is slower than the CPU. Explain what a buffer stores while the printer is busy.'),
    '逻辑门的功能': (
        ('logic gate', 'XOR', 'NAND', 'NOR'),
        'Give two gates the same inputs. Find an input pair that produces different outputs.'),
    '逻辑电路与表达式': (
        ('logic circuit', 'Boolean expression'),
        'Write a Boolean expression for a small circuit. Trace one input combination through it.'),
    '真值表推演': (
        ('truth table', 'Boolean logic'),
        'Draw a truth table with columns for intermediate signals. Complete one row on the back.'),
    '真值表反推与纠错': (
        ('truth table', 'sum of products', 'logic errors'),
        'Change one output in a truth table. Find the error using the original expression.'),
    '处理器结构与总线': (
        ('CPU', 'Von Neumann', 'ALU', 'system bus'),
        'Trace a memory read and identify what travels on each system bus.'),
    '寄存器与主存': (
        ('MAR', 'MDR', 'ACC', 'IAS'),
        'Pick two registers and show their contents during one memory operation.'),
    '取指执行与寄存器传送': (
        ('fetch-execute cycle', 'PC', 'CIR', 'register transfer'),
        'Write the register transfers for fetching one instruction. Explain when the PC changes.'),
    '中断与响应': (
        ('interrupt', 'ISR'),
        'Explain how a processor pauses a task, handles an interrupt and resumes the task.'),
    '处理器性能': (
        ('clock speed', 'cache', 'cores'),
        'Compare two processors running the same workload. Explain why clock speed alone is insufficient.'),
    '外设连接与接口': (
        ('USB', 'HDMI', 'VGA', 'interface'),
        'Choose an interface for a display or storage device. State what data it carries.'),
    '汇编器与两遍扫描': (
        ('assembler', 'two-pass', 'symbol table'),
        'Write a short assembly program with a forward reference. Show what each assembler pass resolves.'),
    '指令与寻址方式': (
        ('opcode', 'operand', 'immediate addressing', 'indirect addressing'),
        'Use one operand with two addressing modes. Show how each mode finds its value.'),
    '汇编程序跟踪': (
        ('assembly language', 'ACC', 'LDM', 'JMP'),
        'Trace a short assembly loop. Record the accumulator and next instruction at each step.'),
    '移位与按位操作': (
        ('bitwise', 'logical shift', 'mask'),
        'Use a mask to clear a chosen bit. Show the binary value before and after the operation.'),
    '操作系统管理': (
        ('operating system', 'OS', 'file management', 'device management'),
        'Trace a request to open a file. Describe the operating system checks involved.'),
    '进程与内存管理': (
        ('process management', 'scheduling', 'memory management'),
        'Two programs need the CPU. Explain what must be saved when switching processes.'),
    '实用软件': (
        ('utility software', 'backup', 'defragmentation'),
        'Choose a utility for a specific problem. Describe how it works and one limitation.'),
    '语言翻译器': (
        ('translator', 'compiler', 'interpreter', 'assembler'),
        'Compare source and output for an assembler, compiler and interpreter.'),
    '编译与解释的选择': (
        ('compiler', 'interpreter', 'compilation', 'interpretation'),
        'Choose a translation method for an early prototype and a finished product. Explain each choice.'),
    '开发环境与调试': (
        ('IDE', 'syntax highlighting', 'auto-completion'),
        'Plant a logic error in a loop. Explain where a breakpoint and a watch would help.'),
    '程序库与动态链接': (
        ('library', 'DLL', 'linker', 'dynamic linking'),
        'Choose a library routine. Explain when its code is linked and how an update affects the program.'),
    '安全、隐私与完整性': (
        ('security', 'privacy', 'integrity'),
        'Give examples of confidentiality, privacy and data integrity in a fictional library.'),
    '威胁识别与防护': (
        ('malware', 'phishing', 'spyware'),
        'Describe a suspicious message. Identify two warning signs and one safe response.'),
    '访问控制与传输安全': (
        ('access rights', 'authentication', 'encryption'),
        'Explain which controls protect a record in storage and which protect it in transit.'),
    '输入校验与核对': (
        ('validation', 'verification', 'double entry'),
        'Give a valid but incorrect date. Explain how verification could catch what validation misses.'),
    '传输检错': (
        ('parity bit', 'checksum'),
        'Choose a data word and add an even parity bit. Show a change that parity fails to detect.'),
    '职业伦理与行为规范': (
        ('ethics', 'code of conduct', 'professional practice'),
        'Describe a conflict between a deadline and a duty to users. Explain a professional response.'),
    '软件许可与版权': (
        ('copyright', 'licence', 'open source', 'freeware'),
        'Compare two software licences. State what a user may copy, change or redistribute.'),
    '人工智能应用': (
        ('AI', 'machine learning', 'expert system'),
        'Choose an AI application. Identify its inputs, inferred output and how to check that output.'),
    '人工智能的影响': (
        ('AI', 'bias', 'automation'),
        'Describe a decision made with AI. Explain one benefit, one possible bias and a safeguard.'),
    '关系数据库基础': (
        ('relational database', 'entity', 'attribute', 'tuple'),
        'Design a table for a book club. Mark the fields, one record and a unique identifier.'),
    '关系数据库与文件系统': (
        ('flat file', 'redundancy', 'data inconsistency'),
        'Compare a shared database with separate files. Illustrate the effect of a duplicated update.'),
    '主键、外键与表关系': (
        ('primary key', 'foreign key', 'candidate key', 'composite key'),
        'Link two tables using a foreign key. Show one valid row and one invalid reference.'),
    '实体关系图': (
        ('ERD', 'entity relationship', 'cardinality'),
        'Draw a relationship between clubs and members. Explain the cardinality in both directions.'),
    '范式判断': (
        ('1NF', '2NF', '3NF', 'normal form'),
        'Give a small table with a dependency that breaks a normal form. Identify the dependency.'),
    '规范化设计': (
        ('normalisation', 'normalization', '3NF'),
        'Split an order table to remove a repeated product description. Show how to join the new tables.'),
    '数据字典与管理工具': (
        ('data dictionary', 'metadata', 'DBMS'),
        'Write data dictionary entries for two fields. Include types and appropriate constraints.'),
    '数据库安全与完整性': (
        ('referential integrity', 'access rights'),
        'Compare a permission check with a referential integrity check using a library example.'),
    'SQL 建表与约束': (
        ('CREATE TABLE', 'DDL', 'PRIMARY KEY', 'NOT NULL'),
        'Write CREATE TABLE for a small catalogue. Include a primary key and a meaningful constraint.'),
    'SQL 修改表结构': (
        ('ALTER TABLE', 'ADD COLUMN', 'DDL'),
        'Add a required field to a table with existing rows. Explain how old rows can stay valid.'),
    'SQL 记录增删改': (
        ('INSERT', 'UPDATE', 'DELETE', 'DML'),
        'Use INSERT, UPDATE and DELETE on a few fictional rows. Show which rows change.'),
    'SQL 条件查询与统计': (
        ('SELECT', 'WHERE', 'COUNT', 'AVG'),
        'Write a query that filters products by price. Calculate the expected result by hand.'),
    'SQL 多表查询': (
        ('JOIN', 'INNER JOIN', 'SELECT'),
        'Join orders and products. Show why the join condition matters.'),
    'SQL 分组统计': (
        ('GROUP BY', 'HAVING', 'SUM', 'COUNT'),
        'Group orders by customer. Explain the difference between filtering rows and filtering groups.'),
    'Stepwise refinement': (
        ('refinement', 'top-down'),
        'Refine a vague instruction until each step can be translated directly into pseudocode.'),
    'Constructs and loops': (
        ('sequence', 'selection', 'iteration'),
        'Choose a task that uses sequence, selection and iteration. Label one example of each.'),
    'Abstraction': (
        ('modelling',),
        'Model a bus route. State which details matter for a journey planner and which can be omitted.'),
    'Decomposition': (
        ('subproblem',),
        'Break a booking system into smaller tasks. State the inputs and outputs of one task.'),
    'Meaningful identifiers': (
        ('variable names',),
        'Rename three vague variables. Explain how the new names clarify the algorithm.'),
    'Algorithm definition': (
        ('algorithm', 'finite steps'),
        'Write a finite algorithm for a simple task. Identify the step that ensures termination.'),
    'Linked list': (
        ('ADT', 'pointer', 'free list'),
        'Draw a linked list in arrays. Trace the pointer changes when inserting at the front.'),
    'Circular queue': (
        ('ADT', 'FIFO', 'enqueue', 'dequeue'),
        'Create a circular queue with the rear near the end. Trace two enqueues across the boundary.'),
    'Stack': (
        ('ADT', 'LIFO', 'push', 'pop'),
        'Use PUSH and POP to predict the contents and top pointer of a small stack.'),
    'Arrays': (
        ('index',),
        'Declare an array with explicit bounds. Trace a loop that visits every element once.'),
    'Files': (
        ('EOF', 'READFILE', 'WRITEFILE'),
        'Trace a file read through to EOF. Explain why the final record is processed exactly once.'),
    'Records': (
        ('TYPE', 'ENDTYPE', 'field'),
        'Define a record type with different field types. Show how to update one field.'),
    '表达式求值': (
        ('DIV', 'MOD', 'operator precedence'),
        'Give an expression using DIV and MOD. Show the order of evaluation.'),
    '条件分支': (
        ('IF', 'ELSE', 'CASE', 'selection'),
        'Write an IF or CASE statement for a range of values. Try a boundary input.'),
    '循环控制': (
        ('FOR', 'WHILE', 'REPEAT', 'UNTIL'),
        'Choose a loop that must run at least once. Explain when its condition is checked.'),
    '累计与统计': (
        ('total', 'counter', 'average', 'sentinel'),
        'Calculate a running average. Show why the sentinel is excluded from the total and count.'),
    '字符串处理': (
        ('string', 'LENGTH', 'MID', 'substring'),
        'Extract part of a string. State the indexing convention and show the character positions.'),
    '子程序接口': (
        ('procedure', 'function'),
        'Choose a procedure or a function. Specify parameters and the result, if any.'),
    '参数传递与作用域': (
        ('BYVAL', 'BYREF', 'local', 'global'),
        'Trace the same subroutine with a parameter passed by value and by reference.'),
    '输入检查与校验': (
        ('validation', 'range check', 'length check'),
        'Choose a range check and a format check. Supply one input rejected by each.'),
    '日期与时间运算': (
        ('date', 'time'),
        'Calculate a duration across midnight. Make the change of date explicit.'),
    '状态转换图': (
        ('state transition diagram', 'state machine', 'FSM'),
        'Draw a state machine for a turnstile. Trace an event sequence through it.'),
    '模块结构图': (
        ('structure chart',),
        'Decompose a program into modules. Show the data passed between two modules.'),
    '跟踪表': (
        ('trace table', 'dry run'),
        'Construct a trace table for a loop with a branch. Record each variable change.'),
    '测试数据与测试计划': (
        ('test plan', 'normal', 'abnormal', 'boundary'),
        'Choose normal, boundary and invalid inputs. State the expected outcome for each.'),
    '测试方法': (
        ('black box', 'white box', 'walkthrough'),
        'Contrast black-box and white-box tests for one function. Explain how each test was chosen.'),
    '错误定位与修正': (
        ('syntax error', 'logic error', 'runtime error'),
        'Give one syntax, one logic and one runtime error. Show how to recognise each.'),
    '开发环境调试': (
        ('breakpoint', 'watch', 'single step'),
        'Choose a breakpoint and a watch. Show how single stepping reveals the first unexpected value.'),
    '程序开发周期': (
        ('SDLC', 'waterfall', 'iterative'),
        'Choose a development model for changing requirements. Explain when user feedback affects the design.'),
    '软件维护': (
        ('corrective', 'adaptive', 'perfective', 'maintenance'),
        'Classify a bug fix, a platform change and a usability improvement by maintenance type.'),
}


def catalog() -> list[dict]:
    """Return fresh entries in chapter order, preserving study-map order within each."""
    result = []
    for topic in sorted(LINKS, key=CHAPTERS.__getitem__):
        aliases, prompt = _GUIDES[topic]
        result.append(dict(topic=topic, chapter=CHAPTERS[topic], label=_LABELS.get(topic, topic),
                           prompt=prompt, aliases=list(aliases)))
    return result
