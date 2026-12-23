"""Additional public Chapter 2 practice for units 6–9.

Each pair supplies variants 2 and 3. The first answer is correct before
shuffling. The original two variants keep their existing positions.
"""

EXTRA = {
    # 6 · Ethernet and collisions
    (6, 0): (
        (
            "In a lab demo, a PC listens to a shared Ethernet cable before sending its first bit. "
            "Which part of CSMA/CD is this?",
            "Carrier sense",
            "Multiple access",
            "Collision detection",
            "Has the PC started transmitting yet?",
            "Carrier sense checks whether the cable is busy. Collision detection checks for "
            "overlapping signals while the PC is sending.",
        ),
        (
            "Four lab PCs share a half-duplex Ethernet bus. A is sending to B. "
            "Why must C wait before sending to D?",
            "Both pairs use the same cable.",
            "B must approve every new sender.",
            "D must forward A's frame first.",
            "Trace how far A's signal travels on a bus.",
            "A's signal travels along the whole bus. Choosing a different destination "
            "does not give C a separate channel.",
        ),
    ),
    (6, 1): (
        (
            "In a shared Ethernet simulation, A sends from 0 to 10 µs. Its signal takes 4 µs "
            "to reach B. When could B still sense an idle bus and risk a collision?",
            "At 2 µs",
            "At 6 µs",
            "At 8 µs",
            "Work out when the first bit reaches B.",
            "At 2 µs, A is sending but its signal has yet to reach B. At 6 µs and 8 µs "
            "B can already sense A's transmission.",
        ),
        (
            "Two lab PCs send frames to one printer at the same time. Each device has its own "
            "full-duplex link to a switch. What can the switch do?",
            "Queue one frame while sending the other.",
            "Send both frames down the same link at once.",
            "Ask both PCs to back off after a collision.",
            "Where do the frames first need the same outgoing link?",
            "The frames arrive on separate links without colliding. The switch can hold one "
            "frame until the printer link is free.",
        ),
    ),
    (6, 2): (
        (
            "Two lab PCs choose random delays after a collision on shared Ethernet. "
            "Could their next attempts collide too?",
            "Yes, both could pick the same delay.",
            "No, each PC gets a unique time slot.",
            "No, their MAC addresses decide the order.",
            "Think of two people rolling separate dice.",
            "The PCs choose independently, so their delays can match. Random backoff reduces "
            "the chance of another collision without ruling it out.",
        ),
        (
            "A lab PC's backoff timer ends after an Ethernet collision. Another PC is now sending "
            "on the shared cable. What should the first PC do?",
            "Wait for an idle cable and the required gap.",
            "Retry immediately because its timer ended.",
            "Send a jam signal to claim its turn.",
            "Does a retry give the PC priority over a frame already in progress?",
            "The timer tells the PC when it can try again. It must still sense the cable "
            "and let the current transmission finish before the gap begins.",
        ),
    ),

    # 7 · IP addresses and subnets
    (7, 0): (
        (
            "A school router stores each IPv4 address as raw bits. How many bytes does one "
            "address occupy without any extra data?",
            "4 bytes",
            "8 bytes",
            "32 bytes",
            "Count the bits in an IPv4 address, then convert to bytes.",
            "IPv4 uses 32 bits. Each byte holds 8 bits, so 32 ÷ 8 gives 4 bytes.",
        ),
        (
            "A lab tool displays an IPv6 address in full, with all leading zeros. "
            "Which entry could be its final group?",
            "00af",
            "00ag",
            "000af",
            "Check the number of digits and the letters allowed in hexadecimal.",
            "Each full group has four hexadecimal digits. The letters run from a to f, "
            "so g is invalid. The five-digit entry is too long.",
        ),
    ),
    (7, 1): (
        (
            "The school's Internet provider gives its router a globally routable IPv4 address "
            "from a pool. It can change on renewal. How is it classified?",
            "Public and dynamic",
            "Public and static",
            "Private and dynamic",
            "Consider where the address works and how the provider assigns it.",
            "Global routing makes the address public. An address leased from a pool that "
            "can change on renewal is dynamic.",
        ),
        (
            "The science club lists its weather server at 10.6.0.4. Why can't visitors "
            "reach the server directly at that address over the public Internet?",
            "The address is in a private IPv4 range.",
            "The address needs a matching domain name.",
            "The address must be assigned manually.",
            "Would changing the way the server gets its address change where it can be routed?",
            "10.6.0.4 is private. Public Internet routers have no route to the school's "
            "server using that address, even if a name points to it.",
        ),
    ),
    (7, 2): (
        (
            "A library PC uses 10.12.7.45 with mask 255.255.0.0. Which two groups form its host ID?",
            "7.45",
            "10.12",
            "12.7",
            "Which positions does the mask leave free to vary between hosts?",
            "The first two groups give the network prefix. The two zero groups in the mask "
            "leave 7.45 as the host ID.",
        ),
        (
            "Two lab printers have the same IPv4 address on one subnet. Which change fixes "
            "the clash and keeps both printers on that subnet?",
            "Give one printer an unused host ID.",
            "Give one printer a different network ID.",
            "Give both printers the same new host ID.",
            "Which part of the address must the printers still have in common?",
            "The printers must share a network prefix. A different unused host ID gives "
            "each printer a unique address on that subnet.",
        ),
    ),

    # 8 · Cloud computing
    (8, 0): (
        (
            "Anyone can read the school's open day website. Its cloud environment is reserved "
            "for the school alone. Which cloud model is this?",
            "Private cloud",
            "Public cloud",
            "Hybrid cloud",
            "Who can use the cloud to host their own applications?",
            "The cloud is private because the school has exclusive use of it. Visitors can "
            "read pages without becoming customers of the cloud service.",
        ),
        (
            "The yearbook team uses a public cloud drive. Everyone on the team should read "
            "a draft, but only the editor should change it. What should they adjust?",
            "The draft's access permissions",
            "The location of the cloud servers",
            "The number of customers on the service",
            "Think about whether the restriction applies to the service or to one document.",
            "The team can give the editor permission to edit and everyone else read-only "
            "access. The drive can still be a public cloud service.",
        ),
    ),
    (8, 1): (
        (
            "The art club's cloud plan costs $4 a month for 10 GB, plus $1 per extra GB. "
            "It stores 13 GB all month. What is the bill?",
            "$7",
            "$3",
            "$17",
            "Which part of the storage is already covered by the monthly fee?",
            "Only 3 GB exceed the allowance. That adds $3 to the $4 monthly fee, giving $7.",
        ),
        (
            "The animation club renders frames independently in the cloud. Its CPUs are all busy "
            "and disk space is plentiful. Which upgrade would help?",
            "More processing cores",
            "More storage space",
            "More user accounts",
            "What would let the club work on more frames at the same time?",
            "Extra cores can render different frames in parallel. Extra disk space or accounts "
            "would leave the same processors doing all the work.",
        ),
    ),
    (8, 2): (
        (
            "The school timetable runs on two cloud servers in one building. Which change "
            "could keep it online if the whole building loses power?",
            "Serve a current copy from a second site.",
            "Add a third server in the same building.",
            "Install larger disks in both servers.",
            "Which resources would still have power during the outage?",
            "A second site can keep serving the timetable while the first is offline. "
            "Every server in the original building shares the same risk.",
        ),
        (
            "The school backs up its cloud drive daily at 18:00. A poster is lost at noon "
            "on Tuesday. Which edit could the latest backup contain?",
            "Monday at 17:30",
            "Monday at 18:30",
            "Tuesday at 09:30",
            "Find the last backup completed before the loss.",
            "Monday at 18:00 was the last backup. It could include the 17:30 edit. "
            "The other edits came after it and before Tuesday's backup.",
        ),
    ),

    # 9 · The web and the Internet
    (9, 0): (
        (
            "The school website is down. The music club still sends a recording to a remote "
            "server over the Internet using FTP. Why can this work?",
            "FTP is a separate Internet service.",
            "FTP needs the website only for downloads.",
            "FTP sends the file through a hidden web page.",
            "Which service is the music club actually contacting?",
            "FTP transfers files directly between a client and a file server. A working "
            "Internet connection can carry this traffic even when the website is down.",
        ),
        (
            "A browser in the sports hall shows a live scoreboard from an overseas web server. "
            "What role does the Internet play?",
            "It carries packets between browser and server.",
            "It chooses the page layout and text size.",
            "It calculates the score shown on the page.",
            "Separate the work of the network, browser and scoring application.",
            "The Internet provides a route for data. The scoring application supplies the "
            "scores and the browser displays them.",
        ),
    ),
    (9, 1): (
        (
            "A pupil follows a link from https://club.example/results to https://club.example/teams. "
            "Which part of the URL changes?",
            "The path",
            "The host name",
            "The protocol",
            "Compare the parts on either side of club.example.",
            "Both URLs use HTTPS and the same host. The paths /results and /teams request "
            "different resources on that host.",
        ),
        (
            "DNS returns an IP address for the school library website. What does the browser "
            "use that address for?",
            "To connect to the destination server",
            "To find a book in the catalogue",
            "To check a reader's password",
            "What can a browser do before it has loaded the library page?",
            "The IP address gives the browser a network destination. The library application "
            "handles searches and sign-in.",
        ),
    ),
    (9, 2): (
        (
            "The school streams a match as it happens. Viewers see each goal a few seconds late. "
            "Why does this still count as real-time streaming?",
            "The stream follows the match as it unfolds.",
            "Every viewer starts at exactly the same time.",
            "The complete match is stored before it plays.",
            "Think about the journey from the camera to a viewer's screen.",
            "A short delay can come from sending and buffering live video. The stream still "
            "follows the event even if some viewers join late.",
        ),
        (
            "The drama club's video player has 6 Mbit buffered. Playback uses 2 Mbit/s. "
            "If the connection drops, how long can playback continue?",
            "3 seconds",
            "4 seconds",
            "12 seconds",
            "How much data leaves the buffer each second when nothing arrives?",
            "The player uses 2 Mbit every second. The 6 Mbit already buffered lasts "
            "6 ÷ 2 = 3 seconds.",
        ),
    ),
}
