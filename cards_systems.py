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
     "A LAN covers a small area and one organisation usually manages the equipment. A WAN spans larger areas and often uses leased links to connect LANs."),
    ("A shop links tills to its printer and sends totals to a branch in another city. Classify the two networks.",
     "The tills and printer share a LAN. The link between branches is part of a WAN because it connects networks in different cities."),
    ("Three office LANs use two WAN links, A–B and B–C. If B–C fails, can C still use its own local printer and send files to A?",
     "C can still print locally. It cannot send files to A because the failed link breaks its only route, C → B → A."),
    ("A single building has 600 wireless devices. Does the number of devices or the use of Wi-Fi make this a WAN?",
     "No. A network in one building under one organisation can be a wireless LAN (WLAN). Wi-Fi uses radio waves. Device count alone tells you little about coverage."),
)


_topic("as-02-02", "网络架构与客户端",
    ("How do computers share files in a peer-to-peer network?",
     "Each peer can request files from another computer or supply its own shared files directly. No dedicated file server is needed."),
    ("A lab needs one set of user permissions and one nightly backup for all project files. Which model fits and why?",
     "Client–server. Store the projects on a file server so an administrator can manage permissions and back up all files centrally."),
    ("A thin client displays a spreadsheet running on a server. Trace what happens when the user edits a cell.",
     "The thin client sends the edit to the server. The server runs the spreadsheet, recalculates the values and sends the updated display back."),
    ("A laptop downloads files from a server but edits them locally while offline. Must it be a thin client?",
     "No. Processing files locally is typical of a thick client. Using a server for storage alone does not make a device a thin client."),
)


_topic("as-02-03", "网络拓扑与传输",
    ("On a bus network, how does a workstation decide whether to accept a unicast frame?",
     "The signal travels along the shared backbone. Each network interface checks the destination MAC address. The matching interface accepts the frame and others normally discard it."),
    ("A classroom needs one faulty workstation cable to affect only that station. Which topology fits, and what failure could affect everyone?",
     "Use a star. Each workstation has its own cable to the central switch. A broken cable affects one station, but a failed switch can disconnect them all."),
    ("How many bidirectional links connect six nodes in a full mesh? How many more are needed for a seventh node?",
     "15 links. Six nodes each connect to five others, counting every link twice, so 6 × 5 ÷ 2 = 15. A seventh node needs six additional links."),
    ("Two star networks have a single link between their switches. Does this hybrid design provide a backup route between rooms?",
     "No. All traffic between rooms uses the same link. If it fails, each star may still work locally but the rooms cannot communicate."),
)


_topic("as-02-04", "网络硬件",
    ("Which address does a switch use to forward a known unicast frame, and how does it learn its forwarding table?",
     "It looks up the destination MAC address to choose the output port. It learns entries by recording each incoming frame’s source MAC address and input port."),
    ("A school wants tablets to join its existing wired LAN by radio. What hardware is needed at the tablet and on the LAN?",
     "A wireless network interface card (WNIC) on each tablet and a wireless access point (WAP) connected to the LAN. The WAP forwards frames between wireless and wired devices."),
    ("A PC sends a packet off its subnet. Which device receives the first local frame, and how does that device choose the next hop?",
     "The PC sends the frame to its default gateway using the router’s MAC address. The router looks up the packet’s destination IP address in its routing table to choose the next hop or interface."),
    ("A repeater is installed to stop local traffic crossing between two LAN segments. Why will it fail, and which device can filter the frames?",
     "A repeater regenerates signals without checking destinations. A bridge checks MAC addresses and filters out frames that can stay on their own segment."),
)


