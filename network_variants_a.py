"""Additional Chapter 2 practice for units 1–5, in stable replay order.

Keys are (unit, skill). Each pair holds variants 2 and 3. The first option
is correct before shuffling. The final two fields are the hint and solution.
"""

EXTRA = {
    # 1 · LANs and WANs
    (1, 0): (
        (
            "The school has a LAN in each of two cities. Which file transfer needs a WAN?",
            "From one campus to the other",
            "From a lab PC to the printer beside it on the same LAN",
            "Between two library PCs on the same LAN",
            "Trace where each journey starts and ends.",
            "The two campuses have separate local networks. A link across cities joins them over a wide area.",
        ),
        (
            "A pupil on the school LAN opens a website hosted overseas. How does this affect the network inside the school?",
            "It remains a LAN.",
            "It becomes a WAN until the browser closes.",
            "It becomes part of the website’s local network.",
            "Has anything changed about the area covered by the school’s own equipment?",
            "The school LAN covers the same site. Accessing a distant server uses other networks beyond it.",
        ),
    ),
    (1, 1): (
        (
            "Six art PCs share one network printer. Two pupils send posters while it is busy. What can a shared print queue do?",
            "Hold the jobs until the printer is free",
            "Make the printer produce two posters at once",
            "Give each PC a separate physical printer",
            "Think about what can be stored while the hardware is busy.",
            "The queue holds waiting jobs and sends them to the same printer in turn. Sharing does not add printing hardware.",
        ),
        (
            "A club stores its magazine in a shared folder on the school LAN. Members should read it but only editors may change it. What helps?",
            "Set different folder permissions for each group",
            "Give every member write access to the folder",
            "Let only editors connect to the school LAN",
            "Both groups need to open the same files.",
            "Read access lets members open the magazine. Editors also need write access to save changes.",
        ),
    ),
    (1, 2): (
        (
            "A school has working Wi-Fi and a router. It has no connection beyond its site. What must it arrange to reach public websites?",
            "An Internet connection from a service provider",
            "A second wireless access point in the hall",
            "A faster switch between the classrooms",
            "Which change would carry traffic off the school site?",
            "An Internet service provider connects the school to the Internet. Extra local equipment alone cannot supply that service.",
        ),
        (
            "On a field trip a phone shares its mobile data with a tablet over Wi-Fi. The phone loses mobile coverage. Why do new web pages stop loading?",
            "The phone has lost its route to the Internet.",
            "The tablet must now be outside Wi-Fi range.",
            "The tablet needs its own SIM to use the phone.",
            "Trace the two links from the tablet to the web.",
            "The tablet can still reach the phone over Wi-Fi. The phone needs mobile coverage for the next part of the journey.",
        ),
    ),
    # 2 · Clients and servers
    (2, 0): (
        (
            "A pupil uploads a video from a laptop to the school file server. The laptop asks the server to store it. Which is the client?",
            "The laptop",
            "The file server",
            "The switch carrying the upload",
            "Who requests the service, even when most data travels away from them?",
            "The laptop requests storage, so it is the client. Sending the video does not make it the server.",
        ),
        (
            "A library PC runs a print service for the class. Other PCs ask it to queue worksheets. What role does the library PC play for these requests?",
            "Print server",
            "Print client",
            "Network switch",
            "Identify the device that manages the jobs for others.",
            "The library PC provides a service to the requesting PCs. An ordinary PC can run server software.",
        ),
    ),
    (2, 1): (
        (
            "Three laptops share recordings directly as peers. A and B each hold a full copy of a song. A shuts down. How can C still get the song?",
            "Request the copy shared by B",
            "Ask the switch for its saved copy",
            "Wait for A because it shared the song first",
            "Which device still holds the entire file and can serve it?",
            "B can supply its own copy directly to C. A peer that shared a file first need not stay online once others have copies.",
        ),
        (
            "Each drama club PC shares its own folder directly with the others. There is no central account system. Where must access for a new member be set?",
            "On each PC sharing a folder with the member",
            "Only on the new member’s PC",
            "Only on the switch connecting the PCs",
            "Which machines control the folders being opened?",
            "Each peer controls access to its own files. A change on one PC does not update the permissions on the others.",
        ),
    ),
    (2, 2): (
        (
            "A pupil switches off all network links on a tablet. A drawing app still applies filters to a saved photo. Where are the filters computed?",
            "On the tablet",
            "On the school file server",
            "On the wireless access point",
            "Which device can still read the photo and run the app?",
            "The tablet can process the image while disconnected. A server might store a copy later, but it cannot run this offline edit.",
        ),
        (
            "A lab runs a simulation on a server. Thin clients display results. The network is fast but the server CPU is overloaded. What helps most?",
            "Increase the server’s processing power",
            "Fit faster CPUs to the thin clients",
            "Increase the speed of the network switch",
            "Which part carries out the simulation for the whole class?",
            "The server runs all the calculations. Faster client CPUs or links cannot remove a shortage of processing power there.",
        ),
    ),
    # 3 · Network topologies
    (3, 0): (
        (
            "A lab PC is halfway along a classic coaxial bus. It sends a frame to the PC at the left end. Which way does the signal travel?",
            "Towards both ends",
            "Only to the left",
            "To the left first, then back to the right",
            "Does the cable itself read the address on the frame?",
            "The signal spreads in both directions from the sender. The destination address tells devices which one should accept it.",
        ),
        (
            "On a bus, PCs are attached along one continuous cable. A PC in the middle powers off. The cable and both terminators stay intact. What happens?",
            "The other PCs can still exchange frames.",
            "The bus splits into two separate networks.",
            "Frames stop at the PC that is off.",
            "Does each PC have to pass the signal on to its neighbour?",
            "The signal travels along the shared cable. It does not need a powered PC at each connection to relay it.",
        ),
    ),
    (3, 1): (
        (
            "In a wired star each desk has one cable to a switch. Only desk 3 loses its link. All other desks still communicate. Which fault fits?",
            "The cable at desk 3 has come loose.",
            "The central switch has lost all power.",
            "The cable at desk 5 has been cut.",
            "Match the number of affected desks to the part that failed.",
            "A loose cable isolates its own desk. If the switch lost all power, none of the desks could use it.",
        ),
        (
            "Three labs each have a star around a switch. The switches form a triangle. Link A–C fails. With rerouting available, how can A still reach C?",
            "Through B using A–B and B–C",
            "Directly over the failed A–C cable",
            "It cannot reach C until A–C is repaired.",
            "Sketch the three switches and cross out the broken link.",
            "The triangle leaves a second path through B. The individual stars can use that path to reach the other labs.",
        ),
    ),
    (3, 2): (
        (
            "Four school buildings need a full mesh. They already have links AB, AC, AD, BC and CD. Which direct link is missing?",
            "BD",
            "AB",
            "CD",
            "List the neighbours of each building. Does each have a link to all three others?",
            "B has direct links to A and C but none to D. Adding BD completes the mesh.",
        ),
        (
            "Six routers form a full mesh with one link per pair. One router and its links are removed. How many direct links does each remaining router have?",
            "4 links",
            "5 links",
            "10 links",
            "Count the other routers that one remaining router can reach directly.",
            "Five routers remain. Each connects to the other four. Ten is the number of links across the whole remaining mesh.",
        ),
    ),
    # 4 · Network hardware
    (4, 0): (
        (
            "The school moves a PC from switch port 2 to port 7. The PC sends a frame. How can the switch update its entry for that PC?",
            "Pair the source MAC address with port 7",
            "Pair the destination MAC address with port 7",
            "Keep the source MAC address on port 2",
            "Which address belongs to the device that just sent the frame?",
            "The switch learns a sender’s location from the source MAC address and the port where the frame arrived.",
        ),
        (
            "A switch has four active ports on one LAN. A frame arrives on port 1 for a single MAC address absent from its table. Which ports normally send it on?",
            "Ports 2, 3 and 4",
            "Port 1 only",
            "No ports until the address is learned",
            "Which ports could lead to a receiver whose location is unknown?",
            "The switch copies the frame to every other port on that LAN. The receiver may be behind any of them.",
        ),
    ),
    (4, 1): (
        (
            "A thin laptop has Wi-Fi and USB ports but no Ethernet socket. The exam room allows only wired Ethernet. What lets it use the cable?",
            "A USB Ethernet adapter",
            "A USB Wi-Fi adapter",
            "A wireless access point",
            "Match the laptop’s available port to the required network medium.",
            "A USB Ethernet adapter adds a wired network interface. The other devices provide wireless connections.",
        ),
        (
            "A school PC is sending a frame over Ethernet. What does its wired network interface card do?",
            "Transmit the frame as signals on the cable",
            "Choose a route between distant networks",
            "Look up a website’s IP address in DNS",
            "Focus on the connection between the PC and its cable.",
            "The network interface sends the frame over the physical link. A router selects routes and DNS handles name lookups.",
        ),
    ),
    (4, 2): (
        (
            "A router forwards a lab PC’s packet to a remote server without translating addresses. Which destination IP does the packet carry on the next link?",
            "The remote server’s IP address",
            "The router’s own IP address",
            "The sending PC’s IP address",
            "Separate the packet’s final destination from the next stop on its route.",
            "The destination IP stays with the packet across this router. The next link uses a new frame for delivery to the next device.",
        ),
        (
            "A lab PC sends local traffic directly and all other traffic to its gateway. The gateway goes offline. Which device can the PC still reach?",
            "A working printer on its own subnet",
            "A server on a different school subnet",
            "A public web server on the Internet",
            "Which destination uses the direct route?",
            "The PC can send frames directly to the local printer. Both other destinations require the missing gateway.",
        ),
    ),
    # 5 · Wired and wireless media
    (5, 0): (
        (
            "A school needs one 250 m cable run with no equipment in between. Its copper kit supports up to 100 m and its fibre kit up to 500 m. Which fits?",
            "One fibre link",
            "One copper link",
            "Two 125 m copper cables joined end to end",
            "Compare the whole distance between powered devices with each limit.",
            "The 250 m run is within the fibre limit. Joining copper cables does not regenerate the signal or reset the 100 m limit.",
        ),
        (
            "A school link changes from twisted pair to optical fibre. What changes in the way the cable carries bits?",
            "Electrical signals are replaced by light pulses.",
            "Light pulses are replaced by electrical signals.",
            "Radio waves replace the signals in copper.",
            "Think about the material carrying the signal in each cable.",
            "Copper carries changing electrical signals. Optical fibre guides light along the cable.",
        ),
    ),
    (5, 1): (
        (
            "A tablet has a strong Wi-Fi signal in the library but a weak one behind a thick concrete wall. Other devices are idle. What is the likely cause?",
            "The wall weakens the radio signal.",
            "Too many users share the channel.",
            "The Internet service is too slow.",
            "What changes along the path from the access point to the tablet?",
            "A wall can absorb or reflect radio waves. A slow Internet service would not explain a drop in local signal strength.",
        ),
        (
            "Two classrooms use the same Wi-Fi channel. Local transfers slow down when both rooms are busy. Other channels are clear. What could help?",
            "Use separate, non-overlapping channels",
            "Give both networks the same name",
            "Increase the school’s Internet speed",
            "Think about which radio transmissions have to wait for one another.",
            "Nearby devices using one channel share airtime. Separate channels let the rooms transmit with less competition.",
        ),
    ),
    (5, 2): (
        (
            "Two schools can link by direct microwave over 5 km or by satellite over 72,000 km. At the same signal speed, which path has less travel delay?",
            "The direct microwave link",
            "The satellite link",
            "Both have the same delay.",
            "Which quantity still differs when the signals travel at equal speed?",
            "Travel time is distance divided by signal speed. The trip up to a satellite and back covers a much longer distance.",
        ),
        (
            "A field station has a satellite link with a high data rate but a long delay each way. Which school activity is least affected by the delay?",
            "Uploading weather records overnight",
            "Playing a live duet with the music room",
            "Controlling a robot by live video",
            "Which task can finish without a quick response from the other end?",
            "An overnight upload can tolerate a wait. Musicians and robot operators depend on rapid feedback to stay in time.",
        ),
    ),
}
