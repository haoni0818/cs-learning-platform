"""Original short Paper 3 questions and recall cards for 9618 chapters 13–15.

Keep each skill and variant in place for saved attempts. The first option
is the answer before shuffling. Each question ends with a hint and working.
"""

TOPICS = [
    dict(
        name="13 · Data representation",
        skills=[
            dict(
                name="User-defined data types",
                items=[
                    (
                        "A lift has one state at a time, either Idle, Rising or Falling. Which type restricts a variable to exactly these three named values?",
                        "An enumerated type",
                        "A set of states",
                        "A string of up to seven characters",
                        "Can the type rule out a misspelling and also rule out choosing two states together?",
                        "An enumeration lists every legal value. A set could contain several states at once, while a string could contain an invalid name.",
                    ),
                    (
                        "A race result must group a runner’s name, race number and finishing time under one variable. Which type lets each named field have its own type?",
                        "A record",
                        "An enumeration",
                        "An array of integers",
                        "Decide whether the parts all have the same type.",
                        "A record can hold a string for the name, an integer for the number and a real for the time. Each field is accessed by name.",
                    ),
                    (
                        "A pass can open several rooms. Adding Room 4 twice must leave exactly one entry for it. Which type enforces this without a duplicate check?",
                        "A set of room numbers",
                        "An array of room numbers",
                        "An enumeration of room names",
                        "The pass needs a collection where membership matters and repetition has no effect.",
                        "A set stores each member once. An array can contain duplicates, while a single enumeration value identifies just one room.",
                    ),
                    (
                        "A linked list stores each task in memory. The Next field must store the address of another task record. Which type fits this field?",
                        "A pointer to a task record",
                        "A complete task record",
                        "A set of task names",
                        "What is the difference between storing a location and storing the contents of that location?",
                        "A pointer holds a memory address. Following it gives access to the next record in its existing location.",
                    ),
                ],
            ),
            dict(
                name="File organisation and access",
                items=[
                    (
                        "A gate appends every ticket scan as it arrives. Ticket numbers are in no particular order. Which file organisation does this describe?",
                        "Serial",
                        "Sequential by ticket number",
                        "Random using a hash of the ticket number",
                        "Which rule determines where the next record is written?",
                        "Serial files keep arrival order. A sequential file organised by ticket number would keep the records in key order.",
                    ),
                    (
                        "A book file is stored in order of book ID. An index gives the exact address of each record. How should the system fetch one known book without a scan?",
                        "Direct access to a sequential file",
                        "Sequential access to a sequential file",
                        "Sequential access to a serial file",
                        "Identify the order on disk first. Then consider how the index changes the search.",
                        "The file is sequential because it is in key order. The index lets the system jump directly to the required record.",
                    ),
                    (
                        "A random file uses key MOD 10 as its home address. Key 27 is already stored. Which new key would cause a collision with 27?",
                        "47",
                        "72",
                        "28",
                        "MOD gives the remainder. Compare the last digits of the keys.",
                        "Both 27 and 47 leave remainder 7 when divided by 10. Two different keys therefore map to address 7.",
                    ),
                    (
                        "Slots run from 0 to 5. If a slot is full, try the next and wrap from 5 to 0. Only 5 and 0 are full. A key hashes to 5. Where does it go?",
                        "Slot 1",
                        "Slot 4",
                        "Slot 0",
                        "Start at the home slot and follow the given direction until you find a free slot.",
                        "Slot 5 is full. The search wraps to 0, which is also full, so the first free location is 1.",
                    ),
                ],
            ),
            dict(
                name="Binary floating point",
                items=[
                    (
                        "A floating-point value has binary mantissa 0.1100 and exponent 001, both in two’s complement. What is its denary value?",
                        "1.5",
                        "0.75",
                        "0.375",
                        "The mantissa gives the fraction. The exponent tells you how many places to move the binary point.",
                        "The mantissa is ½ + ¼ = 0.75. Exponent 001 means +1, so multiply by 2 to get 1.5.",
                    ),
                    (
                        "In two’s complement, a value is 1.1010 × 2² with the binary point after the sign. Which form is normalised and keeps its value?",
                        "1.0100 × 2¹",
                        "1.0100 × 2³",
                        "1.1010 × 2²",
                        "A normalised negative mantissa begins with 10. Compensate for any shift by changing the exponent.",
                        "Shifting left once gives 1.0100, doubling the mantissa. Decrease the exponent by one to preserve the value of −1.5.",
                    ),
                    (
                        "A sensor keeps the same total number of floating-point bits. It moves two bits from the exponent to the mantissa. What changes for normalised values?",
                        "Greater precision and a smaller range",
                        "Greater precision and a larger range",
                        "Lower precision and a larger range",
                        "Which field stores significant bits, and which field sets the scale?",
                        "Extra mantissa bits distinguish more values at a given scale. Fewer exponent bits limit how far the number can be scaled.",
                    ),
                    (
                        "A positive result needs exponent −9 after normalisation. The smallest allowed exponent is −8 and only normalised non-zero values are stored. What has occurred?",
                        "Underflow",
                        "Overflow",
                        "A rounding error in the mantissa only",
                        "Compare the required scale with the smallest available scale.",
                        "The result is too close to zero for this format to represent. Overflow occurs at the opposite end of the magnitude range.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "What is an enumerated type and why use one for a traffic light colour?",
                "An enumerated type is a user-defined, non-composite type with an ordered list of all permitted values. A traffic light colour can be restricted to Red, Amber or Green.",
            ),
            (
                "How do serial and sequential files differ if records arrive with keys 8, 2 and 5?",
                "A serial file keeps arrival order 8, 2, 5. A sequential file in ascending key order stores 2, 5, 8.",
            ),
            (
                "How can you spot a normalised non-zero two’s complement mantissa with the binary point after the sign?",
                "Its first two bits differ. A positive mantissa starts 01 and a negative one starts 10. This avoids wasting bits on repeated sign digits.",
            ),
            (
                "How does a class differ from an object when modelling bank accounts?",
                "A class defines the attributes and methods of an account. Each account object is an instance of that class with its own attribute values. Many objects can be created from one class definition.",
            ),
        ],
    ),
    dict(
        name="14 · Communication and Internet technologies",
        skills=[
            dict(
                name="Application protocols",
                items=[
                    (
                        "A reader marks a message as read on a phone. The laptop should see the same flag and server folders. Which email protocol supports this directly?",
                        "IMAP",
                        "POP3",
                        "SMTP",
                        "The mailbox must keep the status of each message for more than one device.",
                        "IMAP manages a mailbox on the server, including folders and read flags. POP3 mainly retrieves messages, and SMTP sends them.",
                    ),
                    (
                        "A school mail server needs to transfer an outgoing message to another school’s mail server. Which application protocol handles this step?",
                        "SMTP",
                        "IMAP",
                        "HTTP",
                        "Distinguish passing a message between mail servers from reading it in a browser.",
                        "SMTP transfers outgoing mail between servers. A recipient might later use IMAP to access the mailbox.",
                    ),
                    (
                        "A publisher uses a dedicated client to list remote directories and upload files. The server uses separate control and data connections. Which protocol fits?",
                        "FTP",
                        "HTTP",
                        "BitTorrent",
                        "Find the protocol that sends file commands separately from the file contents.",
                        "FTP uses a control connection for commands and a separate data connection for transfers. HTTP uses requests and responses for web resources.",
                    ),
                    (
                        "A game update arrives in pieces from several players. Each player can share completed pieces while downloading the rest. Which protocol is this?",
                        "BitTorrent",
                        "FTP",
                        "POP3",
                        "Look for a protocol in which the receivers also act as suppliers.",
                        "BitTorrent lets peers exchange pieces of a file. One central server does not need to send the entire update to every player.",
                    ),
                ],
            ),
            dict(
                name="The TCP/IP stack",
                items=[
                    (
                        "Two apps on one computer receive data from the Internet. Which layer uses TCP port numbers to deliver data to the right app?",
                        "Transport",
                        "Internet",
                        "Link",
                        "An IP address identifies a host. What distinguishes the applications on that host?",
                        "TCP operates at the transport layer and uses port numbers to distinguish application endpoints on the same host.",
                    ),
                    (
                        "A router examines a packet’s destination IP address to choose its next hop. Which layer of the four-layer TCP/IP stack handles this decision?",
                        "Internet",
                        "Link",
                        "Application",
                        "The decision concerns the route across networks, beyond one local connection.",
                        "The Internet layer handles IP addressing and routing. The link layer then carries a frame over the chosen local connection.",
                    ),
                    (
                        "An IP packet is ready to travel from a laptop to its local router over Ethernet. Which TCP/IP layer places it in a frame for this hop?",
                        "Link",
                        "Transport",
                        "Internet",
                        "Focus on the single Ethernet connection between neighbouring devices.",
                        "The link layer encloses the IP packet in a frame for the local network. Another link can use a different frame on the next hop.",
                    ),
                    (
                        "A browser sends a web request using HTTP over TCP. In what order does the sender pass the request down the four-layer TCP/IP stack?",
                        "Application → Transport → Internet → Link",
                        "Application → Internet → Transport → Link",
                        "Link → Internet → Transport → Application",
                        "Start with the browser’s protocol. TCP adds information before IP does.",
                        "HTTP creates the application request. TCP forms a segment, IP adds addressing, then the link layer sends a frame.",
                    ),
                ],
            ),
            dict(
                name="Circuit and packet switching",
                items=[
                    (
                        "A call reserves a fixed amount of capacity on each link of a route until it ends. What happens during a long silence in this circuit-switched call?",
                        "The capacity stays reserved for the call",
                        "Other users can borrow the whole reserved capacity",
                        "The route is set up again when speech resumes",
                        "Identify the event that releases the reservation.",
                        "A circuit keeps its allocated capacity until the connection ends. Silence can leave some of that capacity idle.",
                    ),
                    (
                        "Many meters send short readings at different times with long gaps between them. Why might packet switching use a shared link efficiently?",
                        "Active meters can use capacity left idle by other meters",
                        "Each meter reserves its own channel during the gaps",
                        "All readings arrive with the same guaranteed delay",
                        "Think about which devices need link capacity at a particular moment.",
                        "Packets from active meters can share the link as needed. A silent meter has no dedicated capacity sitting unused.",
                    ),
                    (
                        "Packets numbered 1, 2 and 3 take different routes. The receiver gets them in order 2, 1, 3. What lets the receiver restore the original message order?",
                        "The sequence numbers",
                        "The destination IP address",
                        "The address of the final router",
                        "Which piece of information varies with the original position of a packet?",
                        "The receiver places each part according to its sequence number. The packets can all share a destination and still arrive out of order.",
                    ),
                    (
                        "A router’s usual outgoing link fails. Its routing table now lists another working route to the same destination. What can it do with the next packet?",
                        "Forward the packet to the new next hop",
                        "Reject it because earlier packets used the old link",
                        "Wait for a reserved circuit to be rebuilt",
                        "The routing table gives the current path for forwarding towards the destination.",
                        "The router uses the destination IP address to find a suitable next hop. Later packets can take a different route from earlier ones.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "Which protocols send email and allow a mailbox to be read on several devices?",
                "SMTP sends email to a mail server and relays it between servers. IMAP lets devices access messages held on the mail server and synchronises changes across devices.",
            ),
            (
                "Name the four layers of the TCP/IP stack from the sender’s application downwards.",
                "Application, Transport, Internet, Link. For a web request these can use HTTP, TCP, IP and Ethernet respectively.",
            ),
            (
                "Why can packets arrive out of order, and how can the original message be reconstructed?",
                "Packets can take different routes and experience different delays. The receiver uses the sequence numbers in the packet headers to put the data back in order.",
            ),
            (
                "Two computers are connected by a working cable. Why do they still need a common protocol?",
                "The computers need shared rules for the format, meaning and order of messages so each knows how to interpret the other’s data.",
            ),
        ],
    ),
    dict(
        name="15 · Hardware and virtual machines",
        skills=[
            dict(
                name="Processor design and pipelining",
                items=[
                    (
                        "A RISC processor uses a load/store design. A counter is in memory. Which sequence adds 1 to the counter and saves the new value in memory?",
                        "Load into a register, add 1 there, then store the result",
                        "Add 1 directly to the counter in memory",
                        "Load into a register and add 1 there with no store",
                        "Which instructions can transfer a value between memory and a register?",
                        "The load copies the value into a register for arithmetic. A store then writes the updated value back to memory.",
                    ),
                    (
                        "A compiler for a load/store processor keeps a loop counter in a register throughout the loop. What is the main benefit?",
                        "Fewer data transfers to and from main memory",
                        "A larger instruction set",
                        "More addressable locations in main memory",
                        "Think about where the processor finds the counter on each pass.",
                        "The processor can read and update the counter in a register instead of loading and storing it on every pass.",
                    ),
                    (
                        "A processor fetches instruction C while decoding B and executing A. With independent instructions, what is the main gain once the pipeline fills?",
                        "More instructions can finish per unit of time",
                        "Each instruction skips the decoding stage",
                        "The clock must run at a higher frequency",
                        "Compare the time between completions with the time taken by one instruction.",
                        "Overlapping stages raises throughput. An individual instruction still goes through its required stages.",
                    ),
                    (
                        "An interrupt handler shares registers with a paused program. What should happen to values the handler will overwrite but the program still needs?",
                        "Save them before use and restore them before resuming",
                        "Clear them before starting the handler",
                        "Copy the handler’s final values into the program",
                        "The interrupted program needs to resume with its previous working data.",
                        "Saving the old register values preserves the interrupted program’s state. Hardware or software can restore them when the handler finishes.",
                    ),
                ],
            ),
            dict(
                name="Parallel processing and virtual machines",
                items=[
                    (
                        "One control unit broadcasts a single instruction to many processing units. Each applies it to a different image pixel at the same time. Which architecture fits?",
                        "SIMD",
                        "MIMD",
                        "SISD",
                        "Count instruction streams separately from data streams.",
                        "There is one instruction stream and many pixel data streams. This is single instruction, multiple data (SIMD).",
                    ),
                    (
                        "Several processors run independent instruction streams on different sets of weather data at the same time. Which architecture describes this?",
                        "MIMD",
                        "MISD",
                        "SIMD",
                        "Do the processors have to follow the same instructions? Do they all receive the same data stream?",
                        "The processors run multiple instruction streams on multiple data streams. MISD would use a single shared data stream.",
                    ),
                    (
                        "A developer needs to test an application on two operating systems at the same time on one physical PC. What can two system virtual machines provide?",
                        "Separate guest operating systems on the same hardware",
                        "A choice of operating system only when the PC starts",
                        "A separate physical processor for every guest",
                        "Each guest sees a computer of its own while the physical resources are shared.",
                        "Each system virtual machine can run its own guest operating system. Both guests can run concurrently on one physical host.",
                    ),
                    (
                        "Two virtual machines need 3 GB of RAM each. Their host has only 5 GB and spends much of its time moving pages to disk. Which change best addresses this?",
                        "Add more physical RAM to the host",
                        "Give both guests larger RAM limits on the same host",
                        "Assign more processor cores to each guest",
                        "Compare the combined memory demand with the physical capacity.",
                        "The guests alone need 6 GB at once. More physical RAM can reduce slow transfers between memory and disk.",
                    ),
                ],
            ),
            dict(
                name="Logic, storage and simplification",
                items=[
                    (
                        "A full adder receives input bits A = 1 and B = 0, with carry-in = 1. What are its sum bit and carry-out?",
                        "Sum 0, carry-out 1",
                        "Sum 1, carry-out 0",
                        "Sum 1, carry-out 1",
                        "Add all three input bits and write the result in two binary digits.",
                        "The inputs add to 2, which is 10 in binary. The low bit is the sum and the high bit is the carry-out.",
                    ),
                    (
                        "An edge-triggered JK flip-flop starts with Q = 1. J and K are both 1 at the next active clock edge. What happens at that edge?",
                        "Q toggles to 0",
                        "Q holds at 1",
                        "Q becomes undefined",
                        "Recall the JK input pair that makes the stored bit change to its opposite.",
                        "With J and K both high, the flip-flop toggles once on the active edge. The stored bit changes from 1 to 0.",
                    ),
                    (
                        "An alarm is on when NOT (DoorOpen OR WindowOpen) is true. Which expression gives the same output for every pair of inputs?",
                        "(NOT DoorOpen) AND (NOT WindowOpen)",
                        "(NOT DoorOpen) OR (NOT WindowOpen)",
                        "DoorOpen AND WindowOpen",
                        "Try a case with one opening closed and the other open. Then try both closed.",
                        "By De Morgan’s law, negating the OR requires both individual inputs to be false. The alarm is on only when both are closed.",
                    ),
                    (
                        "A two-input Karnaugh map has just two 1s, at A = 1, B = 0 and A = 1, B = 1. What is the simplest expression?",
                        "A",
                        "A AND B",
                        "NOT B",
                        "Which input stays constant across the pair of cells?",
                        "Both cells have A = 1 and the pair covers both values of B. The output therefore depends only on A.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "Explain how pipelining increases instruction throughput.",
                "The processor overlaps stages of different instructions. While one instruction executes, the next can be decoded and another fetched. More instructions can be completed per unit time.",
            ),
            (
                "How do SIMD and MIMD use multiple processors?",
                "SIMD processors execute the same instruction on different data simultaneously. In MIMD, processors can execute different instructions on different data simultaneously.",
            ),
            (
                "What extra input does a full adder have compared with a half adder?",
                "A full adder accepts a carry-in from the previous bit position as well as the two input bits. Both types produce a sum bit and a carry-out.",
            ),
            (
                "Compare typical RISC and CISC instruction sets.",
                "RISC has fewer, simpler instructions, usually of fixed length. CISC has a larger set of more complex instructions, often of variable length.",
            ),
        ],
    ),
]