_topic("as-02-05", "有线与无线传输",
    ("What carries data through copper cable, optical fibre and Wi-Fi respectively?",
     "Copper carries electrical signals. Optical fibre carries light pulses. Wi-Fi uses radio waves."),
    ("Two buildings need a high-capacity link near motors that cause electrical interference. Choose a cable and give one trade-off.",
     "Use optical fibre. It supports high bandwidth and electrical interference does not affect its light pulses. Specialist splicing equipment and skills can make installation costly."),
    ("A radio signal travels 72,000 km via a satellite at 300,000 km/s. Find the one-way propagation delay and the minimum round trip.",
     "One way takes 72,000 ÷ 300,000 = 0.24 s, or 240 ms. An equal return path gives at least 480 ms in total, before processing or queuing delays."),
    ("Two rooftop microwave dishes face each other but a hill blocks the path. Why might buying a higher-bandwidth link alone fail?",
     "Directional microwave links usually need line of sight. Extra bandwidth cannot remove the obstruction. Raise the dishes or add a relay station to give each link a clear path."),
)


_topic("as-02-06", "以太网与冲突处理",
    ("In shared half-duplex Ethernet, what does the carrier-sense step of CSMA/CD do?",
     "A station listens for another transmission. If the medium is busy, it waits. It can transmit once the medium is idle and the required gap has elapsed."),
    ("On a shared Ethernet cable, two stations both sense an idle line and transmit. Why can a collision still occur?",
     "Propagation takes time. One station may start before the other station’s signal reaches it, so the signals can overlap on the shared cable."),
    ("In shared half-duplex Ethernet, trace the actions of a station from detecting a collision to retrying the frame.",
     "Stop sending the frame and send a jam signal. Wait for a random backoff period, sense the medium again and retry when idle. Random delays reduce repeated collisions."),
    ("Two devices use a dedicated full-duplex Ethernet link. Should they still run CSMA/CD on this link?",
     "No. Full duplex lets both devices send and receive simultaneously, so they do not compete for one shared transmission channel."),
)


_topic("as-02-07", "IP 地址与子网",
    ("How many bits are in an IPv4 address and an IPv6 address? Why does this matter?",
     "IPv4 uses 32 bits and IPv6 uses 128 bits. Each extra bit doubles the number of combinations, so the theoretical address space grows from 2³² to 2¹²⁸."),
    ("A home router gives a phone 192.168.4.23. Is this address public? What can the router do when the phone accesses an IPv4 website?",
     "No. It is a private address. Network address translation (NAT) can replace the outgoing source address with a public one and track the mapping to route replies back to the phone."),
    ("Do 192.168.6.70 and 192.168.6.120 share a /26 subnet? Give the network address.",
     "Yes, the network address is 192.168.6.64. The /26 mask is 255.255.255.192. Both 70 AND 192 and 120 AND 192 give 64."),
    ("A student assigns 10.2.1.95 to a host on 10.2.1.64/27. Identify the mistake and give the usable host range.",
     "The /27 subnet spans 10.2.1.64 to 10.2.1.95. The first is the network address and the last is the broadcast address. Hosts use 10.2.1.65 to 10.2.1.94."),
)


_topic("as-02-08", "云计算",
    ("What makes a cloud private? Must its servers be in the organisation's own building?",
     "A private cloud provides resources exclusively to one organisation. It can run on the organisation’s premises or be hosted off site by a third party."),
    ("An animation studio needs 80 extra processors for two days each year. Why might a public cloud suit this workload?",
     "The studio can add processing power on demand, release it after rendering and pay only for use. Buying processors would leave them idle most of the year."),
    ("A cloud job runs 12 instances for 5 hours at $0.40 per instance-hour. Add an $8 data transfer charge. What is the total?",
     "$32. The job uses 12 × 5 = 60 instance-hours. Compute costs 60 × $0.40 = $24. Add the $8 transfer charge."),
    ("A file is synchronised to the cloud. Why can deleting the local copy still cause data loss? Suggest a recovery feature.",
     "Synchronisation can also copy the deletion to the cloud. Version history or a separate regular backup allows recovery of an earlier copy."),
)


