"""Targeted feedback for IP addressing, cloud computing and Internet services.

Each entry matches a topic, skill and variant. The exact distractor text
keeps its explanation attached when the build shuffles the answer choices.
A fresh question follows with its correct choice first in the source.
"""

FEEDBACK = {
    # IP address formats
    (7, 0, 0): (
        {
            "192.168.12.256":
                "256 needs nine bits. A single IPv4 group has only eight, so its largest possible value is 255.",
            "192.168.12.6.1":
                "Count the groups between dots. The extra .1 would give this IPv4 address a fifth group.",
        },
        "A scanner accepts IPv4 addresses in dotted decimal. Which entry passes the format check?",
        "10.255.0.3",
        "10.25.500.3",
        "All four groups in 10.255.0.3 fit in eight bits each, whereas 500 exceeds the limit of 255.",
    ),
    (7, 0, 1): (
        {
            "32 bits":
                "32 bits would hold the hexadecimal digits in just the first two groups, 2001 and 0db8.",
            "64 bits":
                "64 bits cover four of these groups. The groups written as 0000 take up space too.",
        },
        "A log keeps only the first three groups of a full IPv6 address. Each group has four hex digits. How many bits does the log keep?",
        "48 bits",
        "12 bits",
        "The three groups contain 12 hexadecimal digits worth four bits each, giving 12 × 4 = 48 bits.",
    ),
    (7, 0, 2): (
        {
            "32 bytes":
                "32 counts individual bits. To count bytes, group those bits into sets of eight.",
            "8 bytes":
                "Eight bytes would hold 64 bits, enough for a pair of IPv4 addresses. The router stores just one here.",
        },
        "A packet contains a source IPv4 address and a destination IPv4 address. How many bytes do the two addresses occupy together?",
        "8 bytes",
        "64 bytes",
        "The two 32-bit addresses together take up 64 bits, which fit in 64 ÷ 8 = 8 bytes.",
    ),
    (7, 0, 3): (
        {
            "000af":
                "The two letters are valid, but the extra leading zero makes this a five-digit group.",
            "00ag":
                "The length is right. The letter g comes after f, the last letter available as a hexadecimal digit.",
        },
        "A log must write the IPv6 group b9 in full, keeping the same value. Which entry should it store?",
        "00b9",
        "b900",
        "Leading zeros keep the value of b9, while zeros on the right shift the digits to higher places.",
    ),

    # Public and private IPs
    (7, 1, 0): (
        {
            "Network cards automatically give all laptops the same IP address.":
                "If every network card gave out the same address, even two laptops in one home would clash.",
            "Public IPv4 addresses need only be unique inside each home.":
                "Public routing has to distinguish destinations across homes. The repeated address here belongs to a private range.",
        },
        "Two shops each use 10.0.0.5 for a till on separate private LANs. They move both tills onto a single subnet. What must change?",
        "One till needs an unused address on that subnet.",
        "Both tills can keep 10.0.0.5.",
        "Once the tills share a subnet, they need distinct host addresses so the network can tell them apart.",
    ),
    (7, 1, 1): (
        {
            "Private and dynamic":
                "The printer is excluded from the pool. Its address was fixed by hand, so renewing a lease cannot change it.",
            "Public and static":
                "Manual setup tells you how the address was assigned. The 10 at the start places this one in a private range.",
        },
        "A guest tablet gets a private address from a pool. The address may change each time it joins. How is it classified?",
        "Private and dynamic",
        "Private and static",
        "The tablet uses a private address that can change when it rejoins, so its assignment is dynamic.",
    ),
    (7, 1, 2): (
        {
            "Private and dynamic":
                "The pool explains how the address is assigned. A private address would not be routed across the public Internet.",
            "Public and static":
                "The router could get a different address when the lease renews. A static assignment would keep the same address.",
        },
        "An Internet provider reserves one globally routable IPv4 address for a shop and guarantees it will stay fixed. Which pair fits?",
        "Public and static",
        "Public and dynamic",
        "The address is public because it can be routed globally and static because it stays fixed.",
    ),
    (7, 1, 3): (
        {
            "The address must be assigned manually.":
                "Typing the same address into the server by hand leaves it in the same private range.",
            "The address needs a matching domain name.":
                "A name could point to 10.6.0.4. Visitors would still need a route to that private network.",
        },
        "Two PCs on the same LAN can reach a server at 10.4.0.2. An external visitor receives only that private IP address. Who can use it directly?",
        "The two PCs on the LAN",
        "The two PCs and the visitor over the public Internet",
        "The LAN has a local route to that private address, but public Internet routers cannot use it to reach the server.",
    ),

    # Subnet boundaries
    (7, 2, 0): (
        {
            "192.168.7.42":
                "The final 42 matches the PC’s host ID. The 7 in the third group puts this printer on a different network.",
            "192.168.9.42":
                "The mask includes the third group in the network ID. Changing 8 to 9 crosses a subnet boundary even though 42 stays the same.",
        },
        "A kiosk uses 10.1.4.16 with mask 255.255.255.0. Which screen can it reach on its own subnet?",
        "10.1.4.88",
        "10.1.5.16",
        "The three groups marked 255 must match the kiosk’s 10.1.4, leaving only the last group for a different host ID.",
    ),
    (7, 2, 1): (
        {
            "10.0.3.127":
                "The first block ends at .127. That last address is reserved for broadcasts to all hosts in the subnet.",
            "10.0.3.128":
                ".128 starts the next block. It identifies the next network, so it cannot be a host on this one.",
        },
        "A subnet runs from 10.0.3.128 to 10.0.3.255. Its first and last addresses are reserved. Which is the lowest address for a laptop?",
        "10.0.3.129",
        "10.0.3.128",
        "Moving one address above the reserved network address .128 gives the first host, .129.",
    ),
    (7, 2, 2): (
        {
            "10.12":
                "The two 255 groups in the mask select 10.12 as the network ID. The host ID comes from the other end of the address.",
            "12.7":
                "This pair straddles the boundary. The 12 is under a 255 in the mask, while the 7 is under a zero.",
        },
        "A robot has address 10.20.30.40 and mask 255.255.255.0. Which part identifies the host within this subnet?",
        "40",
        "30.40",
        "Only the last group falls under a zero in the mask, so 40 identifies the robot within its subnet.",
    ),
    (7, 2, 3): (
        {
            "Give one printer a different network ID.":
                "Changing the network ID would move one printer to a different subnet, breaking the requirement to keep them together.",
            "Give both printers the same new host ID.":
                "If both printers receive the same new host ID, their full addresses will still match.",
        },
        "Two cameras share a subnet with mask 255.255.255.0. One uses 10.4.2.8. Both options are unused. Which address fits the second camera?",
        "10.4.2.9",
        "10.4.3.8",
        "The address ending in .9 keeps the same 10.4.2 network prefix and gives the second camera its own host ID.",
    ),

    # Cloud access
    (8, 0, 0): (
        {
            "A supplier maintains the physical servers.":
                "A supplier can maintain servers for a shared service too. The key detail is which organisations may use this environment.",
            "The servers are outside the hospital grounds.":
                "Both shared and exclusive cloud services can run off site. Distance from the hospital cannot tell you which model it uses.",
        },
        "A supplier runs a cloud solely for a museum. The museum moves it to a rented building and keeps exclusive use. Which model applies now?",
        "Private cloud",
        "Public cloud",
        "The move changes the server location while keeping the cloud exclusively for the museum.",
    ),
    (8, 0, 1): (
        {
            "It is a public cloud so anyone can view the film.":
                "Anyone can subscribe to the service. Opening this particular film still requires access granted by the owner.",
            "It is a private cloud because the film needs a login.":
                "Logging in protects the student’s files. Other subscribers can still rent space on the same cloud service.",
        },
        "Anyone can rent space on a photo service. A family shares one album only with invited relatives. Which description fits?",
        "Public cloud with a restricted album",
        "Private cloud reserved for the family",
        "Anyone can subscribe to the service even though only invited relatives may open the album.",
    ),
    (8, 0, 2): (
        {
            "Public cloud":
                "Reading the open day pages gives visitors access to the published content. It does not let them rent the school’s cloud.",
            "Hybrid cloud":
                "A public website can run in a single cloud. A hybrid setup would combine distinct cloud environments.",
        },
        "Only one newspaper can use a cloud platform. Its articles are free for anyone to read. What determines whether the cloud is private?",
        "Who can use the cloud platform",
        "Who can read the articles",
        "The platform stays private because the newspaper keeps exclusive use of it even when anyone can read the articles.",
    ),
    (8, 0, 3): (
        {
            "The location of the cloud servers":
                "Moving the servers changes where the draft is stored. The same people would still be allowed to edit it.",
            "The number of customers on the service":
                "Changing the customer count cannot separate the editor’s rights from the rest of the team’s rights.",
        },
        "A coach shares a schedule with players. Players must see updates but must never change the schedule. What access should they get?",
        "Read only",
        "Read and write",
        "Read access lets players see updates, while write access would also let them change the schedule.",
    ),

    # Scaling and costs
    (8, 1, 0): (
        {
            "Keep enough rented servers for the peak running all year.":
                "Renting for the peak all year leaves the site paying for idle machines during quieter periods.",
            "Copy the ticket database to more disks after the sale.":
                "Making copies afterwards cannot help process the burst of bookings during the sale.",
        },
        "A cloud game needs six servers on finals day and just two afterwards. Billing is per running server per hour. What saves money after the final?",
        "Release four servers",
        "Leave all six running",
        "Releasing the four idle servers stops their hourly charges while the two remaining servers handle normal demand.",
    ),
    (8, 1, 1): (
        {
            "$20":
                "Adding $3 to each machine’s cost charges the download four times. The club pays for one download in total.",
            "$8":
                "$8 covers the machine time alone. The club also pays the single download fee.",
        },
        "A club runs two cloud machines for three hours at $1 per machine per hour. It pays one $2 export fee in total. How much does it pay?",
        "$8",
        "$10",
        "The two machines cost 2 × 3 × $1 = $6, plus one $2 export fee for a total of $8.",
    ),
    (8, 1, 2): (
        {
            "$3":
                "$3 covers only the storage above the allowance. The monthly subscription still has to be paid.",
            "$17":
                "Charging $1 for all 13 GB bills the first 10 GB twice. The monthly fee already covers those 10 GB.",
        },
        "A plan costs $5 a month including 8 GB. Extra storage costs $2 per GB per month. A band stores 9 GB all month. What is the bill?",
        "$7",
        "$23",
        "Only 1 GB exceeds the allowance, so the bill is $5 for the subscription plus $2 for that gigabyte.",
    ),
    (8, 1, 3): (
        {
            "More storage space":
                "The club already has room for the frames. More storage leaves every processor just as busy.",
            "More user accounts":
                "Extra logins let more people use the service. They add no processing power to render the waiting frames.",
        },
        "A studio needs to save more recordings. Its cloud drive is full and its processors sit idle. Which upgrade solves the immediate problem?",
        "More storage space",
        "More processing cores",
        "The recordings need space on the drive, while the idle processors show that processing capacity is already available.",
    ),

    # Availability and recovery
    (8, 2, 0): (
        {
            "Pay for a larger storage allowance on the same cloud drive.":
                "A larger allowance holds more maps on the server. The team still has to reach that server from the field.",
            "Keep a second copy on another Internet-only cloud drive.":
                "Both drives depend on the team’s Internet connection. A single loss of coverage cuts access to both copies.",
        },
        "A coach wants to read a cloud timetable on a flight with no Internet. Which action before boarding will help?",
        "Save a copy on the phone for offline reading.",
        "Bookmark the timetable’s web address.",
        "The local copy contains the timetable itself, while the bookmark stores a web address that still needs a connection.",
    ),
    (8, 2, 1): (
        {
            "More space for copies of the current file":
                "More copies of the blank file all contain the same empty project. The missing work is in an older version.",
            "More frequent syncing of the current file":
                "Faster syncing spreads the overwrite sooner. It does nothing to preserve the contents from yesterday.",
        },
        "An editor deletes a paragraph and the change syncs everywhere. The drive retains earlier file versions. Where can the editor find the paragraph?",
        "An earlier version saved before the deletion",
        "A new copy made from the synced file",
        "The earlier version preserves the text as it was, while copying the current file would copy the deletion too.",
    ),
    (8, 2, 2): (
        {
            "Add a third server in the same building.":
                "The same power failure would stop the third server too. It shares the building’s power supply.",
            "Install larger disks in both servers.":
                "Larger disks hold more data. Neither machine could serve that data without power.",
        },
        "A flood cuts power to one server room. Which arrangement can keep the site online during the flood?",
        "Serve a current copy from an unaffected building.",
        "Keep a spare server in the flooded room.",
        "The spare in the same room would lose power too, while the separate building can still serve visitors.",
    ),
    (8, 2, 3): (
        {
            "Monday at 18:30":
                "The Monday backup had already run half an hour before this edit. The next backup is after the loss.",
            "Tuesday at 09:30":
                "Tuesday’s edit is still waiting for the evening backup when the file is lost at noon.",
        },
        "A cloud drive is backed up daily at 16:00. A track is deleted on Friday at 14:00. Which edit could the last backup contain?",
        "Thursday at 15:00",
        "Friday at 13:00",
        "The last backup ran on Thursday at 16:00, after the Thursday edit and before the Friday edit.",
    ),

    # Internet services
    (9, 0, 0): (
        {
            "Only the browser uses the Internet because the app uses IMAP.":
                "IMAP tells the mail app how to retrieve messages. Its data can travel over the same Internet connection as the browser’s requests.",
            "Both use the Web because both can retrieve the same messages.":
                "The messages can be identical even when the services differ. The mail app retrieves them directly instead of requesting a web page.",
        },
        "A journalist sends a file over the Internet with FTP, a file transfer protocol. The journalist then reads a web page. Which task uses the Web?",
        "Only reading the web page",
        "Both tasks",
        "The Internet carries both transfers, but only reading the page uses a web service.",
    ),
    (9, 0, 1): (
        {
            "The local web server replaces the school’s Internet provider.":
                "The school server can supply its own pages. That does not restore the route to websites outside the school.",
            "Every web page is copied to each laptop when it joins a LAN.":
                "Joining a LAN gives the laptop a connection. The browser can request the page from the server when it is needed.",
        },
        "A ferry loses its only Internet link. Its LAN still works. A passenger on the LAN has no saved pages. Which menu can they open?",
        "A menu on the ferry’s local web server",
        "A menu available only on a server ashore",
        "Passengers can reach the onboard server over the LAN even when the link to shore fails.",
    ),
    (9, 0, 2): (
        {
            "FTP sends the file through a hidden web page.":
                "FTP connects to a file server directly. There is no need to request a web page in between.",
            "FTP needs the website only for downloads.":
                "FTP handles both uploads and downloads. Neither direction needs a separate website to serve the file.",
        },
        "A theatre’s website is offline. A separate mail server and its Internet link still work. Can a cast member send email directly using that server?",
        "Yes, the mail service can still handle the message.",
        "No, every email must first pass through the website.",
        "The mail service can exchange messages over the working Internet link independently of the web server.",
    ),
    (9, 0, 3): (
        {
            "It calculates the score shown on the page.":
                "The scoring application works out the result. The network can carry a score without doing any arithmetic on it.",
            "It chooses the page layout and text size.":
                "The browser uses the page’s style rules and its own settings to lay out the text after the data arrives.",
        },
        "A browser receives a weather chart and draws it on screen. Which part of the process is the Internet responsible for?",
        "Moving the chart data between networks",
        "Choosing the colours for the chart",
        "The Internet carries data to the browser, while applications decide how the chart looks.",
    ),

    # URLs and DNS
    (9, 1, 0): (
        {
            "club.example.org/music":
                "The slash starts the path. Including /music asks DNS to resolve part of the resource name as well as the host.",
            "/music/list.html":
                "This is the path sent to a web server. DNS first needs the host name to find that server’s address.",
        },
        "A browser opens https://news.example/sport/today.html. Which part identifies the resource requested from the server after DNS lookup?",
        "/sport/today.html",
        "news.example",
        "Once DNS resolves news.example, the path /sport/today.html tells the server which resource the browser wants.",
    ),
    (9, 1, 1): (
        {
            "The page’s file name fixes the server’s IP address.":
                "A file name identifies a resource on the server. The same file name can be used after a move to a different address.",
            "A domain name must change whenever a server moves.":
                "A domain can stay the same when its DNS record changes. Visitors may receive different answers while caches refresh.",
        },
        "A DNS resolver can reuse an old address until 14:10. The record changes at 14:05. What could happen at 14:07?",
        "The resolver could still return the old address.",
        "The resolver must return the new address.",
        "At 14:07 the cached record still has three minutes left, so the resolver can reuse it.",
    ),
    (9, 1, 2): (
        {
            "The host name":
                "Both links name club.example. The change comes after the slash that ends the host name.",
            "The protocol":
                "The https at the start stays the same. The text after club.example selects a different resource.",
        },
        "A link changes from https://red.example/map to https://blue.example/map. Which part changes?",
        "The host name",
        "The path",
        "The host changes from red.example to blue.example while the path stays /map.",
    ),
    (9, 1, 3): (
        {
            "To find a book in the catalogue":
                "The address locates the server that runs the catalogue. Finding a book requires a separate search within that catalogue.",
            "To check a reader's password":
                "An IP address gives the browser a destination. Checking credentials is a job for the sign-in system.",
        },
        "DNS gives a browser the IP address of an online shop. What can the browser do with this result before the shopper signs in?",
        "Start a connection to the shop’s server",
        "Identify the shopper’s account",
        "The destination address locates the shop’s server and can be shared by many shoppers.",
    ),

    # Bit streaming
    (9, 2, 0): (
        {
            "Real-time streaming for both viewings":
                "The pupil chooses when to start the stored recording. The second viewing is independent of the concert’s original timing.",
            "On-demand streaming, then real-time streaming":
                "The first stream runs alongside the concert. The recording available for a later start comes second.",
        },
        "A podcast listener picks an archived episode and starts it on the bus. Playback begins while the file is still arriving. Which method is this?",
        "On-demand streaming",
        "Real-time streaming",
        "The listener starts playback of a stored episode at a time they choose, which makes it on demand.",
    ),
    (9, 2, 1): (
        {
            "The buffer grows by 2 Mbit each second.":
                "The player takes out 6 Mbit as 4 Mbit arrive each second. There are 2 Mbit fewer in the buffer after each second.",
            "Playback stays smooth once the first frame arrives.":
                "The first frame lets playback begin. The player still needs enough new data every second to keep going.",
        },
        "An audio stream receives 5 Mbit each second and uses 3 Mbit each second. The buffer has space. How does the amount buffered change in one second?",
        "It gains 2 Mbit.",
        "It loses 2 Mbit.",
        "The player adds 5 Mbit and removes 3 Mbit, leaving 2 Mbit more in the buffer.",
    ),
    (9, 2, 2): (
        {
            "The complete match is stored before it plays.":
                "The final moments have not happened yet. A small buffer can hold a few seconds of footage without storing the complete match.",
            "Every viewer starts at exactly the same time.":
                "Viewers can join partway through. What matters is that the stream continues to follow the event.",
        },
        "A viewer joins a live parade stream ten minutes late and sees the parade as it passes the camera now. Which method is being used?",
        "Real-time streaming",
        "On-demand streaming",
        "The viewer sees the event in progress even though they missed the beginning.",
    ),
    (9, 2, 3): (
        {
            "4 seconds":
                "Subtracting 2 Mbit once leaves 4 Mbit after one second. That tells you how much data remains, while the question asks for time.",
            "12 seconds":
                "Multiplication would make a faster player last longer. Each second of playback uses up another 2 Mbit from the fixed supply.",
        },
        "A music stream uses 3 Mbit/s. How much data must the player already have buffered to cover a two-second loss of connection?",
        "6 Mbit",
        "1.5 Mbit",
        "Each second needs 3 Mbit, so two seconds need 3 × 2 = 6 Mbit.",
    ),
}
