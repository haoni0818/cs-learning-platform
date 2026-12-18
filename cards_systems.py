"""Original 9618 AS recall cards for communication, hardware and processors.

Prefixes and positions are persistent keys. Edit a card in place, never renumber
a reviewed card when the knowledge map changes its display order.
"""

CARDS = []


def _topic(prefix, topic, *pairs):
    if len(pairs) != 4:
        raise ValueError(f"Expected four cards for {topic}")
    for slot, (front, back) in enumerate(pairs, 1):
        CARDS.append(dict(id=f"{prefix}-{slot}", topic=topic, front=front, back=back))


# 2 · Communication
_topic("as-02-01", "局域网与广域网",
    ("Which two features typically distinguish a LAN from a WAN?",
     "局域网 LAN 覆盖范围小，线路和设备通常由一个机构管理。广域网 WAN 跨越更大地域，常租用运营商的通信线路互连多个局域网。"),
    ("A shop links tills to its printer and sends totals to a branch in another city. Classify the two networks.",
     "店内收银机与打印机共享一个 LAN。跨城连接两处分店网络的部分属于 WAN，判断依据是覆盖范围。"),
    ("Three office LANs use two WAN links, A–B and B–C. If B–C fails, can C still use its own local printer and send files to A?",
     "C 仍可使用本地打印机。到 A 的唯一路径 C→B→A 已断，所以跨站点文件传输失败。局域网内部的通信无需经过这条 WAN 链路。"),
    ("A single building has 600 wireless devices. Does the number of devices or the use of Wi-Fi make this a WAN?",
     "都不能据此判定。若网络只覆盖这栋楼并由同一机构管理，它可以是无线局域网 WLAN。无线描述传输方式，设备数量也不能决定地理范围。"),
)


_topic("as-02-02", "网络架构与客户端",
    ("How do computers share files in a peer-to-peer network?",
     "在对等网络（peer-to-peer）中，每台计算机都可以向其他节点请求文件，也可直接提供自己的共享文件，无需专用文件服务器。"),
    ("A lab needs one set of user permissions and one nightly backup for all project files. Which model fits and why?",
     "采用 client-server。项目文件集中保存在文件服务器上，管理员可以统一分配访问权限，并从一个位置备份文件。"),
    ("A thin client displays a spreadsheet running on a server. Trace what happens when the user edits a cell.",
     "瘦客户端（thin client）把输入传给服务器。服务器运行表格程序并重新计算，再把更新后的显示内容传回客户端。"),
    ("A laptop downloads files from a server but edits them locally while offline. Must it be a thin client?",
     "不一定。它能在本地执行主要处理，符合厚客户端（thick client）的特征。仅凭使用服务器存取文件无法判定为瘦客户端。"),
)


_topic("as-02-03", "网络拓扑与传输",
    ("On a bus network, how does a workstation decide whether to accept a unicast frame?",
     "信号沿共享主干传到各站点。每个网卡检查目的 MAC 地址，匹配的站点接收该单播帧，其他站点通常丢弃它。"),
    ("A classroom needs one faulty workstation cable to affect only that station. Which topology fits, and what failure could affect everyone?",
     "选择星形拓扑（star）。每台计算机单独接到中心交换机，一条支线断开只影响对应设备。中心交换机失效会影响整组设备。"),
    ("How many bidirectional links connect six nodes in a full mesh? How many more are needed for a seventh node?",
     "原来有 15 条。每个节点连到另外 5 个节点，每条链路被数了两次，故 6 × 5 ÷ 2 = 15。第七个节点须分别接到原来的 6 个节点，再加 6 条。"),
    ("Two star networks have a single link between their switches. Does this hybrid design provide a backup route between rooms?",
     "没有。跨房间通信都经过两台交换机之间的唯一链路。即使各自的星形网络仍能工作，该链路断开后，两间房也无法互通。"),
)


_topic("as-02-04", "网络硬件",
    ("Which address does a switch use to forward a known unicast frame, and how does it learn its forwarding table?",
     "交换机用目的 MAC 地址查表，选定转发端口。它从以往收到的帧中读取源 MAC 地址，并记下该帧进入的端口。"),
    ("A school wants tablets to join its existing wired LAN by radio. What hardware is needed at the tablet and on the LAN?",
     "平板需要无线网卡（WNIC）收发无线信号。无线接入点（WAP）连接有线局域网，在无线设备与有线设备之间转发帧。"),
    ("A PC sends a packet off its subnet. Which device receives the first local frame, and how does that device choose the next hop?",
     "第一帧发往默认网关的 MAC 地址。路由器（router）检查数据包的目的 IP 地址，查路由表选择下一跳或输出接口。"),
    ("A repeater is installed to stop local traffic crossing between two LAN segments. Why will it fail, and which device can filter the frames?",
     "中继器（repeater）只再生并转发信号，不检查目的地址。网桥（bridge）可依据 MAC 地址表判断目的站点所在网段，过滤无需跨段的帧。"),
)