_topic("as-02-09", "互联网与网页访问",
    ("How is the World Wide Web related to the internet? Name a different internet service.",
     "The internet connects networks. The Web is a service that uses HTTP or HTTPS to access pages and other resources over it. Email is another internet service."),
    ("A browser requests /notes/logic.html from learn.example.org over HTTPS. Which part goes to DNS and which goes in the HTTP request path?",
     "DNS resolves learn.example.org. The HTTP request carries the path /notes/logic.html so the server can locate the resource. HTTPS secures the connection."),
    ("With no cached address or page, trace how a browser finds a web server and displays an HTTPS page.",
     "The browser uses DNS to find the IP address, establishes a secure connection and sends an HTTP request. It parses the returned HTML, fetches resources and renders the page."),
    ("A web server changes IP address. Does the domain name have to change too? Explain why some visitors may still reach the old server.",
     "No. Update the DNS address record. Some resolvers may keep using a cached address until its time to live (TTL) expires."),
)


# 3 · Hardware
_topic("as-03-01", "嵌入式系统",
    ("What makes a computer an embedded system?",
     "It forms part of a larger device and performs specific tasks. For example, a washing machine controller operates the motor and water valves during a cycle."),
    ("A small battery-powered toy plays a sound when squeezed. Why use a microcontroller instead of a desktop processor and separate boards?",
     "A microcontroller combines processing, memory and input/output on one chip. Fewer components save space and a low-power model can run this simple task on batteries."),
    ("A conveyor moves 2 m/s. A detector is 0.8 m before a diverter. What is the latest response time if the diverter acts instantly?",
     "0.4 s. The object takes 0.8 ÷ 2 = 0.4 s to reach the diverter. A real-time system must process the reading and issue its command by that deadline."),
    ("A camera controller accepts a firmware update. Does that stop it being an embedded system?",
     "No. Firmware can change while the controller still performs dedicated functions such as focusing and setting the exposure inside the camera."),
)


_topic("as-03-02", "传感器与执行器",
    ("What is the difference between a sensor and an actuator? Give one example of each.",
     "A light sensor converts light intensity to an electrical signal. An actuator converts a control signal into a physical action, as when a motor moves a blind."),
    ("A greenhouse opens its roof vent when the air is too hot. Name a suitable input device and a suitable output device.",
     "A temperature sensor measures the air temperature. The controller compares it with a set point and can switch on a motor to open the vent."),
    ("An 8-bit ADC maps 0 V to 0 and 5 V to 255 linearly. What code does 3 V give, in denary and binary?",
     "153, or 10011001. Scale the voltage using 3 ÷ 5 × 255 = 153. The set bits have weights 128, 16, 8 and 1."),
    ("A digital sensor already sends a binary reading. A relay driver accepts an on/off signal. Are separate ADC and DAC stages required?",
     "No. The controller can read the digital input directly and send an on/off output to the relay driver. Neither signal needs conversion."),
)


_topic("as-03-03", "监测、控制与反馈",
    ("What extra action turns a monitoring system into an automatic control system?",
     "It acts on the readings. A monitoring system can log or report changes. An automatic controller also drives an actuator, such as a pump, to change the process."),
    ("One freezer logs temperature and sounds an alarm. Another also starts its compressor when too warm. Classify each system.",
     "The first is a monitoring system that alerts a person to act. The second is an automatic control system that starts the compressor itself."),
    ("A heater starts off. It turns on below 18°C and off above 21°C, otherwise keeping its state. Trace readings 17, 19, 22, 20°C.",
     "On, on, off, off. At 17°C the heater switches on. It stays on at 19°C, switches off at 22°C and stays off at 20°C. Between the thresholds it retains its previous state."),
    ("A timer runs a fan for ten minutes each hour without measuring temperature. Is this closed-loop control? Explain.",
     "It is open-loop control. The timer follows a fixed schedule. Closed-loop control would use feedback from temperature measurements to adjust what the fan does."),
)


