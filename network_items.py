"""Original 9618 Chapter 2 practice, written for short, applied checks.

The topic keys match the study map. Unit, skill, variant, option order and
the shuffle below are part of each saved receipt. Keep this version intact
when introducing new material so replay always shows the original question.

Coverage follows 9618 section 2.1, Networks including the internet.
https://www.cambridgeinternational.org/Images/721397-2027-2029-syllabus.pdf#page=16
"""

from dataclasses import dataclass, replace
from random import Random


TOPICS = (
    "局域网与广域网", "网络架构与客户端", "网络拓扑与传输", "网络硬件",
    "有线与无线传输", "以太网与冲突处理", "IP 地址与子网", "云计算", "互联网与网页访问",
)
TITLES = (
    "LANs and WANs", "Clients and servers", "Network topologies", "Network hardware",
    "Wired and wireless media", "Ethernet and collisions", "IP addresses and subnets",
    "Cloud computing", "The web and the Internet",
)
SKILLS = (
    ("Network reach", "Shared resources", "Internet access"),
    ("Client and server roles", "Peer-to-peer sharing", "Where processing happens"),
    ("Bus transmission", "Star and hybrid faults", "Mesh links"),
    ("Forwarding frames", "Connecting a device", "Routing a packet"),
    ("Copper and fibre", "Wireless access", "Long-distance links"),
    ("Carrier sensing", "Collision risk", "Collision recovery"),
    ("IP address formats", "Public and private IPs", "Subnet boundaries"),
    ("Who shares the cloud", "Scaling and costs", "Availability and recovery"),
    ("Internet services", "URLs and DNS", "Bit streaming"),
)


@dataclass(frozen=True)
class Item:
    prompt: str
    options: tuple[str, str, str]
    key: int
    hint: str
    worked: str


def item_for(unit: int, skill: int, variant: int, seed: str) -> Item:
    """Return one reproducible item. Units start at 1, all other indices at 0."""
    if (any(type(n) is not int for n in (unit, skill, variant))
            or (unit, skill) not in _PAIRS or variant not in (0, 1)):
        raise ValueError("Unknown Chapter 2 item")
    if not isinstance(seed, str):
        raise TypeError("The shuffle seed must be a string")
    item = _PAIRS[unit, skill][variant]
    order = [0, 1, 2]
    Random(seed).shuffle(order)
    return replace(item, options=tuple(item.options[i] for i in order), key=order.index(item.key))


def _q(prompt, answer, other, third, hint, worked):
    return Item(prompt, (answer, other, third), 0, hint, worked)


