"""Chapter 2 feedback for hardware, media and shared Ethernet.

The two explanations are keyed by the full distractor text so they survive
option shuffling. Each follow-up has a new prompt, key, distractor and rationale.
"""

FEEDBACK = {
    # Forwarding frames
    (4, 0, 0): (
        {
            "Learn Y on port 1 and forward only to port 3":
                "Y is the receiver. Port 1 tells the switch where the frame came from, so the new entry belongs to X.",
            "Learn X on port 1 and send to every other port":
                "The switch already has an entry for Y. Sending copies to other ports would waste bandwidth on those links.",
        },
        "A switch learned a printer's MAC address on port 6 when the printer sent a frame. A reply arrives on port 2. Which port should carry it out?",
        "Port 6",
        "Port 2",
        "The switch looks up the receiver in its table and sends the frame out of the port listed for the printer.",
    ),
    (4, 0, 1): (
        {
            "A hub":
                "A hub repeats signals on its other ports, even when the sender and receiver are on the same side of the link.",
            "A repeater":
                "A repeater restores a signal so it can travel further. It has no MAC table to decide which frames to filter.",
        },
        "A bridge links two workshops. Its table places the sender in one workshop and the receiver in the other. Should it forward the frame?",
        "Yes, across the bridge",
        "No, keep it in the first workshop",
        "The receiver is on the other segment, so the frame must cross the bridge to reach it.",
    ),
    (4, 0, 2): (
        {
            "Pair the destination MAC address with port 7":
                "The destination identifies the receiver. This frame shows where the sending PC is connected.",
            "Keep the source MAC address on port 2":
                "Port 2 is the PC's old location. The switch has just received a frame from that PC on a different port.",
        },
        "A camera sends a frame to a recorder through a switch with an empty table. Whose MAC address can the switch learn from this frame?",
        "The camera's",
        "The recorder's",
        "The frame arrives from the camera, so the switch can match the camera's source MAC address to the incoming port.",
    ),
    (4, 0, 3): (
        {
            "No ports until the address is learned":
                "Waiting would leave the receiver unaware of the frame. The switch can send copies while the destination's port is unknown.",
            "Port 1 only":
                "Port 1 leads back to the sender's segment. Repeating the frame there would miss receivers on all the other ports.",
        },
        "A switch has five active ports on one LAN. A frame for an unknown MAC address arrives on port 3. How many ports forward a copy?",
        "4",
        "5",
        "The switch excludes the incoming port, leaving ports 1, 2, 4 and 5 to forward the frame.",
    ),
    # Connecting a device
    (4, 1, 0): (
        {
            "A second wired Ethernet switch":
                "A wired switch adds Ethernet ports. The tablets need a device that exchanges radio signals with them.",
            "A wired Ethernet repeater":
                "A wired repeater extends a cable signal. The last link to each tablet must work over the air.",
        },
        "An Ethernet cable runs from a clinic's LAN to a ward beyond Wi-Fi range. What can staff connect to the cable to provide Wi-Fi there?",
        "An access point",
        "A wired hub",
        "An access point connects devices in the ward by radio and carries their traffic back over the cable.",
    ),
    (4, 1, 1): (
        {
            "A modem for the office telephone line":
                "A telephone modem exchanges signals over a phone line. The desktop needs a radio link to the office Wi-Fi.",
            "A second wired network interface card":
                "A second wired card gives the desktop another cable connection. Neither card could transmit over Wi-Fi.",
        },
        "A theatre already has an access point beside its stage. A new lighting desk has only a wired port. Where is a Wi-Fi adapter needed?",
        "On the lighting desk",
        "On the existing access point",
        "The access point already provides the radio link on the network side, so the lighting desk needs its own wireless interface.",
    ),
    (4, 1, 2): (
        {
            "A wireless access point":
                "An access point would connect the laptop by radio, which the room rules exclude.",
            "A USB Wi-Fi adapter":
                "The laptop already supports Wi-Fi. This adapter would still leave the Ethernet cable without a socket.",
        },
        "A laptop has a USB Ethernet adapter and must use a wired LAN. What should connect the adapter to a nearby switch?",
        "An Ethernet cable",
        "A Wi-Fi link",
        "The adapter provides the Ethernet socket for a cable that runs directly to a switch port.",
    ),
    (4, 1, 3): (
        {
            "Choose a route between distant networks":
                "Routing uses a table to decide where a packet goes next. The card handles transmission on its attached link.",
            "Look up a website’s IP address in DNS":
                "A DNS lookup finds an IP address for a name. The card can carry that request, but it does not perform the lookup.",
        },
        "A PC has chosen its gateway and built an Ethernet frame. What turns that frame into signals on the copper link to the switch?",
        "The PC's network interface card",
        "The gateway's routing table",
        "The PC's network interface sends the bits as electrical signals before the frame reaches any other device.",
    ),
    # Routing a packet
    (4, 2, 0): (
        {
            "The interface of the remote server":
                "The server is beyond the local Ethernet link. Its MAC address is only useful on the server's own local network.",
            "The management interface of the local switch":
                "The switch reads the address to forward the frame. Its management interface is for traffic addressed to the switch itself.",
        },
        "A desktop sends a packet to a remote server through a router. Which address identifies the final destination inside the IP packet?",
        "The server's IP address",
        "The local router's IP address",
        "The router is the next stop on the path, while the packet identifies the server as its final destination.",
    ),
    (4, 2, 1): (
        {
            "The incoming frame’s source MAC address":
                "The source MAC identifies the sender on the previous link. It cannot tell the router which network the packet is heading for.",
            "The incoming frame’s destination MAC address":
                "The frame was addressed to this router on the incoming link. That MAC address says nothing about the remaining route.",
        },
        "A router reaches a lab via port 2 and a library via port 3. A packet from the lab has a destination IP in the library. Which port should it use?",
        "Port 3",
        "Port 2",
        "The destination IP belongs to the library network, so the router selects port 3 even though the packet came from the lab.",
    ),
    (4, 2, 2): (
        {
            "The router’s own IP address":
                "The router handles one step of the journey. Setting its own IP as the destination would address the packet to the router.",
            "The sending PC’s IP address":
                "The sending PC's IP is the source. Using it as the destination would direct the packet back towards the PC.",
        },
        "A router forwards a packet between two Ethernet links without changing IP addresses. Which destination field changes for the new link?",
        "The Ethernet frame's MAC address",
        "The packet's IP address",
        "The router builds a new frame for its next neighbour while keeping the packet addressed to the same final host.",
    ),
    (4, 2, 3): (
        {
            "A public web server on the Internet":
                "The public server is outside the local subnet. Reaching it requires the gateway that is offline.",
            "A server on a different school subnet":
                "A different subnet needs a route through the gateway even if both subnets belong to the same school.",
        },
        "A shop's only router fails. The local switch still works. Can two tills on the same Ethernet subnet exchange files directly?",
        "Yes, through the switch",
        "No, every transfer needs a router",
        "Both tills are on the same subnet, so the switch can carry their frames without a route to another network.",
    ),
    # Copper and fibre
    (5, 0, 0): (
        {
            "Twisted-pair copper carrying electrical signals":
                "Twisting helps cancel interference, but strong motor noise can still affect the electrical signal in the wires.",
            "Coaxial copper carrying electrical signals":
                "A coaxial shield reduces electrical interference. The copper core still carries an electrical signal that noise can disturb.",
        },
        "A data cable for a railway signal must run alongside power lines. Which type of signal in the cable is less vulnerable to electrical interference?",
        "Light pulses",
        "Electrical pulses",
        "Light travelling inside a fibre is unaffected by electrical noise from nearby power lines.",
    ),
    (5, 0, 1): (
        {
            "It carries light and ignores all electrical interference.":
                "Twisted pairs carry electrical signals. Twisting reduces the effect of noise but cannot eliminate all interference.",
            "It supports longer cable runs than fibre at the same speed.":
                "The route is only 5 m. Fibre generally reaches further, but extra reach is of little benefit on this desk link.",
        },
        "A fibre cable must join two devices that only have copper Ethernet ports. What extra equipment is needed at each end?",
        "A converter between electrical and optical signals",
        "A longer copper patch lead",
        "A converter allows each copper port to exchange electrical signals with equipment that sends and receives light in the fibre.",
    ),
    (5, 0, 2): (
        {
            "One copper link":
                "The copper kit is rated for 100 m. One 250 m run would exceed that limit by 150 m.",
            "Two 125 m copper cables joined end to end":
                "Each 125 m cable already exceeds the 100 m limit. A simple join also leaves the full 250 m as one signal path.",
        },
        "A 160 m copper route allows 100 m per link. Which device halfway along can receive a frame and send it onwards as a fresh signal?",
        "A powered Ethernet switch",
        "A passive cable joiner",
        "The switch creates two separate 80 m links within the limit, whereas a passive join leaves a single 160 m run.",
    ),
    (5, 0, 3): (
        {
            "Light pulses are replaced by electrical signals.":
                "That describes moving from fibre to copper. The school is replacing the copper cable.",
            "Radio waves replace the signals in copper.":
                "Radio waves carry wireless traffic. The replacement here is a cable that guides light.",
        },
        "A receiver at the end of a fibre link passes data to a copper Ethernet port. What conversion must it perform?",
        "Light into electrical signals",
        "Electrical signals into light",
        "The incoming fibre delivers light pulses and the outgoing copper port needs electrical signals.",
    ),
    # Wireless access
    (5, 1, 0): (
        {
            "The desks can keep working if all access points fail.":
                "The desks rely on the access points to reach the museum LAN. Losing every access point would break that link.",
            "Each desk gets a dedicated share of the radio channel.":
                "Nearby desks can share airtime on one channel. Moving a desk does not reserve any of that airtime for it.",
        },
        "Stock checkers carry tablets between aisles with good Wi-Fi. What advantage does Wi-Fi give them over a fixed Ethernet cable?",
        "Freedom to move while connected",
        "Exclusive use of a radio channel",
        "The tablets exchange signals with access points as workers move around, while other users can still share the channel.",
    ),
    (5, 1, 1): (
        {
            "The phones are each assigned a dedicated frequency.":
                "The phones are all using one radio channel. Each extra stream creates more demand for time on it.",
            "The wired uplink must reduce its line speed for every phone.":
                "The wired link has spare capacity. More phones can increase its traffic without changing the link's line speed.",
        },
        "Two laptops share a busy Wi-Fi channel with several cameras. What resource becomes more available to the laptops when the cameras stop sending?",
        "Time to transmit on the channel",
        "The wired link's maximum speed",
        "Once the cameras stop transmitting, the laptops can use more of the same channel's airtime.",
    ),
    (5, 1, 2): (
        {
            "Too many users share the channel.":
                "The other devices are idle. Competition for airtime would affect transfer speed more directly than received signal strength.",
            "The Internet service is too slow.":
                "The signal indicator measures the radio link to the access point. It can stay strong even if the Internet service is slow.",
        },
        "A scanner loses Wi-Fi signal strength when a metal door closes between it and the access point. Which change targets the cause?",
        "Move the access point to the scanner's side",
        "Increase the Internet service speed",
        "Putting both devices on the same side removes the metal barrier from the radio path.",
    ),
    (5, 1, 3): (
        {
            "Increase the school’s Internet speed":
                "These transfers stay inside the school. A faster Internet connection would leave the two rooms sharing one radio channel.",
            "Give both networks the same name":
                "The network name helps users identify Wi-Fi. Renaming it leaves the radio frequencies in use unchanged.",
        },
        "Two nearby access points have different names but share one busy channel. A clear, non-overlapping channel is available. What helps most?",
        "Move one access point to the clear channel",
        "Rename one of the networks again",
        "Separate channels let nearby devices send at the same time with less competition for airtime.",
    ),
    # Long-distance links
    (5, 2, 0): (
        {
            "Install a faster switch at each end of the link.":
                "A switch passes frames along links. It cannot clear the obstructed radio path between the rooftops.",
            "Increase the data rate on the blocked link.":
                "A higher data rate changes how many bits are sent each second. It leaves the tower in the signal path.",
        },
        "A ridge blocks a direct microwave link between two villages. Which site could carry a two-stage link using one relay?",
        "A hilltop visible from both villages",
        "A field visible from only one village",
        "Each village needs an unobstructed path to the relay so a signal can travel over both stages.",
    ),
    (5, 2, 1): (
        {
            "240 ms":
                "That covers the outward journey only. A reply must also travel from the far end back to the sender.",
            "120 ms":
                "Halving a round trip would give a one-way delay. The supplied time already measures one direction.",
        },
        "A request and its reply take 60 ms in total. Both paths take the same time and processing is instant. How long is one journey?",
        "30 ms",
        "120 ms",
        "The 60 ms covers two equal journeys, so each takes 60 ÷ 2 = 30 ms.",
    ),
    (5, 2, 2): (
        {
            "The satellite link":
                "The satellite path is much longer. At the same speed the signal needs more time to travel that extra distance.",
            "Both have the same delay.":
                "Equal speed gives equal delay only for equal distances. The two routes cover very different distances.",
        },
        "One radio path is 30 km long and another is 10 km. Signals travel at the same speed. How do the travel times compare?",
        "The 30 km path takes three times as long",
        "Both take the same time",
        "At a fixed speed, tripling the distance from 10 km to 30 km also triples the travel time.",
    ),
    (5, 2, 3): (
        {
            "Playing a live duet with the music room":
                "A duet depends on each player hearing the other's notes promptly. A long delay makes it hard to keep the same beat.",
            "Controlling a robot by live video":
                "The operator must see what the robot did before adjusting its movement. Delay affects both the video and the next command.",
        },
        "A research ship has a fast connection with a long round-trip delay. Which task is more sensitive to that delay?",
        "A live conversation with the port",
        "Sending a report due tomorrow",
        "Each speaker needs a prompt reply to take turns naturally, while a report can arrive after a short wait.",
    ),
    # Carrier sensing
    (6, 0, 0): (
        {
            "Start transmitting and check for a collision later":
                "The cable is already busy. Sending now would overlap a transmission that the PC can detect before it starts.",
            "Send a jam signal to interrupt the transmission":
                "A jam signal warns of a collision that has occurred. The PC has heard another sender but has yet to send anything itself.",
        },
        "A terminal on shared half-duplex Ethernet hears a frame end. The required gap is still running. Can it begin its own frame now?",
        "No, it must wait for the gap to finish",
        "Yes, the previous frame has ended",
        "The gap gives devices time between frames, so a sender waits for the full gap even when the cable is idle.",
    ),
    (6, 0, 1): (
        {
            "Ignore other signals until the frame ends":
                "An idle reading only describes that instant. Another station's signal may reach the recorder after it begins sending.",
            "Ask the switch to reserve the cable":
                "Access to this shared cable is decided by listening for traffic. There is no switch reserving a turn for the recorder.",
        },
        "On shared half-duplex Ethernet, a camera senses silence and starts sending. Can a collision still occur before it finishes?",
        "Yes, another signal may still be on its way",
        "No, sensing silence reserves the cable",
        "Another sender may have started moments earlier, with its signal still travelling towards the camera.",
    ),
    (6, 0, 2): (
        {
            "Collision detection":
                "Collision detection takes place while a PC is transmitting. This PC is still listening before sending its first bit.",
            "Multiple access":
                "Multiple access means several stations may use one medium. The question asks about a specific check before transmission.",
        },
        "A sensor is already sending on shared Ethernet. Which part of CSMA/CD checks whether another signal overlaps its transmission?",
        "Collision detection",
        "Carrier sense",
        "The sensor has started sending, so it is checking for a collision during transmission.",
    ),
    (6, 0, 3): (
        {
            "D must forward A's frame first.":
                "A shared bus carries A's signal past all stations. D has no forwarding job to finish before it can receive from C.",
            "B must approve every new sender.":
                "B is the receiver of A's frame. It has no role in granting other stations permission to use the bus.",
        },
        "Two pairs of machines use one half-duplex Ethernet bus. If one pair is already transmitting, can the other pair safely start sending?",
        "No, both pairs share the medium",
        "Yes, the receivers are different",
        "An active transmission occupies the shared bus regardless of which device will read the frame.",
    ),
    # Collision risk
    (6, 1, 0): (
        {
            "Both frames must have the same destination address.":
                "Frames for different receivers can still overlap. The signal travels on the same cable regardless of its address.",
            "Both PCs must have chosen the same source address.":
                "Distinct senders normally have different MAC addresses. The signals can still overlap if the senders start close together.",
        },
        "On a shared cable, a signal takes 3 microseconds to reach the far end. Can a station there hear it 1 microsecond after it starts?",
        "No, the signal is still travelling",
        "Yes, the whole cable becomes busy instantly",
        "The far station hears the signal only after 3 microseconds, leaving a short window when it may also begin sending.",
    ),
    (6, 1, 1): (
        {
            "The PC waits for a token before receiving data.":
                "A token would control whose turn it is to send. This dedicated full-duplex link lets both ends send at once.",
            "The switch gives the PC a longer backoff time.":
                "Backoff is a response to a collision. The two directions on this link can operate independently.",
        },
        "A server sends a backup to a switch while receiving a request over the same dedicated Ethernet link. Which mode allows this?",
        "Full duplex",
        "Half duplex",
        "Full duplex permits sending and receiving at the same time, while half duplex allows one direction at a time.",
    ),
    (6, 1, 2): (
        {
            "At 6 µs":
                "The first bit reaches B at 4 µs. By 6 µs, B has already been receiving the signal for 2 µs.",
            "At 8 µs":
                "At 8 µs the first bit has reached B and the last bit has yet to arrive, so B hears a busy bus.",
        },
        "A station starts sending at 5 microseconds. Its signal takes 2 microseconds to reach the far station. When does the far station first hear it?",
        "At 7 microseconds",
        "At 3 microseconds",
        "The signal travels for 2 microseconds after transmission starts, so the arrival time is 5 + 2 = 7 microseconds.",
    ),
    (6, 1, 3): (
        {
            "Send both frames down the same link at once.":
                "The printer link carries one outgoing frame at a time. Full duplex adds a simultaneous return direction.",
            "Ask both PCs to back off after a collision.":
                "The two incoming frames used separate links. A busy outgoing link can cause a queue without any collision.",
        },
        "Three cameras each send one frame to a recorder through a switch. One frame is going out. What can the switch do with spare buffer space?",
        "Queue the two waiting frames",
        "Send all three at once on the same output",
        "The recorder's link sends one frame at a time, so the switch can use its spare buffer space for the other two.",
    ),
    # Collision recovery
    (6, 2, 0): (
        {
            "Finish the whole frame and request a receipt":
                "Once signals collide the frame is damaged. Completing that transmission cannot make the frame valid.",
            "Switch the destination and resend immediately":
                "The recipient is unchanged. An immediate retry could overlap the other station's retry on the same cable.",
        },
        "On shared Ethernet, a sender detects a collision and emits a jam signal. What is the purpose of this signal?",
        "Make the collision detectable across the segment",
        "Reserve the next turn for the sender",
        "The jam signal lasts long enough for other stations on the segment to detect that a collision occurred.",
    ),
    (6, 2, 1): (
        {
            "Ask both stations to retry as soon as the jam ends.":
                "Both stations hear the jam end at nearly the same time, so immediate retries could overlap again.",
            "Give both stations the same longer delay.":
                "Adding the same delay to both attempts keeps them together. The timing needs to differ between stations.",
        },
        "Two stations collide and choose delays of 1 and 3 time slots. If the cable stays free, which station can retry first?",
        "The station that chose 1 slot",
        "Both must wait for 3 slots",
        "Each station counts its own delay, so the first can check the cable and retry before the second delay ends.",
    ),
    (6, 2, 2): (
        {
            "No, their MAC addresses decide the order.":
                "MAC addresses identify devices. They do not allocate retry turns after a collision.",
            "No, each PC gets a unique time slot.":
                "Each PC chooses its delay independently. No central device reserves a different slot for each PC.",
        },
        "Two senders independently choose a retry delay of either 0 or 1 time slot. Which pair of delays could make them retry together?",
        "1 slot and 1 slot",
        "0 slots and 1 slot",
        "Matching delays can end together, so both senders may start again before either detects the other.",
    ),
    (6, 2, 3): (
        {
            "Send a jam signal to claim its turn.":
                "A jam signal announces an actual collision. Using it here would disrupt the PC already sending a valid frame.",
            "Retry immediately because its timer ended.":
                "The timer ends the PC's own delay. It gives the PC no right to interrupt a transmission already on the cable.",
        },
        "A station has finished its random wait on shared Ethernet. What must it do before retrying?",
        "Check that the medium is idle for the required gap",
        "Assume the random wait reserved a slot",
        "Other stations may start while it waits, so the sender must listen again before retrying.",
    ),
}