_topic("as-02-05", "有线与无线传输",
    ("What carries data through copper cable, optical fibre and Wi-Fi respectively?",
     "铜缆传输电信号，光纤（optical fibre）传输光脉冲，Wi-Fi 通过无线电波（radio waves）传输数据。"),
    ("Two buildings need a high-capacity link near motors that cause electrical interference. Choose a cable and give one trade-off.",
     "选光纤。光信号不受电机引起的电磁干扰，支持高带宽连接。安装时熔接光纤需要专用设备和技术，施工成本可能较高。"),
    ("A radio signal travels 72,000 km via a satellite at 300,000 km/s. Find the one-way propagation delay and the minimum round trip.",
     "单程传播延迟为 72,000 ÷ 300,000 = 0.24 s，即 240 ms。若返回路径等长，往返至少 480 ms，还未算处理和排队时间。"),
    ("Two rooftop microwave dishes face each other but a hill blocks the path. Why might buying a higher-bandwidth link alone fail?",
     "地面定向微波通常需要视距传播（line of sight）。山丘遮挡仍会削弱信号。可抬高天线或增设中继站，让每段路径保持畅通。"),
)


_topic("as-02-06", "以太网与冲突处理",
    ("In shared half-duplex Ethernet, what does the carrier-sense step of CSMA/CD do?",
     "发送站先侦听共享介质（carrier sense）。若检测到其他站正在发送，就等待。介质空闲并满足规定的间隔后才开始发送。"),
    ("On a shared Ethernet cable, two stations both sense an idle line and transmit. Why can a collision still occur?",
     "信号传播需要时间（propagation delay）。一个站已经开始发送，但其信号还没到达另一站，两站的信号就可能在共享介质上重叠。"),
    ("In shared half-duplex Ethernet, trace the actions of a station from detecting a collision to retrying the frame.",
     "检测到冲突后，停止正常帧的发送并发出冲突强化信号（jam signal）。随机退避（backoff）一段时间，再次侦听介质，空闲后重发。随机等待可降低再次相撞的概率。"),
    ("Two devices use a dedicated full-duplex Ethernet link. Should they still run CSMA/CD on this link?",
     "不需要。全双工（full-duplex）链路允许双方同时收发，不争用同一条半双工传输通道，因此无需用 CSMA/CD 处理冲突。"),
)


_topic("as-02-07", "IP 地址与子网",
    ("How many bits are in an IPv4 address and an IPv6 address? Why does this matter?",
     "IPv4 地址有 32 位，IPv6 地址有 128 位。每多一位，可能的位组合数翻倍，因此 IPv6 的理论地址空间从 2³² 扩大到 2¹²⁸。"),
    ("A home router gives a phone 192.168.4.23. Is this address public? What can the router do when the phone accesses an IPv4 website?",
     "这是私有地址（private IP）。路由器可使用网络地址转换（NAT）将外发包的源地址换成公网地址，并记录映射，以便把响应送回手机。"),
    ("Do 192.168.6.70 and 192.168.6.120 share a /26 subnet? Give the network address.",
     "同一子网，网络地址是 192.168.6.64。/26 的掩码为 255.255.255.192。末字节分别做 70 AND 192 和 120 AND 192，结果都是 64。"),
    ("A student assigns 10.2.1.95 to a host on 10.2.1.64/27. Identify the mistake and give the usable host range.",
     "该子网占 32 个地址，从 10.2.1.64 到 10.2.1.95。末尾的 .95 是广播地址，.64 是网络地址，可分配给普通主机的是 10.2.1.65 至 10.2.1.94。"),
)


_topic("as-02-08", "云计算",
    ("What makes a cloud private? Must its servers be in the organisation's own building?",
     "私有云（private cloud）的资源专供一个机构使用。硬件可以由机构自行托管，也可以由第三方在异地代管。判断依据是使用范围。"),
    ("An animation studio needs 80 extra processors for two days each year. Why might a public cloud suit this workload?",
     "公有云（public cloud）可按需扩容，渲染结束后释放资源，按实际使用付费。工作室可以避免购买一年中大部分时间都闲置的设备。"),
    ("A cloud job runs 12 instances for 5 hours at $0.40 per instance-hour. Add an $8 data transfer charge. What is the total?",
     "共 $32。先算 12 × 5 = 60 个实例小时，计算费用为 60 × $0.40 = $24，再加 $8 的数据传输费。"),
    ("A file is synchronised to the cloud. Why can deleting the local copy still cause data loss? Suggest a recovery feature.",
     "同步（synchronisation）可能把删除动作也同步到云端。可使用版本历史（version history）或保留独立的定期备份，使旧版本仍可恢复。"),
)