_topic("as-03-04", "主存与只读存储器",
    ("What does volatile mean for main memory, and which normally loses its contents on power loss, RAM or ROM?",
     "Volatile memory loses its contents without power. Ordinary RAM is volatile. ROM is non-volatile, so its contents survive power loss."),
    ("A digital scale needs a start-up routine and space for intermediate weight readings. Choose RAM or ROM for each.",
     "Use ROM for the start-up routine so it is available after power loss. Use RAM for temporary readings that change frequently during operation."),
    ("A device has 64 KiB of RAM. Its working program uses 20 KiB. How many 8-byte samples fit in the remaining RAM with no overhead?",
     "5,632 samples. The remaining space is (64 − 20) × 1024 = 45,056 bytes. Divide by eight bytes per sample."),
    ("A user installed a game on an SSD. Why might the unsaved score disappear after a power cut even though the game is still installed?",
     "The game files are on the non-volatile SSD. If the current score exists only in volatile RAM, it is lost on power failure. Save progress to non-volatile storage to keep it."),
)


_topic("as-03-05", "静态与动态内存",
    ("Why does DRAM need regular refresh while powered SRAM does not?",
     "DRAM needs refreshing because charge leaks from its capacitors. SRAM uses bistable circuits that retain their state while powered."),
    ("Choose SRAM or DRAM for a small CPU cache and for large main memory. Justify both choices.",
     "Use SRAM for cache because it has low access latency. Use DRAM for main memory because its higher density and lower cost per bit suit large capacities."),
    ("An SRAM access takes 2 ns and a DRAM access takes 50 ns. How much time is saved over 100 sequential, non-overlapping reads?",
     "4,800 ns, or 4.8 μs. Each read saves 50 − 2 = 48 ns. With no overlap, the saving is 48 × 100 ns."),
    ("Does 'static' in SRAM mean it can hold data with the power switched off? Explain.",
     "No. Static means the circuit holds its state without periodic refresh while powered. Both SRAM and DRAM are volatile."),
)


_topic("as-03-06", "辅助存储与介质",
    ("How do a magnetic hard disk, a solid-state drive and an optical disc represent stored data differently?",
     "A hard disk uses magnetised regions. An SSD stores charge in flash cells. An optical drive detects changes in reflected laser light from the disc’s recording layer."),
    ("A portable recorder is moved while recording. Why might an SSD suit it better than an HDD, and what is one trade-off?",
     "An SSD has no spinning platters or moving heads, so it tolerates shocks better and runs quietly. It may cost more per GiB than an HDD of the same capacity."),
    ("A recorder produces 12 MiB each second. Can a 32 GiB card hold 45 minutes? Ignore formatting and metadata.",
     "Yes. The recording needs 12 × 45 × 60 = 32,400 MiB. The card holds 32 × 1024 = 32,768 MiB, leaving 368 MiB free."),
    ("A PC has 16 GiB of RAM and 1 TiB of SSD storage. Does adding a second SSD double the physical RAM available to programs?",
     "No. An SSD provides secondary storage for files. Even if the OS uses some of it for virtual memory, the computer still has 16 GiB of physical RAM."),
)


_topic("as-03-07", "输入与输出设备",
    ("Why is a touch screen classified as both an input device and an output device?",
     "The display outputs menus and images. The touch sensor detects where the user touches the screen and sends the coordinates to the computer as input."),
    ("A kiosk must respond to a plain plastic stylus. Why might a resistive screen work where a standard capacitive screen fails?",
     "Pressure from the stylus brings two conductive layers into contact. A plain plastic tip usually causes too little change in capacitance for a standard capacitive screen to detect."),
    ("A resistive touch screen is pressed. How does the device obtain both coordinates from the contact point?",
     "The layers touch. The controller applies a voltage gradient along one axis and converts the contact voltage to a coordinate. It repeats the process along the other axis."),
    ("A student says a barcode scanner reads the current selling price from every product barcode. What usually happens in a shop?",
     "The scanner detects differences in reflected light and decodes a product identifier. The till uses this identifier to look up the current price in a database."),
)


