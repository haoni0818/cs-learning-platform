"""Server-side Chapter 2 checks for the first five communication topics.

Ranges refer to the verified whole-question PNG. Each task checks one
field or one idea in the printed part. Options and explanations are new.
"""

from network_papers import field_check, choice_check


DRILLS = (
    field_check(
        1, "w21_11_q8", "(a)", 0, .118,
        "A school connects rooms in one building. What type of network is this? Enter three letters.",
        ("LAN", "local area network"),
        "Look at the distance between the computers the school is connecting.",
        "LAN fits because the network serves a single building. The school can connect "
        "those rooms without leasing a link between distant sites.",
        "aa608dff2a5e60d49e1b061c5e20223d5948fa7faf51474426b94f01b7849e18",
        skill=0,
    ),
    choice_check(
        1, "s23_12_q1", "(a)", 0, .049,
        "Which example gives one benefit of the company’s LAN?",
        ("Several desks can send jobs to one printer.",
         "A faster PC lends its spare RAM to every other PC.",
         "A document saved locally is backed up on each PC by default."),
        "Think about a piece of equipment the company would otherwise buy several times.",
        "Staff can share a network printer. Pooling memory or automatically making backup "
        "copies would need extra software and configuration.",
        "e72580877fe6f66ba412e46d812c90f35bae0ce38dc565797439461950ca4ed7",
        skill=1,
    ),
    choice_check(
        2, "s21_11_q4", "(a)", 0, .046,
        "The friends use a peer-to-peer network. How can they share files?",
        ("Each PC can request a file and offer its own files.",
         "One dedicated computer must serve every file.",
         "A computer can host files only if it never requests them."),
        "Consider whether a computer’s role can change when the direction of a request changes.",
        "The peers have equal status. A PC can supply a file to a friend and then request "
        "a different file from that same friend.",
        "7fa4a7bf34b77f60ba6675eb5d2fb6e5612ae8b90b67863dd8c44f1a1baadeb1",
        skill=1,
    ),
    field_check(
        2, "s23_13_q2", "(c)", .396, .442,
        "In this thin-client system, which computer runs the application? Enter client or server.",
        ("server", "the server", "central server", "application server", "remote server", "the remote server"),
        "Separate the work of displaying a result from the work of calculating it.",
        "The server runs the application and computes the result. The thin client sends "
        "the user’s request and displays the response.",
        "ef9248fde79db53054a21a817a61ad14fb773542c8e3500b819d6078b212418e",
        skill=2,
    ),
    field_check(
        3, "s24_11_q8", "(a)", 0, .32,
        "Which topology uses one shared backbone cable? Type the column heading for row 2.",
        ("bus", "bus topology"),
        "Compare a shared length of cable with a box that has a separate port for each device.",
        "Bus is the correct column. Each device taps into one shared backbone cable. "
        "A star has separate links to a central device.",
        "4842b21c39e6e6e8a02fdd1f7c6676e8ad3568f73a1411629c933acc52d6beb7",
        skill=0,
    ),
    field_check(
        3, "w21_12_q3", "(b)(i)", .4, .544,
        "Each device connects to the same router. Name the topology.",
        ("star", "star topology", "star network"),
        "Sketch a line from each device to the equipment it connects to, even for wireless links.",
        "The layout is a star. Each device has its own connection to the same router, "
        "which forms the central point.",
        "6bd7a65c7e88ee9cad6929fd0f3fb7d59da61d0c3ddef139c443e7a0cab1b84c",
        skill=1,
    ),
    field_check(
        4, "s22_12_q9", "(a)", 0, .484,
        "Fill the first missing device name. It forwards IP packets between networks.",
        ("router", "a router", "network router", "ip router"),
        "Think of the device a computer uses as its default gateway.",
        "A router uses a packet’s destination IP address to choose where to forward it. "
        "It can connect two separate IP networks.",
        "28c29d875799f6fff04eee4ae786ccdc7a398a4fbe74bc901269772077c66a4f",
        skill=2,
    ),
    # The printed question also credits the server with a suitable reason.
    # Specify the switch's role so this single-field exercise is unambiguous.
    field_check(
        4, "w22_12_q10", "(b)(i)", 0, .552,
        "For (b)(i), choose the device that all four computers connect to directly. "
        "Type its label from the diagram.",
        ("switch", "the switch", "network switch", "ethernet switch"),
        "Complete the star in your head. Which device will have a link to each PC?",
        "The switch sits at the centre of this star and can forward each PC’s frames to the router. "
        "A server acting as a proxy would need a different justification.",
        "a87166cd2dfe1f49bc8f5f1215a1904d985f6b9cca4191ba102146f22b9a814b",
        skill=0,
    ),
    choice_check(
        5, "w25_13_q4", "(a)", 0, .092,
        "Which example gives a benefit specific to using wireless in this office?",
        ("A laptop user can move between desks without reconnecting a cable.",
         "Colleagues can use a shared folder on the office server.",
         "A manager can grant different file permissions to each team."),
        "Two of these features would work just as well over an Ethernet cable.",
        "Wireless lets the user move within coverage without a network lead. Both shared "
        "folders and file permissions work with wired connections too.",
        "cf3b794d450065b340008a755c451838d802409a584dcd4e7ffd19075756dc6a",
        skill=1,
    ),
    choice_check(
        5, "w22_13_q7", "(b)", .331, .389,
        "What advantage can a satellite link offer over a copper cable?",
        ("A remote site can connect without a copper line running to it.",
         "The longer signal path reduces the time to receive a reply.",
         "The radio link suffers less signal loss during heavy rain."),
        "Imagine connecting a research station far from the nearest town.",
        "A satellite can reach a site where there is no cable route. Distance can add delay, "
        "and heavy rain can weaken a radio signal.",
        "d06047ce143fc883636182e8c08c18c15847a74c07e137cfd20c87bfe5f7631c",
        skill=2,
    ),
)