_topic("as-02-09", "互联网与网页访问",
    ("How is the World Wide Web related to the internet? Name a different internet service.",
     "互联网是由多个网络互连而成的基础设施。万维网（WWW）是在其上通过 HTTP 或 HTTPS 访问网页与相关资源的服务。电子邮件也是互联网服务。"),
    ("A browser requests /notes/logic.html from learn.example.org over HTTPS. Which part goes to DNS and which goes in the HTTP request path?",
     "DNS 解析主机名 learn.example.org。HTTP 请求的路径是 /notes/logic.html，供服务器定位资源。HTTPS 指定使用受保护的连接。"),
    ("With no cached address or page, trace how a browser finds a web server and displays an HTTPS page.",
     "浏览器通过 DNS 查询主机名对应的 IP 地址，与服务器建立安全连接，再发送 HTTP 请求。服务器返回 HTML，浏览器解析文档、获取所需资源并渲染页面。"),
    ("A web server changes IP address. Does the domain name have to change too? Explain why some visitors may still reach the old server.",
     "域名可以不变，更新相应的 DNS 地址记录即可。部分解析器仍可能使用已缓存的旧记录，直到其生存时间（TTL）到期后重新查询。"),
)


# 3 · Hardware
_topic("as-03-01", "嵌入式系统",
    ("What makes a computer an embedded system?",
     "嵌入式系统（embedded system）是较大设备的一部分，负责一项或一组特定任务。例如，洗衣机内的控制器按洗涤程序调节电机和水阀。"),
    ("A small battery-powered toy plays a sound when squeezed. Why use a microcontroller instead of a desktop processor and separate boards?",
     "微控制器（microcontroller）在一块芯片上集成处理器、存储器和输入输出接口。所需元件少，体积小，简单任务可用低功耗型号完成。"),
    ("A conveyor moves 2 m/s. A detector is 0.8 m before a diverter. What is the latest response time if the diverter acts instantly?",
     "最迟 0.4 s。物件从检测器到分流器需 0.8 ÷ 2 = 0.4 s。实时系统（real-time system）必须在这段时间内处理输入并发出指令。"),
    ("A camera controller accepts a firmware update. Does that stop it being an embedded system?",
     "不会。固件（firmware）可以更新。只要控制器仍作为相机的一部分执行对焦、曝光等专门任务，就符合嵌入式系统的特征。"),
)


_topic("as-03-02", "传感器与执行器",
    ("What is the difference between a sensor and an actuator? Give one example of each.",
     "传感器（sensor）把物理量转换成可读取的信号，例如光传感器测量亮度。执行器（actuator）把控制信号转换成物理动作，例如电机转动窗帘。"),
    ("A greenhouse opens its roof vent when the air is too hot. Name a suitable input device and a suitable output device.",
     "输入用温度传感器测量空气温度，输出用电机驱动天窗。控制器把测量值与设定温度比较，再决定是否启动电机。"),
    ("An 8-bit ADC maps 0 V to 0 and 5 V to 255 linearly. What code does 3 V give, in denary and binary?",
     "153，即 10011001。模数转换器（ADC）的输出范围是 0 到 255，按题设比例得 3 ÷ 5 × 255 = 153，再拆成 128 + 16 + 8 + 1。"),
    ("A digital sensor already sends a binary reading. A relay driver accepts an on/off signal. Are separate ADC and DAC stages required?",
     "两者都不需要。传感器已输出数字量，控制器可直接读取。继电器驱动器接受开关量，控制器也无需用数模转换器（DAC）生成连续电压。"),
)


_topic("as-03-03", "监测、控制与反馈",
    ("What extra action turns a monitoring system into an automatic control system?",
     "监测系统采集和处理读数，可记录或报警。自动控制系统还根据判断发出信号，驱动执行器改变被控过程，例如启动水泵调节水位。"),
    ("One freezer logs temperature and sounds an alarm. Another also starts its compressor when too warm. Classify each system.",
     "第一套只监测（monitoring），报警后要靠人干预。第二套还执行自动控制（control），启动压缩机会直接降低温度。"),
    ("A heater starts off. It turns on below 18°C and off above 21°C, otherwise keeping its state. Trace readings 17, 19, 22, 20°C.",
     "依次为开、开、关、关。17°C 触发开启，19°C 保持。22°C 触发关闭，20°C 仍保持关闭。两个阈值之间要记住上一次的状态。"),
    ("A timer runs a fan for ten minutes each hour without measuring temperature. Is this closed-loop control? Explain.",
     "这是开环控制。计时器按固定计划运行，没有把风扇作用后的温度送回控制器。闭环控制需要反馈（feedback），根据重新测得的结果调整动作。"),
)