_topic("as-03-08", "设备缓冲区",
    ("Why put a buffer between a fast processor and a slower output device?",
     "A buffer temporarily holds output data. The processor can write a block of data and continue with other tasks while the device takes data at its own rate."),
    ("A video player receives data in uneven bursts. How can buffering help it play at a steady rate?",
     "The player stores some data before playback, then reads it at a steady rate. It can use this reserve during a brief slowdown. Playback may pause if the buffer empties."),
    ("An empty 24 KiB print buffer receives 10 KiB/s while the printer drains 4 KiB/s from the start. When will it fill?",
     "The buffer fills in 4 seconds. As the printer is already taking data, the net rate is 10 − 4 = 6 KiB/s. The time is 24 ÷ 6 = 4 s."),
    ("A sender is always faster than a printer. Will doubling the buffer prevent overflow forever? Give a practical remedy.",
     "No. A steady net inflow will eventually fill any finite buffer. Pause transmission when the buffer is full and resume when the printer signals that space is available."),
)


_topic("as-03-09", "逻辑门的功能",
    ("When does a two-input XOR gate output 1? How does that differ from OR?",
     "XOR outputs 1 when the inputs differ. OR outputs 1 when at least one input is 1. For inputs 11, XOR outputs 0 and OR outputs 1."),
    ("A lamp must be on only when both input switches are off. Which single two-input gate gives that output?",
     "Use a NOR gate. It inverts the OR result, so the output is 1 for 00 and 0 whenever either or both inputs are 1."),
    ("A signal X feeds both inputs of a NAND gate. Find the output for X = 0 and X = 1. Which simpler gate is equivalent?",
     "The output is 1 for X = 0 and 0 for X = 1. Since X AND X = X, the expression NOT (X AND X) reduces to NOT X. This is a NOT gate."),
    ("A student claims NAND and NOR always match because both invert a result. Give one input pair that disproves this.",
     "Take A = 0 and B = 1. AND gives 0, so NAND gives 1. OR gives 1, so NOR gives 0. This single case disproves the claim."),
)


_topic("as-03-10", "逻辑电路与表达式",
    ("An OR gate receives A and the inverted value of B. Write the Boolean expression for its output Y.",
     "Y = A OR (NOT B). Pass B through a NOT gate, then feed its output and A into the OR gate."),
    ("An alarm sounds if the system is armed (A) and either the door (D) or the window (W) is open, including both. Write the expression.",
     "Y = A AND (D OR W). The OR gate gives 1 if the door, the window or both are open. The AND gate also requires the system to be armed."),
    ("Build Y = (A XOR B) AND (NOT C) using basic gates including XOR. Give the gate order and evaluate Y for A = 1, B = 0, C = 0.",
     "Use an XOR gate for P = A XOR B = 1 and a NOT gate for Q = NOT C = 1. Feed P and Q into an AND gate to obtain Y = 1."),
    ("A circuit uses NOT (A AND B) but the design calls for (NOT A) AND B. Find one input pair that exposes the error.",
     "Take A = 0 and B = 0. The circuit gives NOT (0 AND 0) = 1. The required output is (NOT 0) AND 0 = 0. Move the NOT gate to input A."),
)


_topic("as-03-11", "真值表推演",
    ("How many rows are needed for a complete truth table with three independent binary inputs and two outputs?",
     "Eight rows. Each input has two possible values, giving 2³ = 8 combinations. A second output needs another column, with the same eight rows."),
    ("For inputs AB in the order 00, 01, 10, 11, give the output column of (NOT A) OR B.",
     "The output is 1 1 0 1. Apply OR to the columns NOT A (1 1 0 0) and B (0 1 0 1) row by row. Both terms are 0 only for input 10."),
    ("For ABC from 000 to 111 in binary order, give the intermediate column P = B XOR C and then Y = A AND P.",
     "P = 0 1 1 0 0 1 1 0. For the first four rows A = 0, so Y = 0. For the last four rows A = 1, so Y follows P. Hence Y = 0 0 0 0 0 1 1 0."),
    ("For Y = (A OR B) XOR C, a table gives Y = 1 for both 110 and 111. Which row is wrong? Show the intermediate result.",
     "Row 111 is wrong. A OR B = 1 in both rows. For 110, Y = 1 XOR 0 = 1. For 111, Y = 1 XOR 1 = 0."),
)