_PAIRS = {
    # 1 · LANs and WANs
    (1, 0): (
        _q(
            "One arena runs its own Wi-Fi for 2,000 ticket scanners. Why can this still be a LAN?",
            "The scanners share a network within one site.",
            "The scanners all use the same application.",
            "Each scanner has a wireless network card.",
            "Imagine replacing every scanner with a desk PC. What stays the same?",
            "The network covers one arena under one operator. A wireless LAN can serve many "
            "devices. The application and the choice of radio do not determine its reach.",
        ),
        _q(
            "A cinema chain links the LANs of two cinemas 500 km apart. Both belong to one company. "
            "How should the link be described?",
            "A WAN link joining geographically distant sites",
            "A LAN link because both ends have the same owner",
            "A LAN link because only two sites are connected",
            "Look at the distance between the sites, then consider what the link joins.",
            "Each cinema can run its own LAN. The connection across the region joins those LANs "
            "into a WAN, even when one company owns them both.",
        ),
    ),
    (1, 1): (
        _q(
            "A school loses its only Internet connection. Its LAN still works. Which task can a PC "
            "finish using just that LAN?",
            "Print a saved file on the lab’s network printer",
            "Upload a saved file to a public cloud drive",
            "Send a saved file to a pupil working from home",
            "Trace the path to each destination. Which path stays inside the school?",
            "The print job travels from the PC to the printer over the working LAN. The cloud "
            "drive and the pupil at home both require a working external link.",
        ),
        _q(
            "Three desks edit the same seating plan. Separate copies often disagree. Which use of "
            "their LAN tackles this problem directly?",
            "Open one shared plan on the local file server",
            "Copy the plan to each desk at the start of the day",
            "Send each desk a separate attachment after lunch",
            "What happens to the next edit a minute after the copies are distributed?",
            "A shared file gives each desk the same current version when it opens the plan. "
            "Independent copies can diverge as soon as one desk saves an edit.",
        ),
    ),
    (1, 2): (
        _q(
            "A coach sends its position throughout a journey. There is mobile coverage along the "
            "route and Wi-Fi only at stops. Which connection fits?",
            "A cellular modem with a mobile data plan",
            "A Wi-Fi adapter using access points at stops",
            "A dedicated cable between the two terminals",
            "The coach must send updates while moving between stops.",
            "A cellular modem uses nearby base stations as the coach moves. The access points "
            "only cover stops, and a fixed line joins fixed locations.",
        ),
        _q(
            "A cabin has a copper telephone line with a DSL service. Which part of the home gateway "
            "converts data to and from signals suitable for that line?",
            "The built-in DSL modem",
            "The Ethernet switch",
            "The wireless access point",
            "Separate the link to the provider from the connections inside the cabin.",
            "The modem modulates and demodulates signals on the telephone line. The switch handles "
            "local Ethernet frames and the access point connects wireless devices.",
        ),
    ),

    # 2 · Clients and servers
    (2, 0): (
        _q(
            "A kiosk asks a ticket server for the seats still available. The server sends a list. "
            "Which device acts as the client in this exchange?",
            "The kiosk, because it requests a service",
            "The ticket server, because it sends the list",
            "The switch, because it carries the request",
            "Sending data is part of both roles. Who asked for the service?",
            "The kiosk requests the seat list, so it is the client. The ticket server provides "
            "the requested service. The switch just forwards frames.",
        ),
        _q(
            "A web server receives an order from a phone. It then asks a database server to check "
            "stock. What is the web server’s role in the stock check?",
            "A client requesting stock information",
            "A server supplying stock information",
            "A router forwarding a stock request",
            "Consider only the second exchange. Which machine asks for stock information?",
            "The web server makes a new request to the database, so it acts as a client in that "
            "exchange. It still provides the web service to the phone.",
        ),
    ),
    (2, 1): (
        _q(
            "Two musicians share recordings directly between their laptops. Either can request or "
            "supply a track. What makes this peer-to-peer?",
            "Each laptop can serve files as well as request them.",
            "Each laptop connects to the same wireless access point.",
            "Each laptop has the same recording software installed.",
            "Think about where the recordings come from when a musician requests one.",
            "Both laptops can provide and request recordings without a dedicated file server. "
            "Sharing an access point or an application does not determine those roles.",
        ),
        _q(
            "Each editor shares files on a peer-to-peer network. The PC holding the only copy of "
            "a poster goes offline. What changes for the other PCs?",
            "They lose access to the poster but can still share their own files.",
            "They lose access to all shared files across the network.",
            "They can retrieve the poster from any remaining peer.",
            "Which computer actually holds the requested file?",
            "The poster is unavailable because its host is offline. Other peers can still provide "
            "their files. Peer-to-peer sharing does not automatically replicate every file.",
        ),
    ),
    (2, 2): (
        _q(
            "A library terminal runs a remote desktop. A reader sorts a large table in the remote "
            "spreadsheet. Where is the sort performed?",
            "On the server running the spreadsheet",
            "On the terminal displaying the rows",
            "On the switch carrying the display updates",
            "Distinguish the device handling input from the machine running the application.",
            "The thin client sends the sort command to the server. The server performs the sort "
            "and sends back an updated display.",
        ),
        _q(
            "A camera crew uses a thick client to edit footage kept on a server. Which observation "
            "best supports the description ‘thick client’?",
            "It can render a downloaded clip while disconnected.",
            "It has a large, high-resolution display.",
            "It uses a network login to open the shared folder.",
            "Which observation tells you where the editing software actually runs?",
            "Rendering offline needs local processing. Both thin and thick clients can use a large "
            "display or log in to a server.",
        ),
    ),

    # 3 · Network topologies
    (3, 0): (
        _q(
            "A, B and C share a bus. A sends a unicast frame to C. What happens at B under "
            "normal operation?",
            "B sees the frame but discards it after checking the destination.",
            "B sees no signal because the frame is addressed to C.",
            "B must receive and retransmit the frame for C to get it.",
            "Distinguish a signal reaching a network card from that card accepting a frame.",
            "The signal travels along the common cable. B’s network card checks the destination "
            "MAC address and discards the frame because it is for C.",
        ),
        _q(
            "A technician removes a terminator from one end of a coaxial Ethernet bus. "
            "Why might stations now receive damaged frames?",
            "Signals can reflect from the cable end and interfere.",
            "Frames lose their destination addresses at the end.",
            "Stations can transmit only towards the remaining terminator.",
            "Think about what happens to an electrical signal at the end of the backbone.",
            "A terminator absorbs the arriving signal. Without it, a reflected signal can overlap "
            "later transmissions on the shared cable and corrupt them.",
        ),
    ),
    (3, 1): (
        _q(
            "Four PCs each have their own cable to one switch in a star. Which single fault "
            "would stop every pair of PCs communicating?",
            "The central switch loses power.",
            "One workstation’s cable breaks.",
            "One workstation’s network card fails.",
            "Trace a path between two PCs that are still powered on.",
            "All paths in this star pass through the switch. A broken spoke or a failed network "
            "card isolates one PC while the other three can still exchange frames.",
        ),
        _q(
            "A hybrid network has three room switches joined in a line A–B–C. PCs form a star "
            "in each room. The A–B link breaks. Which exchange still works?",
            "A PC in B sends a file to a PC in C.",
            "A PC in A sends a file to a PC in C.",
            "A PC in B sends a file to a PC in A.",
            "Remove one line from the diagram. Which room switches are still joined?",
            "B and C still have a direct link. Room A keeps its own star, but its only route "
            "to the rest of the network has failed.",
        ),
    ),
    (3, 2): (
        _q(
            "Four weather stations form a full mesh. Each pair shares one two-way link. "
            "How many links are there?",
            "6 links",
            "12 links",
            "4 links",
            "If you count the links at each station, how often do you count one cable?",
            "Each of four stations connects to three others. That gives 12 endpoints. Each link "
            "joins two endpoints, so there are 12 ÷ 2 = 6 links.",
        ),
        _q(
            "A full mesh joins five routers. A sixth router must have a direct link to every "
            "other router. How many extra two-way links are needed?",
            "5 links",
            "6 links",
            "15 links",
            "Keep all existing links in place. Count the neighbours of the new router.",
            "The new router needs one direct link to each of the five existing routers. The "
            "completed mesh has 15 links in total, but ten were already there.",
        ),
    ),

    # 4 · Network hardware
    (4, 0): (
        _q(
            "A switch receives a frame from PC X on port 1. Its table lists PC Y on port 3. "
            "The frame is addressed to Y. What does the switch do?",
            "Learn X on port 1 and forward only to port 3",
            "Learn Y on port 1 and forward only to port 3",
            "Learn X on port 1 and send to every other port",
            "Separate the source address used for learning from the address used for forwarding.",
            "The source MAC tells the switch where X is. The destination MAC already has an "
            "entry for port 3, so the switch sends the frame down that port only.",
        ),
        _q(
            "Two Ethernet segments share a link. Which device can learn MAC addresses and keep "
            "traffic between two known hosts on the same segment from crossing the link?",
            "A bridge",
            "A repeater",
            "A hub",
            "The device must decide whether to forward a frame by reading its destination.",
            "A bridge checks its MAC address table and filters local traffic. A repeater or hub "
            "regenerates signals without making a forwarding decision for each destination.",
        ),
    ),
    (4, 1): (
        _q(
            "A café has a wired LAN. Tablets already have Wi-Fi adapters. What should the café "
            "connect to its switch to let the tablets join that LAN by radio?",
            "A wireless access point",
            "A wired Ethernet repeater",
            "A second wired Ethernet switch",
            "Which end of the link still needs to send and receive radio signals?",
            "The access point links wireless stations to the wired LAN. A second wired switch or "
            "repeater still leaves the tablets without a radio link.",
        ),
        _q(
            "A desktop has only a wired network card. Laptops nearby use the office Wi-Fi. "
            "Which addition lets the desktop join the same network without a cable?",
            "A wireless network interface card",
            "A second wired network interface card",
            "A modem for the office telephone line",
            "The office already provides Wi-Fi. Which part is missing at the desktop?",
            "A wireless network interface card lets the desktop exchange radio signals with "
            "the existing access point. A telephone modem connects to a different medium.",
        ),
    ),
    (4, 2): (
        _q(
            "A laptop sends a packet to a server on another network via its default gateway. "
            "Whose MAC address is the destination in the first Ethernet frame?",
            "The local interface of the gateway router",
            "The interface of the remote server",
            "The management interface of the local switch",
            "An Ethernet frame carries the packet across just the first local link.",
            "The next hop is the local router, so the frame uses that interface’s MAC address. "
            "The packet inside still carries the remote server’s destination IP address.",
        ),
        _q(
            "A router receives a packet bound for a different network. Which information does it "
            "normally compare with its routing table to choose the next hop?",
            "The packet’s destination IP address",
            "The incoming frame’s source MAC address",
            "The incoming frame’s destination MAC address",
            "The incoming frame has reached its local destination. What still identifies the remote host?",
            "The router matches the destination IP against network prefixes in its routing table. "
            "It can then put the packet into a new frame for the next link.",
        ),
    ),

    # 5 · Wired and wireless media
    (5, 0): (
        _q(
            "A cable must cross a factory floor near motors that cause strong electromagnetic "
            "interference. Which link is least affected?",
            "Optical fibre carrying pulses of light",
            "Twisted-pair copper carrying electrical signals",
            "Coaxial copper carrying electrical signals",
            "Which signal can travel along the cable without relying on an electrical current?",
            "Fibre carries light, so electrical noise from the motors does not interfere with "
            "the signal in the fibre. Twisting or shielding can reduce noise in copper links.",
        ),
        _q(
            "A desk PC and a switch have spare copper Ethernet ports. The 5 m route is free of "
            "interference. Why choose twisted pair over fibre for this link?",
            "It plugs into both devices without optical converters.",
            "It carries light and ignores all electrical interference.",
            "It supports longer cable runs than fibre at the same speed.",
            "Consider the existing ports and the hardware each option needs.",
            "A copper patch cable uses both existing ports. Fibre would need compatible optical "
            "interfaces or converters, adding equipment for a very short run.",
        ),
    ),
    (5, 1): (
        _q(
            "A museum moves its ticket desks to different rooms each week. All rooms have good "
            "Wi-Fi. Which benefit of Wi-Fi matters most here?",
            "The desks can move without rerouting data cables.",
            "Each desk gets a dedicated share of the radio channel.",
            "The desks can keep working if all access points fail.",
            "What work would staff have to repeat after moving a wired desk?",
            "Wi-Fi uses radio waves, so moving a desk need not involve moving a cable. Nearby "
            "devices can share airtime, and the desks still need a working access point.",
        ),
        _q(
            "A hall’s Wi-Fi works well when empty. During a show, 100 phones stream through "
            "one radio channel. The wired uplink has spare capacity. Why might each phone slow down?",
            "More phones must share the same amount of airtime.",
            "The phones are each assigned a dedicated frequency.",
            "The wired uplink must reduce its line speed for every phone.",
            "Look for the part of the path where devices compete to transmit.",
            "Only so much data can cross a shared radio channel each second. More active users "
            "leave less airtime per phone even if the wired link can carry more traffic.",
        ),
    ),
    (5, 2): (
        _q(
            "A new tower blocks the direct path between two rooftop microwave dishes. "
            "Which change most directly restores a clear signal path?",
            "Fit a relay with a clear view of both dishes.",
            "Increase the data rate on the blocked link.",
            "Install a faster switch at each end of the link.",
            "Identify the physical obstacle before considering how many bits can be sent.",
            "Directional microwave links usually need line of sight. A relay can create two "
            "clear paths around the tower. Faster switches leave the obstacle in place.",
        ),
        _q(
            "A satellite link has a one-way signal delay of 240 ms. What is the shortest time "
            "for a request and its reply over the same path, ignoring all other delays?",
            "480 ms",
            "240 ms",
            "120 ms",
            "Trace the outward journey and the return journey separately.",
            "The request takes 240 ms to reach the far end. The reply takes another 240 ms, "
            "so the minimum round trip is 480 ms.",
        ),
    ),

    # 6 · Ethernet and collisions
    (6, 0): (
        _q(
            "A PC on a shared half-duplex Ethernet segment has a frame ready. It senses another "
            "transmission. What should it do?",
            "Wait for an idle medium and the required gap",
            "Send a jam signal to interrupt the transmission",
            "Start transmitting and check for a collision later",
            "Another station is already transmitting. Has there been a collision yet?",
            "Carrier sensing tells the PC that the medium is busy. It waits until the line is "
            "idle and the required gap has elapsed. There is no collision to signal.",
        ),
        _q(
            "A recorder on shared half-duplex Ethernet senses an idle cable. The required gap "
            "has elapsed. What should it do as it sends the frame?",
            "Monitor the medium for signs of a collision",
            "Ask the switch to reserve the cable",
            "Ignore other signals until the frame ends",
            "Hearing silence before sending does not guarantee silence a moment later.",
            "The recorder can start sending, but must still detect collisions during transmission. "
            "Another station may have started before its signal reached the recorder.",
        ),
    ),
    (6, 1): (
        _q(
            "Two PCs at opposite ends of a shared Ethernet bus both sense silence, then their "
            "frames collide. How is this possible?",
            "Each starts sending before the other’s signal arrives.",
            "Both frames must have the same destination address.",
            "Both PCs must have chosen the same source address.",
            "A signal takes time to travel from one end of the bus to the other.",
            "Both PCs can start during the propagation delay. Their signals then overlap on the "
            "same medium. The addresses in the frames do not cause that overlap.",
        ),
        _q(
            "A PC now has a dedicated full-duplex Ethernet link to a switch. Why can it send "
            "while the switch sends back, without CSMA/CD?",
            "The link carries traffic in both directions at once.",
            "The switch gives the PC a longer backoff time.",
            "The PC waits for a token before receiving data.",
            "Compare how the two directions use a full-duplex link and a shared bus.",
            "The two ends can transmit simultaneously without competing for one shared channel. "
            "This removes the collision condition that CSMA/CD deals with.",
        ),
    ),
    (6, 2): (
        _q(
            "A station detects a collision while sending a frame on shared half-duplex Ethernet. "
            "What should it do before waiting to retry?",
            "Stop sending frame data and send a jam signal",
            "Finish the whole frame and request a receipt",
            "Switch the destination and resend immediately",
            "Other stations also need to recognise the failed transmission.",
            "A jam signal makes the collision detectable across the segment. The station abandons "
            "the damaged frame, backs off, then senses the medium again before retrying.",
        ),
        _q(
            "After a collision, two stations always wait exactly the same time and collide again. "
            "What change reduces the chance of this repeating?",
            "Let each station choose a random backoff time.",
            "Give both stations the same longer delay.",
            "Ask both stations to retry as soon as the jam ends.",
            "The problem is the two retries starting together, even after a long wait.",
            "Independent random delays make it less likely that both retries start together. "
            "After backing off, each station checks that the medium is free before sending.",
        ),
    ),

    # 7 · IP addresses and subnets
    (7, 0): (
        _q(
            "A camera’s setup screen asks for an IPv4 address in dotted decimal. Which entry "
            "has the correct format?",
            "192.168.12.6",
            "192.168.12.256",
            "192.168.12.6.1",
            "Check both the number of groups and the range of an eight-bit unsigned value.",
            "IPv4 has four eight-bit groups, each written as a decimal number from 0 to 255. "
            "256 is too large, and five groups would exceed 32 bits.",
        ),
        _q(
            "A sensor’s address is 2001:0db8:0000:0000:0000:0000:0000:00af. How many bits "
            "does this full IPv6 address represent?",
            "128 bits",
            "32 bits",
            "64 bits",
            "Each hexadecimal digit represents four bits. Ignore the separators.",
            "There are eight groups of four hexadecimal digits. Each group holds 16 bits, "
            "giving 8 × 16 = 128 bits. IPv4 uses 32 bits.",
        ),
    ),
    (7, 1): (
        _q(
            "Two unrelated homes each have a laptop at 192.168.1.8. Why can both laptops use "
            "that address at the same time?",
            "Private IPv4 addresses can be reused on separate home networks.",
            "Public IPv4 addresses need only be unique inside each home.",
            "Network cards automatically give all laptops the same IP address.",
            "Consider the boundary within which the address must identify one host.",
            "192.168.1.8 belongs to a private range. Each home can use it independently. For "
            "Internet access, each router can translate local addresses to a public address.",
        ),
        _q(
            "A school manually fixes its printer at 10.0.0.15 and excludes it from the address "
            "pool. The printer keeps this address after every restart. How is it classified?",
            "Private and static",
            "Public and static",
            "Private and dynamic",
            "Judge where the address can be routed and how the school assigns it separately.",
            "10.0.0.15 is in a private IPv4 range. The fixed manual assignment makes it static. "
            "A dynamic address is allocated from a pool and may change.",
        ),
    ),
    (7, 2): (
        _q(
            "A PC uses 192.168.8.42 with mask 255.255.255.0. Which printer is on the same subnet?",
            "192.168.8.73",
            "192.168.7.42",
            "192.168.9.42",
            "A mask byte of 255 keeps all eight bits of the corresponding address byte.",
            "The first three bytes form the network part. The PC and 192.168.8.73 both belong to "
            "192.168.8.0. Matching the last byte alone does not put devices on one subnet.",
        ),
        _q(
            "A classroom uses 10.0.3.0 with mask 255.255.255.128. Which address can a workstation "
            "use on that subnet?",
            "10.0.3.126",
            "10.0.3.127",
            "10.0.3.128",
            "The last mask byte splits the range into two equal blocks. Check each block’s endpoints.",
            "The first block runs from 0 to 127. The network address ends in 0 and the broadcast "
            "address ends in 127. Hosts use 1 to 126. The next subnet starts at 128.",
        ),
    ),

    # 8 · Cloud computing
    (8, 0): (
        _q(
            "A hospital rents a cloud environment for its exclusive use. A supplier runs it "
            "off site. Which fact makes this a private cloud?",
            "Only this hospital can use the environment.",
            "A supplier maintains the physical servers.",
            "The servers are outside the hospital grounds.",
            "Focus on who can use the cloud resources, independently of where they are housed.",
            "A private cloud is reserved for one organisation. A supplier can manage it at an "
            "external site while keeping those resources exclusive to the hospital.",
        ),
        _q(
            "Anyone can subscribe to a shared cloud service. A student stores a film there and keeps "
            "it visible only to her account. Which statement is correct?",
            "It is a public cloud with restricted access to the film.",
            "It is a private cloud because the film needs a login.",
            "It is a public cloud so anyone can view the film.",
            "Separate who can subscribe to the service from who can open a particular file.",
            "The service is offered to the public. File permissions can still restrict an "
            "individual film to its owner. A login alone does not create a private cloud.",
        ),
    ),
    (8, 1): (
        _q(
            "A ticket site needs ten times its usual capacity for a two-hour sale. How could "
            "cloud computing reduce the cost of handling that peak?",
            "Rent extra capacity for the sale and release it afterwards.",
            "Keep enough rented servers for the peak running all year.",
            "Copy the ticket database to more disks after the sale.",
            "Compare the length of the peak with the time extra servers would sit idle.",
            "The site can add resources on demand, then stop paying for the extra compute time "
            "after the rush. Permanent peak capacity would be idle for much of the year.",
        ),
        _q(
            "A design club rents four cloud machines for two hours at $1 per machine per hour. "
            "It pays one $3 download fee. What is the bill?",
            "$11",
            "$8",
            "$20",
            "Find the total machine-hours first. Check how many times the download fee applies.",
            "Four machines for two hours use eight machine-hours, costing $8. Add the single "
            "$3 fee once to get $11.",
        ),
    ),
    (8, 2): (
        _q(
            "A remote field team loses Internet access for hours each day. It must read its cloud "
            "maps throughout the day. Which change best meets this need?",
            "Download the current maps for offline use before leaving.",
            "Pay for a larger storage allowance on the same cloud drive.",
            "Keep a second copy on another Internet-only cloud drive.",
            "Trace the route to each copy while the team has no connection.",
            "An offline copy stays available on the team’s device. Extra remote capacity or a "
            "different remote provider still requires a working link.",
        ),
        _q(
            "A student overwrites a project with a blank file. The cloud app syncs the new file "
            "to all devices. Which feature could restore yesterday’s work?",
            "Version history with earlier file contents",
            "More frequent syncing of the current file",
            "More space for copies of the current file",
            "What must have been saved before the overwrite took place?",
            "Version history keeps previous contents. Syncing or copying the latest version "
            "spreads the blank file unless an earlier version is retained separately.",
        ),
    ),

    # 9 · The web and the Internet
    (9, 0): (
        _q(
            "A pupil reads email over the Internet using webmail in a browser, then a mail app "
            "using IMAP, a mail retrieval protocol. Which comparison is correct?",
            "Both use the Internet, but only the browser uses the Web here.",
            "Both use the Web because both can retrieve the same messages.",
            "Only the browser uses the Internet because the app uses IMAP.",
            "Consider the service used to retrieve the messages, independently of their contents.",
            "The Internet carries both exchanges. The browser requests web resources over HTTP "
            "or HTTPS. The mail app uses the separate IMAP service directly.",
        ),
        _q(
            "A school’s link to the public Internet fails. Pupils can still open a web page "
            "hosted on the school LAN. Why?",
            "A browser can request a local page over HTTP within the LAN.",
            "Every web page is copied to each laptop when it joins a LAN.",
            "The local web server replaces the school’s Internet provider.",
            "Where do the browser and the server sit relative to the failed link?",
            "HTTP works across a local network too. The browser can contact the school’s server "
            "without sending traffic through the failed external link.",
        ),
    ),
    (9, 1): (
        _q(
            "A browser opens https://club.example.org/music/list.html with no cached address. "
            "Which part does it ask DNS to resolve?",
            "club.example.org",
            "/music/list.html",
            "club.example.org/music",
            "Separate the server’s host name from the location of a resource on that server.",
            "DNS resolves the host name club.example.org to an IP address. The browser sends "
            "/music/list.html as the path in its HTTP request over the secure connection.",
        ),
        _q(
            "A web server moves to a new IP address. Its DNS record is updated but some visitors "
            "still contact the old address. What can explain this?",
            "Their resolver still holds an unexpired copy of the old record.",
            "The page’s file name fixes the server’s IP address.",
            "A domain name must change whenever a server moves.",
            "A resolver need not ask for a fresh address on every visit.",
            "A resolver can reuse a cached address until its time to live expires. Different "
            "resolvers may refresh at different times even though the domain name stays the same.",
        ),
    ),
    (9, 2): (
        _q(
            "A concert is streamed as it happens. The next day a pupil streams a recording of it "
            "at a chosen time. Which methods are used, in order?",
            "Real-time streaming, then on-demand streaming",
            "On-demand streaming, then real-time streaming",
            "Real-time streaming for both viewings",
            "Decide who controls the start time and whether the whole recording already exists.",
            "The first stream follows the live performance. The stored recording is available "
            "on demand, so the pupil can choose when to start watching it.",
        ),
        _q(
            "A video plays at a fixed 6 Mbit/s. The connection delivers a steady 4 Mbit/s. "
            "What happens during a long stream that starts with a small buffer?",
            "The buffer empties and playback pauses.",
            "The buffer grows by 2 Mbit each second.",
            "Playback stays smooth once the first frame arrives.",
            "Compare how much data the player uses each second with how much arrives.",
            "The player uses 2 Mbit more than it receives each second. The buffer covers the "
            "shortfall only briefly. A lower bit rate could allow continuous playback.",
        ),
    ),
}