_topic("as-03-04", "主存与只读存储器",
    ("What does volatile mean for main memory, and which normally loses its contents on power loss, RAM or ROM?",
     "易失性（volatile）表示断电后内容丢失。常用的 RAM 需要供电来保持数据，ROM 为非易失性（non-volatile），断电后仍保留内容。"),
    ("A digital scale needs a start-up routine and space for intermediate weight readings. Choose RAM or ROM for each.",
     "启动程序放在 ROM 中，断电后仍可在下次开机时读取。中间读数放在 RAM 中，运行时能反复更新这些临时数据。"),
    ("A device has 64 KiB of RAM. Its working program uses 20 KiB. How many 8-byte samples fit in the remaining RAM with no overhead?",
     "可存 5632 个样本。剩余空间为 (64 − 20) × 1024 = 45,056 字节。每个样本 8 字节，45,056 ÷ 8 = 5632。"),
    ("A user installed a game on an SSD. Why might the unsaved score disappear after a power cut even though the game is still installed?",
     "程序文件保存在非易失性的 SSD 上。当前分数若只存在易失性的 RAM 中，断电就会丢失。要保留进度，须将它写入非易失性存储器。"),
)


_topic("as-03-05", "静态与动态内存",
    ("Why does DRAM need regular refresh while powered SRAM does not?",
     "DRAM 用电容上的电荷表示位，电荷会逐渐泄漏，必须定期刷新（refresh）。SRAM 用双稳态电路保存位，只要持续供电就能维持状态。"),
    ("Choose SRAM or DRAM for a small CPU cache and for large main memory. Justify both choices.",
     "缓存采用 SRAM，访问延迟低，适合处理器频繁读写。主存通常采用 DRAM，存储密度较高、每位成本较低，适合提供大容量。"),
    ("An SRAM access takes 2 ns and a DRAM access takes 50 ns. How much time is saved over 100 sequential, non-overlapping reads?",
     "共节省 4800 ns，即 4.8 μs。每次省 50 − 2 = 48 ns，100 次读取互不重叠，总差值为 48 × 100 ns。"),
    ("Does 'static' in SRAM mean it can hold data with the power switched off? Explain.",
     "不能。静态表示有电时无需周期性刷新，数据靠持续供电的电路维持。SRAM 和 DRAM 都是易失性存储器。"),
)


_topic("as-03-06", "辅助存储与介质",
    ("How do a magnetic hard disk, a solid-state drive and an optical disc represent stored data differently?",
     "HDD 用磁性区域的磁化状态存储数据。SSD 用闪存单元保存电荷。光盘通过激光读取介质表面或记录层引起的反射光变化。"),
    ("A portable recorder is moved while recording. Why might an SSD suit it better than an HDD, and what is one trade-off?",
     "SSD 没有旋转盘片和移动磁头，更耐震且运行安静。相同容量下，SSD 的单位存储成本可能更高。"),
    ("A recorder produces 12 MiB each second. Can a 32 GiB card hold 45 minutes? Ignore formatting and metadata.",
     "可以。45 分钟需要 12 × 45 × 60 = 32,400 MiB。32 GiB 等于 32,768 MiB，因此还剩 368 MiB。"),
    ("A PC has 16 GiB of RAM and 1 TiB of SSD storage. Does adding a second SSD double the physical RAM available to programs?",
     "不会。SSD 属于辅助存储（secondary storage）。增加 SSD 容量可以存放更多文件，物理 RAM 仍为 16 GiB。用磁盘作虚拟内存也不会增加物理 RAM。"),
)


_topic("as-03-07", "输入与输出设备",
    ("Why is a touch screen classified as both an input device and an output device?",
     "显示面板把菜单和图像呈现给用户，属于输出。触摸层检测按压或触摸位置，把坐标传给系统，属于输入。"),
    ("A kiosk must respond to a plain plastic stylus. Why might a resistive screen work where a standard capacitive screen fails?",
     "电阻式触摸屏（resistive screen）靠压力使两层导电材料接触。普通塑料笔能施压，但通常无法像手指那样使电容式触摸屏产生可检测的电容变化。"),
    ("A resistive touch screen is pressed. How does the device obtain both coordinates from the contact point?",
     "按压使两层导电膜接触。控制器先沿一个轴施加电压梯度，测得接触点电压并换算坐标。再沿另一轴重复测量，得到另一坐标。"),
    ("A student says a barcode scanner reads the current selling price from every product barcode. What usually happens in a shop?",
     "普通商品条码通常编码商品标识符。扫描器检测条纹的反射光差异并解码标识符，收银系统再用它查询数据库里的当前价格。"),
)