_topic("as-03-12", "真值表反推与纠错",
    ("In a sum-of-products expression, which product term selects only the row A = 0, B = 1, C = 0?",
     "Use (NOT A) AND B AND (NOT C). Invert the inputs that are 0 in the target row and keep B unchanged. All three terms are 1 only in that row."),
    ("For AB = 00, 01, 10, 11, the outputs are 1, 0, 0, 0. Identify one gate and justify your choice.",
     "A NOR gate. OR gives 0 only for 00, so its inverse gives 1 only for 00. In each of the other three rows, at least one input is 1 and NOR gives 0."),
    ("A truth table outputs 1 only for ABC = 001 and 011. Derive an expression without B and explain why B can be omitted.",
     "Y = (NOT A) AND C. Both rows have A = 0 and C = 1, and both values of B give 1. All other combinations of A and C give 0 regardless of B."),
    ("A table labelled A XOR B shows 0, 1, 1, 1 for AB = 00, 01, 10, 11. Correct it and name the gate that matches the original table.",
     "Change the output for 11 to 0. The XOR column is 0 1 1 0 because equal inputs give 0. The original column, 0 1 1 1, describes OR."),
)


# 4 · Processor fundamentals
_topic("as-04-01", "处理器结构与总线",
    ("What does the stored-program concept mean in a basic Von Neumann computer?",
     "Instructions and data are stored in binary in the same main memory. The processor fetches and executes the stored instructions. Loading a different program changes the task."),
    ("When the CPU writes a value to main memory, which buses carry the destination, value and write signal?",
     "The address bus carries the destination address from the CPU. The data bus carries the value to memory. The control bus carries the write signal."),
    ("A computer has a 20-bit address bus, byte-addressable memory and a 16-bit data bus. What is the maximum addressable memory?",
     "The maximum is 1 MiB. There are 2²⁰ addresses, each for one byte, giving 1,048,576 bytes. The 16-bit data bus determines how many bits can be transferred at once."),
    ("A diagram labels the ALU as the unit decoding instructions and the CU as the unit adding numbers. Correct both labels.",
     "The control unit (CU) decodes instructions and sends control signals. The arithmetic logic unit (ALU) performs arithmetic, comparisons and logical operations."),
)


_topic("as-04-02", "寄存器与主存",
    ("What is held in the MAR and the MDR during a memory transfer?",
     "The memory address register (MAR) holds the address being accessed. The memory data register (MDR) temporarily holds the data being read or written."),
    ("An addition produces zero. Which register holds the arithmetic result and which records that it was zero on a simple accumulator CPU?",
     "The accumulator (ACC) holds the result, 0. The processor sets the zero flag in the status register to 1 so a later instruction can test it."),
    ("Memory location 42 contains 17 and location 17 contains 93. After one direct read of location 42, what are MAR and MDR?",
     "MAR = 42 and MDR = 17. The CPU has read location 42 once. To obtain 93 it would need a second read, using 17 as the address."),
    ("A student stores a loop counter in the PC because it is called a counter. Why could changing this register disrupt execution?",
     "The program counter (PC) holds the address of the next instruction to fetch. Changing it may skip or repeat instructions. Store the loop count in a working register or memory."),
)


_topic("as-04-03", "取指执行与寄存器传送",
    ("In a simple fetch cycle, why is the first register transfer MAR ← PC?",
     "The PC holds the address of the next instruction. Copying it to the MAR lets the CPU put that address on the address bus. The instruction itself has yet to be read."),
    ("A fetched instruction is now in the CIR. Which part of the CPU interprets it, and what happens next?",
     "The control unit decodes the opcode in the current instruction register (CIR). It sends control signals to fetch any operands needed and carry out the operation."),
    ("PC = 120 and M[120] holds LDM #7. Each instruction occupies one address. Trace the fetch in register transfer notation.",
     "MAR ← PC (120), MDR ← M[MAR] (LDM #7), CIR ← MDR. During the fetch, PC ← PC + 1 (121). Loading 7 into the ACC takes place during execution."),
    ("A one-word JMP 80 is at address 12. After fetching it, PC = 13. Must the next fetch be from address 13?",
     "No. Fetching the instruction increments the PC to 13. Executing JMP 80 sets PC ← 80. Unless an interrupt intervenes, the next fetch is from address 80."),
)


