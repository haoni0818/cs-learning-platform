"""Original feedback and short transfer questions for 9618 chapters 13–15.

Keys are (chapter, skill, variant) in paper_three_a. Match each distractor
by its text so a shuffled choice always gets the corresponding feedback.
"""

FEEDBACK = {
    # User-defined types
    (13, 0, 0): (
        {
            "A set of states":
                "A set could hold Rising and Falling together. The lift can only be in one state at a time.",
            "A string of up to seven characters":
                "A length limit would still allow a misspelling such as Risng. The type must check which names are legal.",
        },
        "A match result must be one of Win, Draw or Loss. Which type would reject the invalid label Tie?",
        "An enumeration",
        "A string of up to five letters",
        "An enumeration allows only the three declared results. A five-letter limit would still allow Tie.",
    ),
    (13, 0, 1): (
        {
            "An enumeration":
                "An enumeration offers a choice among named values. A result must keep all three details together.",
            "An array of integers":
                "An integer element cannot directly hold the runner’s name or a time with a fractional part.",
        },
        "A parcel has a text tracking code and a real mass. Which variable can store both as named fields of different types?",
        "A record",
        "An array of real numbers",
        "Each field in a record can have its own type. The mass and tracking code can stay in their original forms.",
    ),
    (13, 0, 2): (
        {
            "An array of room numbers":
                "Two positions in an array can both hold 4. Adding another entry could give Room 4 two places.",
            "An enumeration of room names":
                "A single enumeration value would pick just one room. The pass can grant access to several.",
        },
        "An empty set of colours receives Red, Blue and Red in that order. How many members does it have?",
        "2",
        "3",
        "The second Red is already a member, so the set contains just Red and Blue.",
    ),
    (13, 0, 3): (
        {
            "A complete task record":
                "A whole record would copy the task’s fields. Next needs a way to reach the existing task.",
            "A set of task names":
                "A collection of names tells you which tasks belong to a group. It gives no memory location for the next task.",
        },
        "P points to a record. Q receives the address stored in P. A field is changed through Q. What will P now show for that field?",
        "The changed value",
        "The original value",
        "Both pointers refer to the same record. Copying an address does not copy the record.",
    ),
    # File organisation and access
    (13, 1, 0): (
        {
            "Sequential by ticket number":
                "A key-ordered file would place ticket 10 before ticket 90 even if 90 arrived first. The gate always appends.",
            "Random using a hash of the ticket number":
                "A hash would calculate a storage location from the ticket number. Here the next scan goes at the end.",
        },
        "A log receives keys 8, 3 and 5. They are appended to an empty serial file. What is the stored order?",
        "8, 3, 5",
        "3, 5, 8",
        "Appending preserves arrival order. Sorting on the key would move 3 to the front.",
    ),
    (13, 1, 1): (
        {
            "Sequential access to a sequential file":
                "The file order is right, but reading each record in turn would waste the exact address in the index.",
            "Sequential access to a serial file":
                "A serial file keeps arrival order. Here the IDs are sorted, and the index lets the system skip earlier books.",
        },
        "Payroll records are stored in employee ID order. A report reads every record from the first to the last. Which access method is used?",
        "Sequential access",
        "Direct access",
        "The report moves through records in order. Having a known key order does not mean the program jumps to a record.",
    ),
    (13, 1, 2): (
        {
            "72":
                "Reversing digits changes the last digit. The remainder for 72 is 2, so it maps to a different slot.",
            "28":
                "The keys are close, but the address of 28 is 8. A collision requires the same address.",
        },
        "A file places each key at key MOD 5. Key 13 is already there. Which key has the same home address?",
        "18",
        "14",
        "Both 13 and 18 leave remainder 3 on division by 5. The remainder for 14 is 4.",
    ),
    (13, 1, 3): (
        {
            "Slot 4":
                "Slot 4 comes before 5. The search always moves forward, including at the end of the table.",
            "Slot 0":
                "Wrapping takes you to 0, but you still have to test whether that slot is free.",
        },
        "Slots 0 to 4 are searched forwards, wrapping to 0. A key starts at 3. Only 3 and 4 are full. Where is the key stored?",
        "Slot 0",
        "Slot 2",
        "Both 3 and 4 are occupied. Moving forward from 4 reaches the empty slot at 0.",
    ),
    # Binary floating point
    (13, 2, 0): (
        {
            "0.75":
                "That is the value of the mantissa alone. Apply the power of two indicated by the exponent.",
            "0.375":
                "That halves the mantissa. The exponent has a leading sign bit of 0 and represents a positive power.",
        },
        "A floating-point number has mantissa 0.1010 in binary and exponent 111 in three-bit two’s complement. What is its denary value?",
        "0.3125",
        "1.25",
        "The mantissa is 0.625. The exponent is −1, so the value is half the mantissa.",
    ),
    (13, 2, 1): (
        {
            "1.0100 × 2³":
                "The left shift already doubles the magnitude of the mantissa. Increasing the exponent would double it again.",
            "1.1010 × 2²":
                "The value is unchanged, but the first two bits are both 1. A normalised negative mantissa starts with 10.",
        },
        "A positive binary mantissa changes from 0.0110 to 0.1100 during normalisation. Its old exponent was +3. Which new exponent preserves the value?",
        "+2",
        "+4",
        "The mantissa doubles. Reducing the exponent by one halves the scale factor to compensate.",
    ),
    (13, 2, 2): (
        {
            "Greater precision and a larger range":
                "The extra mantissa bits improve precision, but fewer bits remain to represent large exponents.",
            "Lower precision and a larger range":
                "That describes moving bits in the opposite direction. There are now more places for the mantissa.",
        },
        "A fixed-width floating-point format gives one more bit to the exponent and one fewer to the mantissa. What happens to the gaps at a fixed exponent?",
        "They become wider",
        "They become narrower",
        "Losing the last mantissa bit removes intermediate values at that scale, doubling the gap.",
    ),
    (13, 2, 3): (
        {
            "Overflow":
                "Overflow concerns a magnitude too large to hold. A very negative exponent makes a positive result tiny.",
            "A rounding error in the mantissa only":
                "Even a perfectly exact mantissa needs a scale factor that the available exponent bits can encode.",
        },
        "A format stores normalised numbers with exponents from −4 to +3. A negative result needs exponent +5. Which problem occurs?",
        "Overflow",
        "Underflow",
        "The magnitude needs a larger exponent than the format allows. The negative sign only sets the direction from zero.",
    ),
    # Application protocols
    (14, 0, 0): (
        {
            "POP3":
                "POP3 can retrieve a copy, but leaving mail on the server does not synchronise folders and read flags.",
            "SMTP":
                "SMTP delivers outgoing mail. The question concerns a change to a message already in the mailbox.",
        },
        "A mail app must move a message into a server folder so another device can see the move. Which protocol should the app use?",
        "IMAP",
        "POP3",
        "IMAP lets the app manage folders on the mail server. Downloading a message alone would not move it there.",
    ),
    (14, 0, 1): (
        {
            "IMAP":
                "IMAP lets a reader manage mail already in a mailbox. This message is still travelling between mail servers.",
            "HTTP":
                "A browser can use HTTP to reach a webmail page. The question starts after the outgoing server has the message.",
        },
        "A phone uses IMAP to read messages. It now submits a reply directly to its outgoing mail server. Which protocol handles the submission?",
        "SMTP",
        "IMAP",
        "Sending the reply is a mail transfer task. Reading the original message used a different service.",
    ),
    (14, 0, 2): (
        {
            "HTTP":
                "HTTP can upload files, but an upload alone does not explain the separate command and data connections.",
            "BitTorrent":
                "BitTorrent peers exchange file pieces. The client here issues directory commands to a particular server.",
        },
        "An FTP client sends a command asking for a remote file. Which connection carries the contents back?",
        "The data connection",
        "The control connection",
        "The command travels on the control connection. The file itself travels on a separate data connection.",
    ),
    (14, 0, 3): (
        {
            "FTP":
                "An FTP client normally gets a file from a server. Here each player can supply parts to other players.",
            "POP3":
                "POP3 retrieves email from a mailbox. It has no mechanism for players to share pieces of an update.",
        },
        "A BitTorrent peer has just verified one piece of a film. It is still missing the rest. Can it upload the verified piece to another peer?",
        "Yes, it can share that piece",
        "Only after the whole film arrives",
        "Each complete, verified piece can be shared while the peer continues downloading other pieces.",
    ),
    # The TCP/IP stack
    (14, 1, 0): (
        {
            "Internet":
                "The Internet layer routes packets to a host. A destination IP alone cannot select an app on that host.",
            "Link":
                "The link layer delivers frames over a local link. It does not use TCP port numbers to select an app.",
        },
        "Two TCP services listen on the same IP address. Which destination field distinguishes the services on that host?",
        "Port number",
        "IP address",
        "The IP address identifies the same host in both cases. The transport layer uses ports to distinguish the services.",
    ),
    (14, 1, 1): (
        {
            "Link":
                "The link layer handles a frame on one link. The router must first decide which link to use.",
            "Application":
                "Application protocols define services such as web requests. A router can direct the packet without reading the web request.",
        },
        "A router has two outgoing networks. Which address does a normal IP routing table look up to choose between them?",
        "Destination IP address",
        "Source MAC address",
        "The destination IP address identifies the target network. The source MAC address describes the sender on the previous link.",
    ),
    (14, 1, 2): (
        {
            "Transport":
                "TCP can create a segment for the application, but this stage already has an IP packet ready for transmission.",
            "Internet":
                "The Internet layer has already supplied the packet. Ethernet still needs a local envelope for the next hop.",
        },
        "A router forwards an IP packet onto another Ethernet network. Which local destination must it put in the new frame?",
        "The next hop’s MAC address",
        "The previous sender’s MAC address",
        "The new frame must reach the next device on the outgoing link. The old sender was on the incoming link.",
    ),
    (14, 1, 3): (
        {
            "Application → Internet → Transport → Link":
                "This places IP before TCP. The sender needs the TCP segment ready before it can put that segment inside an IP packet.",
            "Link → Internet → Transport → Application":
                "That is the receiving direction. The browser begins with the application message and works towards the network.",
        },
        "In the four-layer TCP/IP model, a receiver removes an Ethernet frame’s header and trailer. Which layer next processes the enclosed IP packet?",
        "Internet",
        "Application",
        "The link layer hands the IP packet up to the Internet layer. The application gets its data later.",
    ),
    # Circuit and packet switching
    (14, 2, 0): (
        {
            "Other users can borrow the whole reserved capacity":
                "Even during silence, the call keeps its allocated capacity. Other callers cannot use that share.",
            "The route is set up again when speech resumes":
                "A pause in speech is not a disconnect. The connection stays established until the call ends.",
        },
        "A link supports two fixed circuits. Both are allocated, but one caller is silent. Can the link start a third circuit of the same size?",
        "No, both allocations are in use",
        "Yes, during the silence",
        "A circuit keeps its share of the link throughout the call. Silence does not release an allocation.",
    ),
    (14, 2, 1): (
        {
            "Each meter reserves its own channel during the gaps":
                "Holding a separate channel during a gap would leave capacity idle precisely when another meter could use it.",
            "All readings arrive with the same guaranteed delay":
                "Packets may queue behind other traffic. Delay can vary even when the shared link is used efficiently.",
        },
        "Two sensors share an ordinary packet-switched link. One stops sending. Can the other send packets during that gap?",
        "Yes, if it has data ready",
        "No, it must leave half the link idle",
        "The link can carry packets from whichever sensor has data to send. A silent sensor needs no reserved share.",
    ),
    (14, 2, 2): (
        {
            "The destination IP address":
                "The parts can all have the same destination IP address. That address gives no clue about their relative positions.",
            "The address of the final router":
                "The last router identifies part of a route. Different paths can change the arrival order without changing the intended order.",
        },
        "A download labels chunks 1, 2 and 3. Chunks 3 and 1 arrive first. Which label identifies the gap between those two positions?",
        "2",
        "4",
        "The labels describe original positions. The receiver can place 1 and 3 and leave position 2 open.",
    ),
    (14, 2, 3): (
        {
            "Reject it because earlier packets used the old link":
                "Earlier packets do not commit later packets to the same path. The router can consult its updated table for each packet.",
            "Wait for a reserved circuit to be rebuilt":
                "Waiting for a dedicated path is a circuit-switching assumption. The routing table already offers a working packet route.",
        },
        "A packet network has routes through X and Y. Route X fails and forwarding switches to Y. Must the sender establish a new dedicated circuit first?",
        "No",
        "Yes",
        "The router can send later packets through Y using its forwarding information. Packet forwarding needs no dedicated circuit.",
    ),
    # Processor design and pipelining
    (15, 0, 0): (
        {
            "Add 1 directly to the counter in memory":
                "In this load/store design ADD works on a register. Writing to memory needs a separate operation.",
            "Load into a register and add 1 there with no store":
                "The register now holds the incremented value, but reading the memory location again would still give the old value.",
        },
        "Memory location M holds 6. A load/store CPU loads M into R and doubles R. No store follows. What value is still at M?",
        "6",
        "12",
        "Loading copies the value. Only R changes when the CPU doubles it, so M keeps its original contents.",
    ),
    (15, 0, 1): (
        {
            "A larger instruction set":
                "The compiler chooses how to use the processor’s existing instructions. Keeping a variable in a register adds no new instructions.",
            "More addressable locations in main memory":
                "Moving a counter changes where the program keeps data. It cannot increase the number of addresses the hardware supports.",
        },
        "A loop updates a total 20 times. The total stays in a register and is stored to memory only at the end. How many stores of the total occur?",
        "One",
        "Twenty",
        "The loop performs 20 register updates. Only the final write transfers the total back to memory.",
    ),
    (15, 0, 2): (
        {
            "Each instruction skips the decoding stage":
                "B is being decoded while A executes. Decoding still happens, just alongside a different instruction’s work.",
            "The clock must run at a higher frequency":
                "Overlapping stages can improve the completion rate even if each clock cycle lasts exactly as long as before.",
        },
        "A three-stage pipeline has one instruction in each stage. Each stage takes one cycle and there are no stalls. How often can an instruction finish?",
        "Every cycle",
        "Every three cycles",
        "Each cycle advances all three instructions. Once the pipeline fills, the final stage can finish a different instruction each cycle.",
    ),
    (15, 0, 3): (
        {
            "Clear them before starting the handler":
                "Clearing the registers would destroy values that the paused program still needs when it resumes.",
            "Copy the handler’s final values into the program":
                "The handler’s final values belong to its own calculation. The paused program needs its earlier register contents back.",
        },
        "A running program needs R to stay at 9. An interrupt handler saves R, uses it to hold 4, then restores it. What does the program see when it resumes?",
        "9",
        "4",
        "Restoring the saved register replaces the handler’s temporary value with the value the program was using.",
    ),
    # Parallel processing and virtual machines
    (15, 1, 0): (
        {
            "MIMD":
                "Many processing units do not imply many instruction streams. Here they all obey one broadcast instruction.",
            "SISD":
                "There is one instruction stream, but the units are working on different pixels. That gives several data streams.",
        },
        "One instruction tells eight processing units to halve eight different sound samples at once. Which part of this operation is multiple?",
        "The data streams",
        "The instruction streams",
        "Each unit works on a separate sample. All eight units obey the same instruction.",
    ),
    (15, 1, 1): (
        {
            "MISD":
                "The last two letters SD mean a single data stream. The processors here work on different weather data sets.",
            "SIMD":
                "The first two letters SI mean a single instruction stream. The processors run their own independent sequences.",
        },
        "One processor compresses a photo while another sorts a list of names. They run independent programs. Which architecture describes this work?",
        "MIMD",
        "SIMD",
        "The processors execute different instruction streams on different data streams. Neither has to follow the other’s instructions.",
    ),
    (15, 1, 2): (
        {
            "A choice of operating system only when the PC starts":
                "Choosing one operating system at startup would require a restart to switch. The developer needs both running at once.",
            "A separate physical processor for every guest":
                "A guest can use a virtual CPU that shares host processing time. It does not need its own physical chip.",
        },
        "Two system virtual machines run on one host. Can a developer restart one guest while leaving the other guest running?",
        "Yes",
        "No, both guests must restart",
        "Each guest runs its own operating system. Restarting one guest does not require restarting the host.",
    ),
    (15, 1, 3): (
        {
            "Give both guests larger RAM limits on the same host":
                "Raising the limits changes how much memory each guest may request. The machine still has only 5 GB of physical RAM.",
            "Assign more processor cores to each guest":
                "Extra cores can run more instructions, but they add no space for the pages being moved to disk.",
        },
        "Two virtual machines each need 2 GB of RAM at once. The host OS needs another 1 GB. Ignoring other overheads, how much physical RAM covers all three needs?",
        "5 GB",
        "4 GB",
        "The two guests need 4 GB together. The host also needs 1 GB available at the same time.",
    ),
    # Logic, storage and simplification
    (15, 2, 0): (
        {
            "Sum 1, carry-out 0":
                "That output accounts for only one input bit set to 1. Include the incoming carry as a third input to the addition.",
            "Sum 1, carry-out 1":
                "Both output bits set would represent binary 11, a total of three. Count how many inputs are actually high.",
        },
        "A full adder has A = 1, B = 1 and carry-in = 1. Which two-bit result is correct, with carry-out written first?",
        "11",
        "10",
        "Three ones sum to three. Binary 11 gives a carry-out of 1 and a sum bit of 1.",
    ),
    (15, 2, 1): (
        {
            "Q holds at 1":
                "A JK flip-flop holds its state when both inputs are 0. Both inputs are high at the active edge here.",
            "Q becomes undefined":
                "The JK design gives a defined action when both inputs are high. Use the current Q to work out the new Q.",
        },
        "An edge-triggered JK flip-flop starts at Q = 0. J and K stay at 1 for two active edges. What is Q after the second edge?",
        "0",
        "1",
        "The first edge changes Q to 1. The second edge changes it back to 0.",
    ),
    (15, 2, 2): (
        {
            "(NOT DoorOpen) OR (NOT WindowOpen)":
                "If the door is closed but the window is open, this OR would still be true. The original expression is false in that case.",
            "DoorOpen AND WindowOpen":
                "Opening both would make your AND true, but it makes the original expression false. Check which input values need negating.",
        },
        "A machine stops when NOT (GuardClosed AND PowerOn) is true. Is opening the guard alone enough to stop it while power stays on?",
        "Yes",
        "No, both conditions must fail",
        "One false input makes the AND false. Negating that result makes the stop condition true.",
    ),
    (15, 2, 3): (
        {
            "A AND B":
                "This picks only the cell where both inputs are 1. The cell with B = 0 must also produce a 1.",
            "NOT B":
                "This would include the cell A = 0, B = 0. It also misses the required cell with A = 1, B = 1.",
        },
        "A two-input Karnaugh map has 1s only at X = 0, Y = 0 and X = 1, Y = 0. Which expression describes this pair?",
        "NOT Y",
        "NOT X",
        "Y stays at 0 across the pair while X changes. The two cells cover every case where Y is false.",
    ),
}