_topic("as-03-08", "设备缓冲区",
    ("Why put a buffer between a fast processor and a slower output device?",
     "缓冲区（buffer）暂存待输出数据，吸收双方速度差。处理器可以先写入一批数据，再处理其他任务，外设按自己的速度取走数据。"),
    ("A video player receives data in uneven bursts. How can buffering help it play at a steady rate?",
     "先将一部分数据存入缓冲区，再按固定速率读取播放。网络短暂变慢时可以消耗预存数据，若缓冲区耗尽则仍会暂停。"),
    ("An empty 24 KiB print buffer receives 10 KiB/s while the printer drains 4 KiB/s from the start. When will it fill?",
     "4 秒后装满。缓冲区每秒净增加 10 − 4 = 6 KiB，故 24 ÷ 6 = 4 s。计算时必须扣除同时送往打印机的数据量。"),
    ("A sender is always faster than a printer. Will doubling the buffer prevent overflow forever? Give a practical remedy.",
     "不能。只要净流入速率为正，有限缓冲区最终都会装满。可在缓冲区满时暂停发送，等打印机取走数据并发出就绪信号后再继续。"),
)


_topic("as-03-09", "逻辑门的功能",
    ("When does a two-input XOR gate output 1? How does that differ from OR?",
     "XOR（异或）在两个输入不同时输出 1。OR（或）只要至少一个输入为 1 就输出 1。输入为 11 时，XOR 输出 0，OR 输出 1。"),
    ("A lamp must be on only when both input switches are off. Which single two-input gate gives that output?",
     "用 NOR（或非门）。输入 00 时，OR 输出 0，再取反得到 1。只要任一输入为 1，NOR 就输出 0。"),
    ("A signal X feeds both inputs of a NAND gate. Find the output for X = 0 and X = 1. Which simpler gate is equivalent?",
     "X = 0 时输出 1，X = 1 时输出 0。因为 X AND X = X，所以 NOT (X AND X) = NOT X，等效于一个非门（NOT）。"),
    ("A student claims NAND and NOR always match because both invert a result. Give one input pair that disproves this.",
     "取 A = 0、B = 1。AND 的结果为 0，所以 NAND = 1。OR 的结果为 1，所以 NOR = 0。一个反例就能推翻该说法。"),
)


_topic("as-03-10", "逻辑电路与表达式",
    ("An OR gate receives A and the inverted value of B. Write the Boolean expression for its output Y.",
     "Y = A OR (NOT B)。先对 B 取反，再把结果与 A 接入 OR 门。括号标明只有 B 经过了非门。"),
    ("An alarm sounds if the system is armed (A) and either the door (D) or the window (W) is open, including both. Write the expression.",
     "Y = A AND (D OR W)。先检查两个开口中是否至少有一个打开，再与布防状态 A 相与。即使 D 和 W 都是 1，也能满足 OR 条件。"),
    ("Build Y = (A XOR B) AND (NOT C) using basic gates including XOR. Give the gate order and evaluate Y for A = 1, B = 0, C = 0.",
     "先算 P = A XOR B = 1，同时算 Q = NOT C = 1。把 P、Q 接入 AND 门，得 Y = 1。共需一个 XOR、一个 NOT 和一个 AND 门。"),
    ("A circuit uses NOT (A AND B) but the design calls for (NOT A) AND B. Find one input pair that exposes the error.",
     "取 A = 0、B = 0。实际输出 NOT (0 AND 0) = 1，要求的输出 (NOT 0) AND 0 = 0。应把非门移到输入 A 的支路上。"),
)


