"""Choice-specific feedback and transfer checks for network topics 1 to 3.

Keys follow (topic, skill, variant). Wrong choices use the full published
wording so that shuffling the options cannot change their explanations.
Each check gives a prompt, the correct choice, a distractor and a reason.
"""

FEEDBACK = {
    # Network reach
    (1, 0, 0): (
        {
            "Each scanner has a wireless network card.":
                "A wireless card tells you how a scanner connects. It gives no information about the size of the network.",
            "The scanners all use the same application.":
                "Scanners in different countries could use the same app. Look at where the scanners connect.",
        },
        "A museum runs one network inside its building. It adds 500 tablets to that network. How would you classify it now?",
        "A LAN",
        "A WAN",
        "The network still covers one building, even with hundreds of extra devices.",
    ),
    (1, 0, 1): (
        {
            "A LAN link because both ends have the same owner":
                "One company can operate networks across several countries. Ownership alone tells you little about distance.",
            "A LAN link because only two sites are connected":
                "Even two sites can be far apart. The 500 km between these cinemas is the key clue.",
        },
        "Two tiny branches of the same bank are 900 km apart. Which kind of network could link their LANs?",
        "A WAN",
        "A single LAN",
        "The two branches are far apart even though they have the same owner and very few staff.",
    ),
    (1, 0, 2): (
        {
            "From a lab PC to the printer beside it on the same LAN":
                "The PC can reach the printer on its own LAN without sending the file beyond the lab.",
            "Between two library PCs on the same LAN":
                "Both library PCs are on the same LAN, so the transfer can stay within it.",
        },
        "A shop PC sends one delivery note to a printer on its LAN and another to a warehouse 300 km away. Which note travels over a WAN?",
        "The one sent to the warehouse printer",
        "The one sent to the local printer",
        "The warehouse print job must cross the gap between sites, while the local job can stay on the shop network.",
    ),
    (1, 0, 3): (
        {
            "It becomes part of the website’s local network.":
                "Opening a page lets two separate networks exchange data. It does not merge them.",
            "It becomes a WAN until the browser closes.":
                "The browser changes where the pupil sends requests. The school network still covers the same site.",
        },
        "A café connects its LAN to the Internet to place orders abroad. Which part of this setup spans countries?",
        "The route to the supplier",
        "The LAN in the café",
        "The route continues beyond the café through other networks to reach the supplier.",
    ),
    # Shared resources
    (1, 1, 0): (
        {
            "Send a saved file to a pupil working from home":
                "The pupil at home is outside the school LAN. Sending the file there needs the connection that failed.",
            "Upload a saved file to a public cloud drive":
                "The public drive stores files off site. Saving a file on the PC first will not restore the missing link.",
        },
        "A shop’s Internet service stops. Its LAN still works. Which price list can a till open over the network?",
        "One on the shop’s LAN server",
        "One on the supplier’s public website",
        "The till can reach the LAN server without using the failed Internet connection.",
    ),
    (1, 1, 1): (
        {
            "Send each desk a separate attachment after lunch":
                "An attachment takes a snapshot. A change made after lunch will be missing from the other attachments.",
            "Copy the plan to each desk at the start of the day":
                "The morning copies match only until someone edits one. The change stays on that desk’s copy.",
        },
        "An organiser updates a timetable several times a day. Which link should staff use to see the latest saved changes?",
        "A link to the shared timetable being edited",
        "A link to a copy saved that morning",
        "Opening the shared file retrieves the saved edits made since the morning copy was created.",
    ),
    (1, 1, 2): (
        {
            "Give each PC a separate physical printer":
                "The queue stores print jobs in software. It cannot add a physical printer to a desk.",
            "Make the printer produce two posters at once":
                "The queue can accept several jobs at once, but the printer still handles them in turn.",
        },
        "A label printer is busy. A second label joins its queue. What happens when the first job finishes and the printer is ready?",
        "The waiting label prints automatically",
        "The second user has to send the label again",
        "The queue kept the second job so it can send it to the printer as soon as the printer is free.",
    ),
    (1, 1, 3): (
        {
            "Give every member write access to the folder":
                "Write access would let ordinary members change the magazine too. They only need to open it.",
            "Let only editors connect to the school LAN":
                "Blocking the LAN would also stop ordinary members from opening the magazine to read it.",
        },
        "A theatre shares a script. Actors should be able to open it but only the director may save edits. Which access should actors have?",
        "Read only",
        "Read and write",
        "Read access lets actors open the script while keeping saved changes under the director’s control.",
    ),
    # Internet access
    (1, 2, 0): (
        {
            "A Wi-Fi adapter using access points at stops":
                "Access points at stops leave gaps between them. The coach needs to send updates while it moves.",
            "A dedicated cable between the two terminals":
                "A fixed cable connects the two terminals. The moving coach has no connection to that cable on the road.",
        },
        "A delivery van needs live traffic updates. Mobile data covers the route, while Wi-Fi works only at the depot. Which link can serve the whole trip?",
        "Mobile data",
        "Depot Wi-Fi",
        "Mobile coverage continues along the road after the van leaves the depot’s Wi-Fi range.",
    ),
    (1, 2, 1): (
        {
            "The wireless access point":
                "The access point handles radio signals between nearby devices and the gateway. The question concerns the telephone line.",
            "The Ethernet switch":
                "The switch forwards frames between local Ethernet ports. It cannot convert them into telephone line signals.",
        },
        "A home gateway connects to a telephone line and provides Wi-Fi. Which part handles the Wi-Fi radio link to a speaker?",
        "The wireless access point",
        "The telephone line modem",
        "The access point exchanges radio signals with nearby devices while the modem handles the external line.",
    ),
    (1, 2, 2): (
        {
            "A faster switch between the classrooms":
                "A faster switch can move data between classrooms more quickly. It still leaves the school with no external link.",
            "A second wireless access point in the hall":
                "Another access point gives more rooms Wi-Fi coverage. It still connects them to the same isolated network.",
        },
        "A studio has working Wi-Fi but no external link. Its website is hosted overseas. What would let the studio update the live site?",
        "Arrange Internet service",
        "Extend Wi-Fi into the next room",
        "An Internet service gives the studio a route to the overseas host.",
    ),
    (1, 2, 3): (
        {
            "The tablet must now be outside Wi-Fi range.":
                "Mobile coverage describes the phone’s link to the provider. The tablet can still be close enough for Wi-Fi.",
            "The tablet needs its own SIM to use the phone.":
                "The phone supplies the mobile connection for both devices. The tablet was already using it over Wi-Fi.",
        },
        "A laptop connects by Wi-Fi to a phone with working mobile data. The laptop moves out of Wi-Fi range. Which link has failed?",
        "Laptop to phone",
        "Phone to mobile provider",
        "The phone still has mobile data, but the laptop can no longer reach the phone by radio.",
    ),
    # Client and server roles
    (2, 0, 0): (
        {
            "The ticket server, because it sends the list":
                "Sending the seat list is how the ticket server fulfils a request. Look for the device that asked for the list.",
            "The switch, because it carries the request":
                "The switch carries someone else’s request. It never asks for seat information itself.",
        },
        "A watch asks a weather service for tomorrow’s forecast. The service replies with a chart. Which device acts as the client?",
        "The watch",
        "The weather server",
        "The watch starts the exchange by asking the service for a forecast.",
    ),
    (2, 0, 1): (
        {
            "A router forwarding a stock request":
                "The web server creates a new stock query. A router would forward packets towards their destination.",
            "A server supplying stock information":
                "The web server serves the phone, but the database supplies the stock information in the second exchange.",
        },
        "A booking site receives a reservation, then asks a payment service to charge a card. What role does the site play in the payment request?",
        "Client",
        "Server",
        "The site requests a charge from the payment service, so it acts as a client for that step.",
    ),
    (2, 0, 2): (
        {
            "The switch carrying the upload":
                "Carrying the upload only moves data between devices. The switch never asks for file storage.",
            "The file server":
                "The file server accepts the request and provides storage. Look for the device asking to save the video.",
        },
        "A phone asks a backup service to store 50 photos. Nearly all the data travels from the phone to the service. Which is the client?",
        "The phone",
        "The backup server",
        "The phone requests storage even though it sends most of the data.",
    ),
    (2, 0, 3): (
        {
            "Print client":
                "A print client asks for a job to be queued. The library PC handles those requests for other PCs.",
            "Network switch":
                "A switch forwards frames between devices. Managing a list of print jobs is an application service.",
        },
        "A player’s laptop runs a game that accepts requests from other players to join. What role does it have when handling those requests?",
        "Game server",
        "Game client",
        "The laptop provides a service to joining players even though it is an ordinary personal computer.",
    ),
    # Peer-to-peer sharing
    (2, 1, 0): (
        {
            "Each laptop connects to the same wireless access point.":
                "The same access point could connect both laptops to a central server. Check which devices actually supply tracks.",
            "Each laptop has the same recording software installed.":
                "Identical software can also fetch all recordings from a central server. What matters is who can supply them.",
        },
        "A group uses the same drawing app. Which setup shows peer-to-peer sharing?",
        "Each tablet can fetch and supply drawings directly",
        "All tablets fetch drawings from one dedicated server",
        "Each tablet can provide a drawing to another tablet as well as request one.",
    ),
    (2, 1, 1): (
        {
            "They can retrieve the poster from any remaining peer.":
                "The other peers know how to request a file, but none of them has a copy of this poster to send.",
            "They lose access to all shared files across the network.":
                "The offline PC holds the poster. Files on the other PCs can still be requested directly from their owners.",
        },
        "PCs X and Y share files as peers. X alone stores a film and Y alone stores a map. X shuts down. What can a third peer still fetch?",
        "The map only",
        "Both the map and the film",
        "Y can still send its map, but the only copy of the film is on X.",
    ),
    (2, 1, 2): (
        {
            "Wait for A because it shared the song first":
                "B already has the whole song. It can serve that copy even if A supplied it originally.",
            "Ask the switch for its saved copy":
                "A switch forwards data as it travels across the network. It does not keep a song library for later requests.",
        },
        "Peers J and K both share a photo. J disconnects. Which device can supply the photo to a new peer now?",
        "Peer K",
        "The network switch",
        "K has a complete copy and can send it directly to the new peer.",
    ),
    (2, 1, 3): (
        {
            "Only on the new member’s PC":
                "Changing the new member’s PC cannot grant permission to open folders controlled by other PCs.",
            "Only on the switch connecting the PCs":
                "The switch carries frames between PCs. It has no control over the sharing settings inside each PC.",
        },
        "Two peers each manage their own folders. Sam needs access only to the folder shared by PC B. Where should permission be granted?",
        "On PC B",
        "On Sam’s PC",
        "PC B hosts the folder and checks who is allowed to open it.",
    ),
    # Where processing happens
    (2, 2, 0): (
        {
            "On the switch carrying the display updates":
                "The switch moves frames containing display updates. It does not run the spreadsheet or sort the rows.",
            "On the terminal displaying the rows":
                "The terminal shows the updated rows. The sort runs where the remote spreadsheet application is running.",
        },
        "A remote music editor runs on a studio server. A tablet sends commands and displays the result. Which device applies a new sound effect?",
        "The studio server",
        "The tablet",
        "The server runs the editing software and receives the tablet’s command to apply the effect.",
    ),
    (2, 2, 1): (
        {
            "It uses a network login to open the shared folder.":
                "A network login shows where the files are protected. It tells you little about where video editing runs.",
            "It has a large, high-resolution display.":
                "Screen resolution measures display detail. A thin client can also show a sharp picture rendered elsewhere.",
        },
        "Which observation shows that a laptop calculates new lighting for a 3D model locally?",
        "It recalculates shadows with every network link off",
        "It shows a detailed image sent by a remote computer",
        "With no network link, the laptop must calculate the new shadows using its own hardware.",
    ),
    (2, 2, 2): (
        {
            "On the school file server":
                "The server cannot receive a new edit request from a tablet with every network link switched off.",
            "On the wireless access point":
                "The tablet has no radio link to the access point while offline. An access point normally forwards network traffic.",
        },
        "A laptop opens a saved spreadsheet, disconnects from every network and calculates new totals. Where are the totals calculated?",
        "On the laptop",
        "On the shared file server",
        "The laptop can process the saved data locally without exchanging any messages with the server.",
    ),
    (2, 2, 3): (
        {
            "Fit faster CPUs to the thin clients":
                "The thin clients display results. Faster processors there would leave the simulation running on the overloaded server.",
            "Increase the speed of the network switch":
                "The links are already fast enough. A switch cannot take over the simulation calculations from the server.",
        },
        "A design app runs on a powerful server. Its display updates reach a thin client slowly because the network link is saturated. What helps?",
        "Increase link capacity",
        "Fit a faster server processor",
        "The network is struggling to carry the display updates, so it needs more capacity.",
    ),
    # Bus transmission
    (3, 0, 0): (
        {
            "B sees no signal because the frame is addressed to C.":
                "An address controls which device accepts the frame. The signal itself still travels past B on the shared cable.",
            "B must receive and retransmit the frame for C to get it.":
                "The common cable carries the signal onwards to C. B can ignore the frame without repeating it.",
        },
        "P, Q and R share an Ethernet bus. P sends a frame addressed only to Q. Which device normally accepts the frame for processing?",
        "Q only",
        "Both Q and R",
        "Both devices see the signal, but only Q finds its address in the frame’s destination field.",
    ),
    (3, 0, 1): (
        {
            "Stations can transmit only towards the remaining terminator.":
                "A terminator absorbs a signal at the end of the cable. Removing one does not make transmission one-way.",
            "Frames lose their destination addresses at the end.":
                "The destination address is part of the frame. A terminator acts on the whole electrical signal.",
        },
        "A technician fits a terminator to the far end of a coaxial bus. What should happen to a signal reaching that end?",
        "Its energy is absorbed",
        "It is sent back down the cable",
        "Absorbing the signal prevents it from reflecting back into later transmissions.",
    ),
    (3, 0, 2): (
        {
            "To the left first, then back to the right":
                "A properly terminated bus absorbs the signal at the left end. The signal on the right starts at the sender too.",
            "Only to the left":
                "The address identifies the receiver. It cannot direct a signal along just one side of a shared cable.",
        },
        "J is to the left of K on a shared bus and L is to its right. K sends a frame to L. Does a signal also reach J?",
        "Yes, J sees the signal",
        "No, only L sees the signal",
        "The signal spreads in both directions from K even though only L should accept the frame.",
    ),
    (3, 0, 3): (
        {
            "Frames stop at the PC that is off.":
                "The middle PC is attached to the cable. It does not have to forward a frame for it to reach the next PC.",
            "The bus splits into two separate networks.":
                "The cable is still continuous. Switching off an attached device leaves the route along the cable intact.",
        },
        "Three PCs share a bus. Which event breaks the path between the PCs at opposite ends of the cable?",
        "The main cable is cut beside the middle PC",
        "The middle PC shuts down with all cables intact",
        "Cutting the shared cable leaves a gap that the signal cannot cross.",
    ),
    # Star and hybrid faults
    (3, 1, 0): (
        {
            "One workstation’s cable breaks.":
                "Every workstation has its own cable. The three unaffected workstations can still use their links to the switch.",
            "One workstation’s network card fails.":
                "A failed network card stops that workstation from sending or receiving. The central switch can still serve the others.",
        },
        "Five tills each use a separate cable to one switch. One till’s cable is unplugged. How many tills can still exchange data with each other?",
        "4 tills",
        "0 tills",
        "The four other tills each retain a working link to the switch.",
    ),
    (3, 1, 1): (
        {
            "A PC in A sends a file to a PC in C.":
                "The only path from A to C starts with the broken A–B link. A cannot reach B to continue towards C.",
            "A PC in B sends a file to a PC in A.":
                "The B–A transfer needs the same broken cable as a transfer from A to B. The fault blocks both directions.",
        },
        "Room switches form a line P–Q–R. The Q–R cable fails. Which computers can still exchange files?",
        "Two PCs on the working switch in room R",
        "A PC in room P and a PC in room R",
        "Traffic inside room R stays on its switch, while traffic from P would need the broken link.",
    ),
    (3, 1, 2): (
        {
            "The cable at desk 5 has been cut.":
                "Desk 5 has its own cable. Cutting it would isolate desk 5 and leave the connection at desk 3 in place.",
            "The central switch has lost all power.":
                "Every desk depends on that switch. The other desks could not keep communicating if it had lost all power.",
        },
        "A star connects six PCs to one switch. No pair of PCs can exchange frames. Which single failure fits?",
        "The switch has lost power",
        "One PC’s cable is unplugged",
        "Every route between the PCs goes through the switch, so losing it interrupts all six connections.",
    ),
    (3, 1, 3): (
        {
            "Directly over the failed A–C cable":
                "A failed cable cannot carry frames. Look for two working links that meet at the third switch.",
            "It cannot reach C until A–C is repaired.":
                "Routing can use more than one link. Check whether both ends of the failed cable still have a route to B.",
        },
        "X, Y and Z have links XY, YZ and XZ. Only XY fails and rerouting is available. Which route can carry data from Y to X?",
        "Y to Z to X",
        "Y directly to X",
        "Links YZ and ZX both work, so Z can forward the data between Y and X.",
    ),
    # Mesh links
    (3, 2, 0): (
        {
            "12 links":
                "Counting three links from each station counts each cable at both ends. Count each pair of stations once.",
            "4 links":
                "Four is the number of stations. In a full mesh, each station needs a separate link to every other station.",
        },
        "Cameras A, B and C form a full mesh with one two-way cable per pair. How many cables are needed?",
        "3 cables",
        "6 cables",
        "The three pairs are AB, AC and BC, and each pair shares one cable for both directions.",
    ),
    (3, 2, 1): (
        {
            "15 links":
                "Fifteen counts every link in the finished mesh. The links between the five original routers are already in place.",
            "6 links":
                "There are six routers after the change. The new router needs a link to every router except itself.",
        },
        "Three offices already form a full mesh. A fourth joins. With one two-way link per pair in the final mesh, how many new links are needed?",
        "3 new links",
        "6 new links",
        "Only the three links from the new office to the original offices need installing.",
    ),
    (3, 2, 2): (
        {
            "CD":
                "CD is already listed. A second cable between C and D would leave an unconnected pair elsewhere.",
            "AB":
                "AB is already in place. Try listing the neighbours of B to see which building it cannot reach directly.",
        },
        "Three sites P, Q and R already have two-way links PQ and PR. Which link would complete a full mesh?",
        "QR",
        "QP",
        "PQ already works in both directions, so the only pair without a direct link is Q and R.",
    ),
    (3, 2, 3): (
        {
            "10 links":
                "Ten is the number of links in the whole remaining mesh. Focus on the links that touch one router.",
            "5 links":
                "Five routers remain, but one of them is the router you are counting from. It has no link to itself.",
        },
        "Four servers form a full mesh with one link per pair. One server and its links are removed. How many links now touch each remaining server?",
        "2 links",
        "3 links",
        "Three servers remain and each has a direct link to the other two.",
    ),
}