_topic("as-04-04", "中断与响应",
    ("What is an interrupt, and why is it useful for a slow peripheral?",
     "An interrupt is a signal requesting the processor's attention. A peripheral can interrupt when ready, allowing the CPU to do other work instead of repeatedly polling it."),
    ("A printer finishes a job during an arithmetic instruction. In a simple fetch-execute model, when can its enabled interrupt be serviced?",
     "The CPU finishes the current instruction and checks for pending interrupts. If priority permits, it saves the current state and starts the printer's interrupt service routine (ISR)."),
    ("PC = 204 and ACC = 9 when an interrupt is accepted. The ISR uses ACC and ends with ACC = 0. What must be restored before resuming?",
     "Restore PC = 204, ACC = 9 and any affected flags and registers. The program can then fetch its next instruction from address 204 with its original calculation intact."),
    ("A student says every interrupt immediately stops the current ISR. What decides whether a second request can interrupt it?",
     "The interrupt mask, priorities and nesting rules decide. If nesting is enabled, a higher-priority unmasked request may cause the CPU to save the state again and start another ISR."),
)


_topic("as-04-05", "处理器性能",
    ("Why can a larger cache improve CPU performance even if the clock frequency stays the same?",
     "Cache holds recently or frequently used instructions and data. If a larger cache raises the hit rate, the CPU spends less time waiting for slower main memory."),
    ("Would four cores benefit four independent image conversions or one strictly sequential conversion more? Explain.",
     "The four independent conversions benefit more. Each core can work on one image in parallel. In a strictly sequential task, each step depends on the previous result."),
    ("A 2.4 GHz processor averages 3 cycles per instruction on a program of 400 million instructions. Estimate execution time.",
     "About 0.5 s. The program takes 400 million × 3 = 1.2 billion clock cycles. At 2.4 billion cycles per second, the time is 1.2 ÷ 2.4 = 0.5 s."),
    ("A 32-bit data bus is replaced by a 64-bit bus. Will the whole program run twice as fast? Consider a 256-bit aligned transfer.",
     "Not necessarily. Sending 256 bits takes eight full transfers on a 32-bit bus and four on a 64-bit bus. Computation, branching and device waits may take just as long."),
)


_topic("as-04-06", "外设连接与接口",
    ("What can a typical USB connection supply to a wired mouse as well as carrying its input data?",
     "The USB cable can supply power to the mouse and carry movement and button data back to the computer. The mouse must draw no more current than the port can supply."),
    ("A laptop and projector each have HDMI and VGA. Which single cable can carry a digital image and sound to the projector?",
     "Use HDMI. It carries digital video and audio on one cable if the projector accepts audio. VGA carries analogue video and needs a separate connection for sound."),
    ("A USB drive sustains 40 MB/s. How long should copying 2.4 GB take, using decimal units and ignoring setup time?",
     "60 s. In decimal units 2.4 GB = 2400 MB, so the transfer takes 2400 ÷ 40 = 60 s. The capital B in both units stands for bytes."),
    ("A camera outputs digital HDMI but a monitor accepts only analogue VGA. Why might a passive pin adapter fail?",
     "A passive adapter changes the connections but cannot convert digital video to analogue. An active HDMI-to-VGA adapter performs the digital-to-analogue conversion."),
)


_topic("as-04-07", "汇编器与两遍扫描",
    ("What does an assembler produce, and what happens to a mnemonic such as ADD?",
     "An assembler translates assembly language into machine code for the target processor. It looks up the binary opcode for ADD and encodes the operands in the instruction format."),
    ("A program starts with JMP DONE but defines DONE near the end. Why is this a forward reference?",
     "JMP uses DONE before its address is known. During the first pass, the assembler tracks addresses and adds DONE to the symbol table when it reaches the label."),
    ("Assembly starts at 40. Three one-word instructions precede the instruction labelled DONE. What entry and jump operand result?",
     "The three instructions occupy addresses 40, 41 and 42. Pass one records DONE at 43 in the symbol table. Pass two uses 43 as the operand when encoding JMP DONE."),
    ("The first pass finds a label twice. Another label used by JMP is never defined. Which errors should a two-pass assembler flag?",
     "Flag the duplicate label when building the symbol table in pass one. In pass two, report an undefined symbol when the jump target has no entry in the table."),
)