_topic("as-03-11", "真值表推演",
    ("How many rows are needed for a complete truth table with three independent binary inputs and two outputs?",
     "需要 8 行。每个输入有两种取值，共 2³ = 8 种输入组合。增加输出只会增加结果列数，不会增加行数。"),
    ("For inputs AB in the order 00, 01, 10, 11, give the output column of (NOT A) OR B.",
     "输出列为 1 1 0 1。先写 NOT A 列 1 1 0 0，再与 B 列 0 1 0 1 逐行做 OR。只有输入 10 时两项都为 0。"),
    ("For ABC from 000 to 111 in binary order, give the intermediate column P = B XOR C and then Y = A AND P.",
     "P 为 0 1 1 0 0 1 1 0。前四行 A = 0，输出都为 0。后四行 A = 1，输出跟随 P，所以 Y 为 0 0 0 0 0 1 1 0。"),
    ("For Y = (A OR B) XOR C, a table gives Y = 1 for both 110 and 111. Which row is wrong? Show the intermediate result.",
     "错误的是 111。两行的 A OR B 都是 1。110 得 1 XOR 0 = 1，111 应得 1 XOR 1 = 0。"),
)


_topic("as-03-12", "真值表反推与纠错",
    ("In a sum-of-products expression, which product term selects only the row A = 0, B = 1, C = 0?",
     "用 (NOT A) AND B AND (NOT C)。该行取 0 的输入要先取反，取 1 的输入直接使用，这样只有目标行的三项才全为 1。"),
    ("For AB = 00, 01, 10, 11, the outputs are 1, 0, 0, 0. Identify one gate and justify your choice.",
     "NOR 门。仅当两个输入都是 0 时，OR 结果为 0，取反后得到 1。其他三行都有至少一个输入为 1，所以 NOR 输出 0。"),
    ("A truth table outputs 1 only for ABC = 001 and 011. Derive an expression without B and explain why B can be omitted.",
     "Y = (NOT A) AND C。两行都有 A = 0、C = 1，而 B 的两种取值都使输出为 1。其他 A、C 组合的输出恒为 0，因此无需使用 B。"),
    ("A table labelled A XOR B shows 0, 1, 1, 1 for AB = 00, 01, 10, 11. Correct it and name the gate that matches the original table.",
     "把 11 行的输出从 1 改成 0，得到 0 1 1 0。两个输入相同时 XOR 输出 0。原来的 0 1 1 1 对应 OR 门。"),
)


# 4 · Processor fundamentals
_topic("as-04-01", "处理器结构与总线",
    ("What does the stored-program concept mean in a basic Von Neumann computer?",
     "程序指令和数据都用二进制表示，存放在同一主存（IAS）中。处理器从主存取出指令并执行，更换存储的程序就能改变计算机执行的任务。"),
    ("When the CPU writes a value to main memory, which buses carry the destination, value and write signal?",
     "地址总线（address bus）从 CPU 送出目标地址。数据总线（data bus）把要写的值送到主存。控制总线（control bus）传送写信号。"),
    ("A computer has a 20-bit address bus, byte-addressable memory and a 16-bit data bus. What is the maximum addressable memory?",
     "最多 1 MiB。20 位地址能表示 2²⁰ 个地址，每个地址对应一个字节，合计 1,048,576 字节。16 位数据总线决定一次能传输的数据位数。"),
    ("A diagram labels the ALU as the unit decoding instructions and the CU as the unit adding numbers. Correct both labels.",
     "控制单元（CU）负责译码并发出控制信号。算术逻辑单元（ALU）执行加法、比较及逻辑运算。系统时钟为各部件的操作提供时序。"),
)


_topic("as-04-02", "寄存器与主存",
    ("What is held in the MAR and the MDR during a memory transfer?",
     "存储器地址寄存器（MAR）保存要访问的主存地址。存储器数据寄存器（MDR）暂存从该地址读出的内容，或将要写入的数据。"),
    ("An addition produces zero. Which register holds the arithmetic result and which records that it was zero on a simple accumulator CPU?",
     "累加器（ACC）保存运算结果 0。状态寄存器（status register）中的零标志（zero flag）置 1，供后续条件判断使用。"),
    ("Memory location 42 contains 17 and location 17 contains 93. After one direct read of location 42, what are MAR and MDR?",
     "MAR = 42，MDR = 17。处理器只读取了地址 42。若还要取得 93，须把 17 作为地址再进行一次读取。"),
    ("A student stores a loop counter in the PC because it is called a counter. Why could changing this register disrupt execution?",
     "程序计数器（PC）保存下一条待取指令的地址。修改它可能跳过或重复执行指令。循环计数值可保存在合适的工作寄存器或主存单元中。"),
)


