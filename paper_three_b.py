"""Original short checks for Cambridge 9618 Paper 3, sections 16 to 18.

Each item places its key before the distractors. The publisher orders the options.
Cards follow the skill order 1, 2, 3, 1 within each chapter.
"""

TOPICS = [
    dict(
        name="16 · System software",
        skills=[
            dict(
                name="Processes and scheduling",
                items=[
                    (
                        "A process is blocked only by a disk read. The kernel handles the completion interrupt. "
                        "Another process keeps the CPU. Where does the first process go?",
                        "Into the ready queue",
                        "Straight into the running state",
                        "Back into the blocked state",
                        "Is the first process waiting for data or for processor time now?",
                        "The read has finished, so the process can run. It is ready until the scheduler gives it the CPU.",
                    ),
                    (
                        "In round robin, A is running and B then C are waiting. A uses its whole time slice "
                        "and still needs the CPU. What happens next?",
                        "B runs and A queues behind C",
                        "A runs again and B stays at the front",
                        "C runs and A queues ahead of B",
                        "Track the front and back of the ready queue when a time slice ends.",
                        "The timer interrupt ends A's turn. A joins the back of the queue, leaving B at the front and C next.",
                    ),
                    (
                        "A has 3 ms left to run. B arrives needing 2 ms. No other jobs exist. "
                        "What does shortest remaining time scheduling do?",
                        "Pause A and run B",
                        "Finish A before starting B",
                        "Give both jobs alternating 1 ms slices",
                        "Compare the time each job still needs, even if one is already running.",
                        "B needs 2 ms and A still needs 3 ms. This scheduler can interrupt A to run the shorter job.",
                    ),
                    (
                        "Jobs P, Q and R arrived in that order while the CPU was busy. They need 5, 1 and 3 ms. "
                        "Which runs first under shortest job first?",
                        "Q",
                        "P",
                        "R",
                        "All three are waiting when the CPU becomes free. Which job takes least time?",
                        "Q takes just 1 ms. First come first served would select P because it arrived earliest.",
                    ),
                ],
            ),
            dict(
                name="Virtual memory",
                items=[
                    (
                        "An OS divides a program into separate code, data and stack regions. Each can have "
                        "a different length. Which method is this?",
                        "Segmentation",
                        "Fixed-size paging",
                        "Round robin",
                        "Does the operating system divide memory by purpose or by equal size?",
                        "Segments can follow the logical parts of a program and vary in size. Pages use a fixed size.",
                    ),
                    (
                        "An editor needs a valid page that is on disk but absent from RAM. A free frame is "
                        "available. How should the OS handle the page fault?",
                        "Load the page into the frame and update the page table",
                        "Read the empty frame as if it held the page",
                        "Remove a page from another frame before loading this one",
                        "Check whether the OS actually needs to make space first.",
                        "The OS loads the page into the free frame. It records the new mapping so the interrupted instruction can retry.",
                    ),
                    (
                        "All frames are full. Pages J, K and L were last used 2, 7 and 1 seconds ago. "
                        "Which page will a least recently used policy replace?",
                        "K",
                        "J",
                        "L",
                        "Which page has been untouched for the longest time?",
                        "K was last used 7 seconds ago, earlier than either J or L. It has been idle the longest.",
                    ),
                    (
                        "Several apps repeatedly need pages that other apps just evicted. The disk is busy "
                        "but little useful work gets done. What is happening?",
                        "Disk thrashing",
                        "A single page fault at start-up",
                        "A normal change of CPU time slice",
                        "Look for the repeated transfers that keep useful work from progressing.",
                        "The active pages do not all fit in RAM. The OS spends much of its time moving pages between memory and disk.",
                    ),
                ],
            ),
            dict(
                name="Translation and notation",
                items=[
                    (
                        "A compiler reads total + 2 and produces an identifier token, an operator token and "
                        "an integer token. Which stage did this?",
                        "Lexical analysis",
                        "Syntax analysis",
                        "Code generation",
                        "Which stage turns groups of source characters into tokens?",
                        "Lexical analysis recognises each token. Syntax analysis then checks whether the token sequence follows the grammar.",
                    ),
                    (
                        "A BNF rule reads <id> ::= <letter> <digit>. Each letter or digit is one character. "
                        "Which text matches that rule exactly?",
                        "M7",
                        "7M",
                        "M77",
                        "Check the order as well as the number of characters.",
                        "M7 has one letter then one digit. 7M starts with a digit and M77 has one extra digit.",
                    ),
                    (
                        "A calculator evaluates 8 3 − 2 × in Reverse Polish notation. What value remains on the stack?",
                        "10",
                        "2",
                        "−10",
                        "Apply each operator to the two top values. Keep their original order for subtraction.",
                        "The first operator computes 8 − 3 = 5. The next computes 5 × 2 = 10.",
                    ),
                    (
                        "A compiler replaces a calculation of 6 × 4 with the constant 24 so the program "
                        "does less work each time it runs. What is this an example of?",
                        "Optimisation",
                        "Lexical analysis",
                        "Syntax checking",
                        "The expression was already valid. What has improved?",
                        "Evaluating a constant expression during compilation avoids repeating that work at run time and preserves the result.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "A process is waiting for keyboard input. Is it ready or blocked?",
                "Blocked. It needs an input event before it can run. A ready process is only waiting for CPU time.",
            ),
            (
                "How does a page differ from a frame in a paging system?",
                "A page is a fixed-size block of virtual memory. A frame is an equal-sized slot in RAM that can hold one page.",
            ),
            (
                "Describe how an interpreter translates and runs source code.",
                "It translates one statement at a time and executes it if it is free of syntax errors. A syntax error stops execution and produces an error message. No separate executable is saved.",
            ),
            (
                "How does round robin scheduling share processor time among ready processes?",
                "Each process receives a time slice in turn. When its slice expires, a timer interrupt occurs. An unfinished process that is still ready goes to the back of the ready queue.",
            ),
        ],
    ),
    dict(
        name="17 · Security",
        skills=[
            dict(
                name="Encryption and keys",
                items=[
                    (
                        "A museum wants to send a private note to an archive using public-key encryption. "
                        "Both have verified encryption key pairs. Which key encrypts the note?",
                        "The archive's public key",
                        "The museum's public key",
                        "The archive's private key",
                        "Which organisation should be able to decrypt the note with its own private key?",
                        "The museum uses the recipient's public key. The archive keeps the matching private key to decrypt the note.",
                    ),
                    (
                        "A camera encrypts a recording with a secret key. A player decrypts it with the same "
                        "key. Which method is in use?",
                        "Symmetric encryption",
                        "Asymmetric encryption",
                        "Digital signing",
                        "Count the distinct keys used to encrypt and decrypt the recording.",
                        "Symmetric encryption uses the same secret key for both operations. A public-key system uses a pair of different keys.",
                    ),
                    (
                        "A device encrypts the message GATE OPEN and sends the encrypted result. "
                        "What is that result called before the receiver decrypts it?",
                        "Ciphertext",
                        "Plaintext",
                        "A digital certificate",
                        "Distinguish the readable input from the output of encryption.",
                        "GATE OPEN is the plaintext. Encryption produces ciphertext, which the receiver can decrypt to recover the message.",
                    ),
                    (
                        "Two laboratories have equipment for quantum key distribution. What can this "
                        "equipment establish for later encrypted communication?",
                        "A shared secret key",
                        "A digital signature on each report",
                        "A certificate for each laboratory's website",
                        "Think about what the two sites need in common for symmetric encryption.",
                        "The laboratories use quantum signals to establish a shared secret key. A separate encryption system can use that key.",
                    ),
                ],
            ),
            dict(
                name="Signatures and certificates",
                items=[
                    (
                        "A publisher wants anyone to verify its public timetable. Which key must the "
                        "publisher use to create its digital signature?",
                        "The publisher's private signing key",
                        "The publisher's public verification key",
                        "A reader's public encryption key",
                        "Which key is kept under the publisher's control?",
                        "The publisher signs with its private key. Readers can verify the signature using its trusted public key.",
                    ),
                    (
                        "A reader verifies a signed notice with the council's trusted public key. "
                        "The council controls its private key. What does the valid signature support?",
                        "The council signed these exact contents",
                        "Only the council can read the notice",
                        "Every claim in the notice is true",
                        "A signature checks origin and integrity. What can it say about the text?",
                        "The signature links the contents to the signing key. It leaves the text readable and cannot establish whether the claims are true.",
                    ),
                    (
                        "A library applies for a certificate that validates control of its web domain. "
                        "What must the certificate authority check before issuing it?",
                        "The applicant controls the requested domain",
                        "The site stores every message in encrypted form",
                        "Each library reader has a personal key pair",
                        "What exactly is the library asking the authority to certify?",
                        "The authority checks control of the requested domain before certifying the association between the name and the public key.",
                    ),
                    (
                        "A browser receives a server certificate for a theatre's website. Which two things "
                        "does the issuing authority's signature on the certificate link?",
                        "The certified domain name and a public key",
                        "The domain name and the server's private key",
                        "The public key and a visitor's session key",
                        "The certificate can be sent openly to any visitor.",
                        "The authority signs certificate data that includes the domain and public key. The server keeps its private key secret.",
                    ),
                ],
            ),
            dict(
                name="Secure connections",
                items=[
                    (
                        "A ticket app exchanges booking details with its server. Which task is a direct "
                        "use of Transport Layer Security (TLS)?",
                        "Protecting the details while they travel",
                        "Choosing which seats each visitor may reserve",
                        "Encrypting stored backups after the connection closes",
                        "Identify the part of the booking process that uses a live connection.",
                        "TLS protects data in transit between endpoints. The app manages permissions and must arrange storage protection separately.",
                    ),
                    (
                        "A browser opens a shop's site. The certificate is current and from a trusted issuer, "
                        "but covers only a different domain. What should happen?",
                        "The browser should reject the identity check",
                        "The browser should accept any site from that issuer",
                        "The browser should accept it until the expiry date",
                        "Which site did the browser intend to contact?",
                        "The host name must match a name covered by the certificate. A trusted issuer and a valid date alone cannot establish that match.",
                    ),
                    (
                        "A browser and server complete a modern TLS handshake. What normally protects the "
                        "page contents as they travel over the connection?",
                        "Symmetric encryption using traffic keys",
                        "The server's public certificate alone",
                        "A signature on the website name alone",
                        "Separate the identity check from protection of the data that follows.",
                        "The handshake establishes keys. TLS uses symmetric encryption with integrity checks to protect the data sent in each direction.",
                    ),
                    (
                        "A weather station sends sensor values over TLS. A reading arrives unchanged, "
                        "but the sensor was faulty. What can TLS establish here?",
                        "The protected data retained its integrity in transit",
                        "The temperature was measured accurately",
                        "The receiving database will keep the reading secret",
                        "Where does protection of this connection start and end?",
                        "Integrity checks cover the transmitted data. A faulty reading can still travel intact from the station to the server.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "Which key decrypts a message encrypted with a receiver's public encryption key?",
                "The receiver's matching private key. The receiver can share the public key while keeping the private key secret.",
            ),
            (
                "An artist publishes a signed image for anyone to download. What does a viewer need to verify its signature?",
                "The image, its signature and the artist's trusted public verification key. Changing the signed image invalidates the original signature.",
            ),
            (
                "Does TLS automatically protect a file after the receiving server saves it to disk?",
                "No. TLS protects the transfer. The server needs separate controls to protect the saved file.",
            ),
            (
                "Two devices use symmetric encryption. Why must both protect the shared key?",
                "Both use that secret to decrypt messages. Each device must keep it available only to authorised users or software.",
            ),
        ],
    ),
    dict(
        name="18 · Artificial intelligence",
        skills=[
            dict(
                name="Graphs and pathfinding",
                items=[
                    (
                        "A map uses one vertex per station and one edge per direct rail link. "
                        "A planner wants the route with the least riding time. What should each edge store?",
                        "Minutes to ride that link",
                        "Distance to the station in kilometres",
                        "Number of daily trains on that link",
                        "Which quantity should add up along a route?",
                        "The sum of the edge weights should equal the total riding time, so each weight needs to be a duration.",
                    ),
                    (
                        "Dijkstra's algorithm has three unvisited vertices left. Their tentative distances "
                        "from the start are P = 6, Q = 4 and R = 5. Which is visited next?",
                        "Q",
                        "P",
                        "R",
                        "Compare the current distances from the start.",
                        "Dijkstra's algorithm selects the unvisited vertex with the smallest tentative distance. Q has the minimum of 4.",
                    ),
                    (
                        "A path to B currently costs 8. Dijkstra's algorithm reaches A at cost 3 and "
                        "examines the edge from A to B of cost 2. What is B's new cost?",
                        "5",
                        "2",
                        "8",
                        "Calculate the cost of the whole route via A before comparing it with 8.",
                        "The route via A costs 3 + 2 = 5. Since 5 is lower than 8, B's tentative distance falls to 5.",
                    ),
                    (
                        "A* has two candidates. P costs 2 so far with 5 estimated to go. Q costs 4 so far "
                        "with 1 estimated to go. Which does A* select next?",
                        "Q",
                        "P",
                        "Both have equal priority",
                        "For each candidate, combine the cost so far with the estimate to the goal.",
                        "P scores 2 + 5 = 7 and Q scores 4 + 1 = 5. A* selects the lower estimated total, so Q is next.",
                    ),
                ],
            ),
            dict(
                name="Learning from examples",
                items=[
                    (
                        "A fruit sorter learns from photos, each labelled ripe or unripe by an expert. "
                        "Which learning method uses these labels as targets?",
                        "Supervised learning",
                        "Unsupervised clustering",
                        "Reinforcement learning",
                        "What information accompanies every training photo?",
                        "Each example has a known target class. Training can compare the model's prediction with that label.",
                    ),
                    (
                        "A music app groups tracks by patterns in tempo and pitch. It receives no genre "
                        "labels or rewards. Which approach fits?",
                        "Unsupervised learning",
                        "Supervised classification",
                        "Reinforcement learning",
                        "Is the app trying to reproduce supplied answers or discover groups?",
                        "The groups emerge from similarities in the data. No target category is supplied for any track.",
                    ),
                    (
                        "A robot learns by trial in a maze. It earns a reward for reaching the exit "
                        "and a penalty for each move. Which method fits?",
                        "Reinforcement learning",
                        "Supervised classification",
                        "Unsupervised clustering",
                        "The robot receives feedback after actions, with no examples of the best route.",
                        "Reinforcement learning uses rewards from actions to improve later choices. A per-move penalty favours shorter successful routes.",
                    ),
                    (
                        "A bike shop records journey lengths and actual travel times. It wants "
                        "to predict the time in minutes for a new length. Which task fits?",
                        "Regression",
                        "Classification",
                        "Clustering",
                        "Consider whether the required output is a numerical estimate or a category.",
                        "Regression learns a relationship between length and travel time to predict a numerical value for a new trip.",
                    ),
                ],
            ),
            dict(
                name="Neural networks",
                items=[
                    (
                        "A neuron receives inputs 1 and 2 with respective weights 3 and 1. It has zero bias. "
                        "What is its weighted sum before activation?",
                        "5",
                        "3",
                        "7",
                        "Pair each input with its own weight, multiply the pairs, then add.",
                        "The first input contributes 1 × 3 = 3. The second contributes 2 × 1 = 2. Their sum is 5.",
                    ),
                    (
                        "An image model learns edges in early hidden layers and more complex shapes in "
                        "later layers. Which feature makes it a deep neural network?",
                        "Multiple hidden layers",
                        "A large number of input pixels",
                        "Many labelled training images",
                        "Consider the structure of the model itself.",
                        "Depth comes from successive layers of learned processing. Each layer can combine features from earlier layers.",
                    ),
                    (
                        "During training, a network predicts 6 when the target is 8. What does backpropagation "
                        "help calculate before the weights are updated?",
                        "How changing each weight affects the error",
                        "The label to assign to every unseen example",
                        "A replacement target for this training example",
                        "The target is already known. Which adjustable parts of the network contributed to the error?",
                        "Backpropagation works backwards through the layers to calculate error gradients. Training uses these to adjust weights.",
                    ),
                    (
                        "A camera uses a trained network with fixed weights to identify a new bird photo. "
                        "What happens during this prediction?",
                        "The input passes through layers to produce an output",
                        "The network first needs the correct label for the photo",
                        "The network adjusts its weights using a known error",
                        "This is a prediction step. Does the model need a training error here?",
                        "A forward pass uses the learned weights to produce a prediction. It needs no target label or weight update.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "What do the vertices, edges and weights of a road graph represent?",
                "A vertex represents an entity such as a town. An edge connects two vertices and represents a road. Its weight represents a cost such as travelling time.",
            ),
            (
                "A model learns from past sales to predict tomorrow's revenue. Is the target a class or a regression value?",
                "A regression value. The target is a numerical amount, whereas predicting high or low sales would use categories.",
            ),
            (
                "How does a supervised neural network use a training example with a known target?",
                "The output is compared with the target to find the error. Backpropagation calculates how the weights contributed to that error. The weights are adjusted to reduce the error.",
            ),
            (
                "How does A* decide which node to expand next?",
                "Choose an open node with the smallest f(n) = g(n) + h(n). Here g is the best known cost from the start to n and h estimates the remaining cost from n to the goal.",
            ),
        ],
    ),
]