_topic("as-04-08", "指令与寻址方式",
    ("In LDM #18, identify the opcode and operand. Which addressing mode is used and what enters ACC?",
     "The opcode is LDM and the operand is #18. Immediate addressing supplies the value in the instruction itself, so ACC ← 18."),
    ("M[30] = 44 and M[44] = 7. What values do LDD 30 and LDI 30 load into ACC respectively?",
     "LDD 30 uses direct addressing, so ACC ← M[30] = 44. LDI 30 uses indirect addressing. It reads 44 as the address, then loads M[44] = 7 into ACC."),
    ("Execute LDR #3 then LDX 70. Given M[70] = 20, M[73] = 51 and M[74] = 88, find the effective address and ACC.",
     "LDR #3 sets IX = 3. LDX uses indexed addressing, so the effective address is 70 + 3 = 73. The CPU loads M[73] into ACC, giving 51."),
    ("A relative branch uses the already incremented PC of 105 and an offset of −6. A student jumps to address 6. Correct the target.",
     "The target is address 99. Relative addressing adds the signed offset to the specified PC value, giving 105 + (−6) = 99."),
)


_topic("as-04-09", "汇编程序跟踪",
    ("ACC = 25. What are ACC and M[90] immediately after STO 90?",
     "M[90] = 25 and ACC = 25. STO copies the contents of the accumulator to the specified memory location and leaves the accumulator unchanged."),
    ("A program reads the character A with IN, adds #1, then uses OUT. ASCII A is 65. What is displayed?",
     "The display shows B. IN loads the ASCII code 65 into ACC. ADD #1 makes it 66, and OUT displays the character with ASCII code 66."),
    ("Trace LDM #3, then repeat DEC ACC, CMP #0, JPN LOOP where LOOP labels DEC ACC. How many jumps are taken and what is the final ACC?",
     "Two jumps are taken and ACC ends at 0. After each decrement, ACC holds 2, then 1, then 0. JPN runs three times and jumps only after the two unequal comparisons."),
    ("M[50] = 7. Trace LDM #12, SUB 50, CMP #5, JPE MATCH. A student subtracts 50 and predicts no jump. What really happens?",
     "The jump is taken. SUB 50 reads 7 from address 50, giving 12 − 7 = 5. CMP #5 finds a match, so JPE jumps to MATCH. To subtract the literal value 50, use SUB #50."),
)


_topic("as-04-10", "移位与按位操作",
    ("For an 8-bit register, what happens to the two end bits during a one-place logical shift left?",
     "The most significant bit is discarded. The old least significant bit moves one place left, and a 0 fills the empty position on the right."),
    ("Bit 0 is the least significant bit. Which mask tests bit 3 of 10101100, and how can bit 1 be set without changing the other bits?",
     "AND B00001000 gives 00001000, so bit 3 is set. Apply OR B00000010 to the original value to set bit 1. The result is 10101110, with the other bits unchanged."),
    ("An 8-bit ACC holds 10110110. Trace LSL #2 followed by XOR B00001111. Give the intermediate and final bit patterns.",
     "LSL #2 discards the leading 10 and fills the rightmost positions with 00, giving 11011000. XOR B00001111 flips only the four low bits, giving 11010111."),
    ("A student right-shifts 10010101 by two and always writes 00100101. Compare logical, arithmetic and cyclic right shifts.",
     "A logical shift fills with 00, giving 00100101. An arithmetic shift copies the sign bit, giving 11100101. A cyclic shift moves the low bits 01 to the front, giving 01100101."),
)