_topic("as-04-03", "取指执行与寄存器传送",
    ("In a simple fetch cycle, why is the first register transfer MAR ← PC?",
     "PC 中存有下一条指令的地址。把地址复制到 MAR 后，处理器可经地址总线指定要读的主存位置。此时尚未读出指令本身。"),
    ("A fetched instruction is now in the CIR. Which part of the CPU interprets it, and what happens next?",
     "控制单元（CU）对当前指令寄存器（CIR）中的操作码译码。它按指令要求发出控制信号，可能还要取操作数，再执行指定操作。"),
    ("PC = 120 and M[120] holds LDM #7. Each instruction occupies one address. Trace the fetch in register transfer notation.",
     "MAR ← PC 得 120，MDR ← M[MAR] 读出 LDM #7，CIR ← MDR。取指期间 PC ← PC + 1 得 121。把 7 装入 ACC 是随后的执行步骤。"),
    ("A one-word JMP 80 is at address 12. After fetching it, PC = 13. Must the next fetch be from address 13?",
     "不会。取指时 PC 已递增，但执行无条件跳转时发生 PC ← 80。若没有中断，下一轮从地址 80 取指。"),
)


_topic("as-04-04", "中断与响应",
    ("What is an interrupt, and why is it useful for a slow peripheral?",
     "中断（interrupt）是请求处理器关注某个事件的信号。外设准备好时可以发出中断，等待期间 CPU 可运行其他程序，减少反复轮询（polling）。"),
    ("A printer finishes a job during an arithmetic instruction. In a simple fetch-execute model, when can its enabled interrupt be serviced?",
     "处理器完成当前指令，在这一轮执行结束时检查待处理中断。若中断已启用且优先级允许，就保存现场并转到相应的中断服务程序（ISR）。"),
    ("PC = 204 and ACC = 9 when an interrupt is accepted. The ISR uses ACC and ends with ACC = 0. What must be restored before resuming?",
     "恢复保存的 PC = 204、ACC = 9 以及受影响的状态标志和其他寄存器。这样下一条指令仍从 204 取出，原程序的计算也不会被 ISR 覆盖。"),
    ("A student says every interrupt immediately stops the current ISR. What decides whether a second request can interrupt it?",
     "要检查中断屏蔽设置、优先级和是否允许嵌套。若允许嵌套且新请求优先级更高，处理器可以再保存现场并转去处理。其他可挂起的请求要等待。"),
)


_topic("as-04-05", "处理器性能",
    ("Why can a larger cache improve CPU performance even if the clock frequency stays the same?",
     "缓存（cache）保存近期或经常使用的指令和数据。若增大容量提高了命中率（hit rate），CPU 就能减少访问较慢主存时的等待。"),
    ("Would four cores benefit four independent image conversions or one strictly sequential conversion more? Explain.",
     "四个独立任务更能受益。操作系统可以把任务分配给不同的核并行处理。严格串行的任务中，下一步依赖上一步结果，额外的核难以分担。"),
    ("A 2.4 GHz processor averages 3 cycles per instruction on a program of 400 million instructions. Estimate execution time.",
     "约 0.5 s。总周期数为 400,000,000 × 3 = 1,200,000,000。再除以每秒 2,400,000,000 个周期，得到执行时间。"),
    ("A 32-bit data bus is replaced by a 64-bit bus. Will the whole program run twice as fast? Consider a 256-bit aligned transfer.",
     "不一定。若每次都用满总线，传送 256 位数据所需次数从 8 次降到 4 次。但计算、分支和等待设备的时间未必改变，整体速度还受这些因素限制。"),
)


_topic("as-04-06", "外设连接与接口",
    ("What can a typical USB connection supply to a wired mouse as well as carrying its input data?",
     "USB 可通过同一根线给鼠标供电，并把移动和按键数据传回主机。鼠标所需电流须在端口可提供的范围内。"),
    ("A laptop and projector each have HDMI and VGA. Which single cable can carry a digital image and sound to the projector?",
     "选 HDMI。它支持数字视频和音频，投影仪支持音频输入时可用一根线传送两者。VGA 传送模拟视频，声音还需要其他连接。"),
    ("A USB drive sustains 40 MB/s. How long should copying 2.4 GB take, using decimal units and ignoring setup time?",
     "60 s。题中使用十进制单位，2.4 GB = 2400 MB。传输时间为 2400 ÷ 40 = 60 s。两边的 B 均表示字节。"),
    ("A camera outputs digital HDMI but a monitor accepts only analogue VGA. Why might a passive pin adapter fail?",
     "两端的信号类型不同。只改变接线无法把数字视频转换为模拟视频，需要具有数模转换功能、方向为 HDMI 到 VGA 的有源转换器。"),
)


_topic("as-04-07", "汇编器与两遍扫描",
    ("What does an assembler produce, and what happens to a mnemonic such as ADD?",
     "汇编器（assembler）把汇编源程序转换为目标处理器的机器码。它查指令表，将 ADD 等助记符转成对应的二进制操作码，并按格式编码操作数。"),
    ("A program starts with JMP DONE but defines DONE near the end. Why is this a forward reference?",
     "第一次读到跳转时，目标标签 DONE 的地址尚未确定。第一遍扫描继续计算各行地址，把后来遇到的标签及其地址写入符号表（symbol table）。"),
    ("Assembly starts at 40. Three one-word instructions precede the instruction labelled DONE. What entry and jump operand result?",
     "三条指令分别占 40、41、42。第一遍把 DONE 对应到地址 43，第二遍把 JMP DONE 的符号操作数替换为 43，再按指令格式编码。"),
    ("The first pass finds a label twice. Another label used by JMP is never defined. Which errors should a two-pass assembler flag?",
     "建立符号表时可发现重复定义（duplicate label）。第二遍解析跳转目标时若查不到条目，应报告未定义符号（undefined symbol），不能随意填入地址。"),
)


_topic("as-04-08", "指令与寻址方式",
    ("In LDM #18, identify the opcode and operand. Which addressing mode is used and what enters ACC?",
     "操作码（opcode）是 LDM，操作数（operand）是 #18。立即寻址（immediate addressing）直接给出十进制数值，因此 ACC ← 18。"),
    ("M[30] = 44 and M[44] = 7. What values do LDD 30 and LDI 30 load into ACC respectively?",
     "LDD 30 用直接寻址，ACC ← M[30] = 44。LDI 30 用间接寻址，先读出地址 44，再取 M[44]，所以 ACC = 7。"),
    ("Execute LDR #3 then LDX 70. Given M[70] = 20, M[73] = 51 and M[74] = 88, find the effective address and ACC.",
     "LDR #3 令 IX = 3。变址寻址（indexed addressing）先算有效地址 70 + 3 = 73，再读 M[73]，所以 ACC = 51。"),
    ("A relative branch uses the already incremented PC of 105 and an offset of −6. A student jumps to address 6. Correct the target.",
     "目标地址为 99。相对寻址（relative addressing）把带符号的偏移量加到题定的基准 PC 上，故 105 + (−6) = 99。"),
)


_topic("as-04-09", "汇编程序跟踪",
    ("ACC = 25. What are ACC and M[90] immediately after STO 90?",
     "M[90] = 25，ACC 仍为 25。STO 把累加器的内容复制到指定地址，不会清空累加器。"),
    ("A program reads the character A with IN, adds #1, then uses OUT. ASCII A is 65. What is displayed?",
     "显示字符 B。IN 使 ACC = 65，ADD #1 后为 66。OUT 按 ASCII 码输出对应字符，66 对应 B。"),
    ("Trace LDM #3, then repeat DEC ACC, CMP #0, JPN LOOP where LOOP labels DEC ACC. How many jumps are taken and what is the final ACC?",
     "实际跳回 2 次，最终 ACC = 0。每次减 1 后依次得到 2、1、0。JPN 被执行 3 次，前两次比较不相等，跳回循环开头。第三次相等，继续执行下一条指令。"),
    ("M[50] = 7. Trace LDM #12, SUB 50, CMP #5, JPE MATCH. A student subtracts 50 and predicts no jump. What really happens?",
     "发生跳转。SUB 50 从地址 50 取出 7，计算 12 − 7 = 5。CMP #5 判断相等，JPE 因此跳到 MATCH。若要减去常数 50，应写 SUB #50。"),
)


_topic("as-04-10", "移位与按位操作",
    ("For an 8-bit register, what happens to the two end bits during a one-place logical shift left?",
     "最高位被移出，原来最低位的值移到左边相邻位置，最右端补 0。逻辑左移（LSL）在固定宽度内可能丢失高位。"),
    ("Bit 0 is the least significant bit. Which mask tests bit 3 of 10101100, and how can bit 1 be set without changing the other bits?",
     "用 AND B00001000 测试第 3 位，结果 00001000，说明该位为 1。对原值做 OR B00000010 可把第 1 位置 1，得到 10101110，其余位保持不变。"),
    ("An 8-bit ACC holds 10110110. Trace LSL #2 followed by XOR B00001111. Give the intermediate and final bit patterns.",
     "左移两位丢弃最高两位 10，低位补 00，得到 11011000。与 00001111 异或只翻转低四位，最终为 11010111。"),
    ("A student right-shifts 10010101 by two and always writes 00100101. Compare logical, arithmetic and cyclic right shifts.",
     "逻辑右移补 00，结果 00100101。算术右移复制原符号位来补 11，结果 11100101。循环右移把移出的低两位 01 放回高两位，结果 01100101。"),
)
