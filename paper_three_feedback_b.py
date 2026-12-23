"""Original feedback and short transfer checks for Paper 3 chapters 16 to 18.

Each key identifies the chapter, skill and question in paper_three_b. Match
distractors by exact wording so that feedback follows the shuffled choice.
"""

FEEDBACK = {
    # Processes and scheduling
    (16, 0, 0): (
        {
            "Straight into the running state":
                "The CPU is still running another process. Finishing a disk read does not give this one the CPU.",
            "Back into the blocked state":
                "A blocked process still needs an event to happen. The disk has already supplied the data.",
        },
        "A print job needs a reply from the printer before it can continue. The CPU is free but the reply has yet to arrive. Is the job ready?",
        "No, it is blocked",
        "Yes, it can run",
        "Free processor time cannot supply the missing reply.",
    ),
    (16, 0, 1): (
        {
            "A runs again and B stays at the front":
                "A has spent its whole turn. Giving A a second turn now would make the waiting jobs skip theirs.",
            "C runs and A queues ahead of B":
                "B was ahead of C. Ending A’s turn leaves the two waiting jobs in their original order.",
        },
        "In round robin, X is running and Y then Z are waiting. X finishes its task early. Who gets the CPU next?",
        "Y",
        "Z",
        "Y is first in the queue. X has finished, so it does not rejoin the queue.",
    ),
    (16, 0, 2): (
        {
            "Finish A before starting B":
                "The scheduler can interrupt a running job. Compare the remaining times again when B arrives.",
            "Give both jobs alternating 1 ms slices":
                "Fixed turns belong to round robin. Here the decision depends on how much work each job has left.",
        },
        "Under shortest remaining time, a running job has 1 ms left when a new job needing 4 ms arrives. Which runs now?",
        "The running job",
        "The new job",
        "Only the time still needed matters. The running job can finish sooner.",
    ),
    (16, 0, 3): (
        {
            "P":
                "P arrived first but also needs the most CPU time. Arrival order alone would favour P.",
            "R":
                "R is shorter than P. Check the remaining duration before choosing the shortest of all three.",
        },
        "A CPU becomes free with two jobs waiting. X arrived first and needs 6 ms. Y needs 2 ms. Which policy would choose X?",
        "First come first served",
        "Shortest job first",
        "X leads by arrival time, while Y has the shorter run time.",
    ),

    # Virtual memory
    (16, 1, 0): (
        {
            "Fixed-size paging":
                "Each page would have the same capacity. These regions can grow to different sizes.",
            "Round robin":
                "Round robin divides CPU time into turns. The question describes how a program occupies memory.",
        },
        "A program is split into equal 4 KiB blocks. Each block fits any free slot of the same size in RAM. What is the RAM slot called?",
        "A frame",
        "A page",
        "A frame is the physical space in RAM. A page is the block placed there.",
    ),
    (16, 1, 1): (
        {
            "Read the empty frame as if it held the page":
                "An available frame is just space. It does not yet contain the editor’s data.",
            "Remove a page from another frame before loading this one":
                "Eviction makes space. Check whether any frame is already free before removing useful data.",
        },
        "A required page is on disk and absent from RAM. Every frame is occupied. Must the OS free a frame to load the page?",
        "Yes",
        "No",
        "The incoming page needs a frame. This time there is no free one.",
    ),
    (16, 1, 2): (
        {
            "J":
                "J was used only 2 seconds ago. One of the other pages has waited longer since its last use.",
            "L":
                "A gap of 1 second makes L the most recently used page. Check which end of the time scale to use.",
        },
        "Until now X was the least recently used of pages X and Y. The CPU has just read X. Which page would be replaced next under that policy?",
        "Y",
        "X",
        "Reading X makes it the most recent of the two, so Y has been idle longer.",
    ),
    (16, 1, 3): (
        {
            "A single page fault at start-up":
                "An initial page load ends when the data arrives. Here the same pages keep leaving and returning.",
            "A normal change of CPU time slice":
                "A timer can switch jobs without moving pages to disk. Look at what keeps the disk busy.",
        },
        "Three apps compete for frames. Closing one lets the others keep all their active pages in RAM. What should happen to disk paging?",
        "It should decrease",
        "It should increase",
        "The remaining apps can reuse pages in RAM instead of repeatedly loading them from disk.",
    ),

    # Translation and notation
    (16, 2, 0): (
        {
            "Syntax analysis":
                "A syntax check needs a sequence of tokens to examine. The compiler is still forming those tokens.",
            "Code generation":
                "Code generation produces instructions for a target machine. An identifier token is still a source symbol.",
        },
        "A compiler has already formed tokens. It now rejects a closing bracket with no matching opening bracket. Which stage found the problem?",
        "Syntax analysis",
        "Code generation",
        "The bracket is a valid token but its position breaks the grammar.",
    ),
    (16, 2, 1): (
        {
            "7M":
                "The two characters have the required types in reverse order. Read the rule from left to right.",
            "M77":
                "The rule allows one digit. It contains no instruction to repeat that digit position.",
        },
        "The rule <tag> ::= <digit> <letter> <letter> uses one character per symbol. Which string fits exactly?",
        "4AB",
        "44B",
        "The second position must contain a letter, so the second 4 in 44B breaks the rule.",
    ),
    (16, 2, 2): (
        {
            "2":
                "The 2 is a new operand. The earlier subtraction has already left a value for it to multiply.",
            "−10":
                "For subtraction, the first value popped is the right operand. Keep the earlier value on the left.",
        },
        "A stack calculator reads 9 4 − in Reverse Polish notation. Which calculation does it perform?",
        "9 − 4",
        "4 − 9",
        "The calculator pops 4 first and subtracts it from the next value, 9.",
    ),
    (16, 2, 3): (
        {
            "Lexical analysis":
                "Recognising each number and operator as a token would leave the multiplication to be carried out.",
            "Syntax checking":
                "The original calculation was already valid. A grammar check alone would leave it unchanged.",
        },
        "A compiler knows nothing about input n. Which whole expression can it replace with a single number before the program runs?",
        "8 + 2",
        "8 + n",
        "Both values in 8 + 2 are fixed. The other expression depends on the input.",
    ),

    # Encryption and keys
    (17, 0, 0): (
        {
            "The museum's public key":
                "The matching private key belongs to the museum. Think about who needs to read the note.",
            "The archive's private key":
                "The archive keeps this key secret. It cannot be the key it distributes to senders.",
        },
        "A clinic receives a file encrypted with the clinic’s verified public encryption key. Whose private key is needed to read it?",
        "The clinic’s",
        "The sender’s",
        "The clinic holds the private key that matches the public key used for this file.",
    ),
    (17, 0, 1): (
        {
            "Asymmetric encryption":
                "That would use two different, related keys. Compare the keys held by the camera and the player.",
            "Digital signing":
                "A signature helps verify a recording’s origin and integrity. The player here is recovering private content.",
        },
        "A school shares an encryption key openly and keeps a different, matching key private for decryption. Which method is this?",
        "Asymmetric encryption",
        "Symmetric encryption",
        "The school uses a pair of different keys, each with its own role.",
    ),
    (17, 0, 2): (
        {
            "Plaintext":
                "Plaintext is the message available before encryption and again after successful decryption.",
            "A digital certificate":
                "A certificate links an identity to a public key. It is not the encrypted form of a command.",
        },
        "A tablet successfully decrypts a private message and displays the words MEET AT NOON. What are the displayed words called?",
        "Plaintext",
        "Ciphertext",
        "Decryption has recovered the readable message.",
    ),
    (17, 0, 3): (
        {
            "A digital signature on each report":
                "A signature is created for specific content. The laboratories are preparing before exchanging any reports.",
            "A certificate for each laboratory's website":
                "A certificate authority checks an identity and certifies a public key. No website is being certified here.",
        },
        "Two sites have established a secret key using quantum key distribution. Has that step alone encrypted the next video call?",
        "No, the call still needs encryption",
        "Yes, the video is already encrypted",
        "Establishing a key and using it to encrypt the video are separate operations.",
    ),

    # Signatures and certificates
    (17, 1, 0): (
        {
            "The publisher's public verification key":
                "Every reader can obtain this key. Readers use it to check a signature someone else created.",
            "A reader's public encryption key":
                "This key is for sending private content to one reader. The timetable must be verifiable by everyone.",
        },
        "A club signs a fixture list. You have the list and its signature. Which of the club’s keys should you obtain to verify it?",
        "Its trusted public verification key",
        "Its private signing key",
        "The club keeps the signing key private and makes its verification key available to readers.",
    ),
    (17, 1, 1): (
        {
            "Only the council can read the notice":
                "A signed notice can be displayed in public. Signing does not restrict who can read it.",
            "Every claim in the notice is true":
                "The council could sign a notice containing a typing error. Verification does not check the facts.",
        },
        "An organiser signs an incorrect start time by mistake. Can the unchanged announcement still have a valid signature?",
        "Yes",
        "No",
        "The signature covers the exact text the organiser signed, including the mistake.",
    ),
    (17, 1, 2): (
        {
            "The site stores every message in encrypted form":
                "Storage settings concern saved data. They do not show who controls a domain.",
            "Each library reader has a personal key pair":
                "The applicant is the website operator. A reader’s keys say nothing about the operator’s domain.",
        },
        "A college wants a trusted third party to certify its website’s public key for its domain. Who issues that certificate?",
        "A certificate authority",
        "A visiting student",
        "The authority checks the applicant’s control of the domain and signs the certificate.",
    ),
    (17, 1, 3): (
        {
            "The domain name and the server's private key":
                "Visitors can read the certificate. The server’s private key must remain secret.",
            "The public key and a visitor's session key":
                "The same certificate can be shown to many visitors. Each connection has its own session keys.",
        },
        "Two browsers connect to the same secure site using different session keys. Can the server present the same valid certificate to both?",
        "Yes",
        "No",
        "The certificate identifies the site and its public key independently of any one session.",
    ),

    # Secure connections
    (17, 2, 0): (
        {
            "Choosing which seats each visitor may reserve":
                "The booking application applies seat permissions. A protected connection can carry either decision.",
            "Encrypting stored backups after the connection closes":
                "A backup is data at rest. Its protection depends on how it is stored after the transfer.",
        },
        "A gallery uses TLS to send photos to a customer. Which step falls within the protection of that connection?",
        "Transferring the photo data",
        "Storing a downloaded photo on a laptop",
        "TLS protects data between the two endpoints during the transfer.",
    ),
    (17, 2, 1): (
        {
            "The browser should accept any site from that issuer":
                "One issuer can certify many unrelated sites. Check the specific name on this certificate.",
            "The browser should accept it until the expiry date":
                "The dates show when a certificate is valid. They cannot establish which site it identifies.",
        },
        "A trusted certificate names only library.example and is within its validity period. Which address passes the name check?",
        "library.example",
        "catalogue.example",
        "The certificate names library.example only. It does not cover catalogue.example.",
    ),
    (17, 2, 2): (
        {
            "The server's public certificate alone":
                "The certificate helps authenticate the server. It is public, so it cannot serve as a secret traffic key.",
            "A signature on the website name alone":
                "A signature on the name covers that name. It cannot provide confidentiality for the page data.",
        },
        "A secure chat connection has established its traffic keys. What does it use to encrypt a long stream of messages?",
        "Symmetric encryption",
        "Certificate validation",
        "The endpoints use traffic keys for the message data. Certificate validation checks identity.",
    ),
    (17, 2, 3): (
        {
            "The temperature was measured accurately":
                "The sensor made its measurement before the transfer began. A secure connection cannot calibrate it.",
            "The receiving database will keep the reading secret":
                "Database access happens after delivery. It requires separate controls on the receiving system.",
        },
        "A cashier types the wrong price. The server receives exactly that price over TLS. Which property held during the transfer?",
        "Data integrity",
        "Price accuracy",
        "The transmitted value arrived unchanged, even though it was entered incorrectly.",
    ),

    # Graphs and pathfinding
    (18, 0, 0): (
        {
            "Distance to the station in kilometres":
                "A longer express route can be faster than a short stopping service. Kilometres alone miss that difference.",
            "Number of daily trains on that link":
                "Frequency tells you how often a train runs. It gives no duration for the ride.",
        },
        "A driver wants to minimise the total toll paid on a journey. Each road is one edge. What weight belongs on each edge?",
        "The toll on that road",
        "The speed limit on that road",
        "Adding the individual tolls gives the total payment for a route.",
    ),
    (18, 0, 1): (
        {
            "P":
                "P has the largest tentative distance. Dijkstra’s algorithm starts with the lowest available cost.",
            "R":
                "R is cheaper than P, but there is another unvisited vertex whose tentative distance is smaller.",
        },
        "In Dijkstra’s algorithm, X at distance 1 is already visited. Of the two unvisited vertices Y at 7 and Z at 3, which comes next?",
        "Z",
        "Y",
        "Compare only the unvisited vertices. The distance of 3 is smaller than 7.",
    ),
    (18, 0, 2): (
        {
            "2":
                "That covers only the edge from A to B. Include the cost of reaching A from the start.",
            "8":
                "That is the earlier estimate. Check if the route through A offers a lower total.",
        },
        "A vertex has tentative distance 4. A new route reaches it at cost 3 + 2. Which distance should Dijkstra’s algorithm keep?",
        "4",
        "5",
        "The new route costs 5, so it cannot improve the existing distance of 4.",
    ),
    (18, 0, 3): (
        {
            "P":
                "P costs less to reach, but its remaining journey looks longer. Include both parts of the journey.",
            "Both have equal priority":
                "The saving so far and the difference in estimated costs to go are different sizes. Add each pair.",
        },
        "A* reaches X at cost 1 with 3 estimated to go. It reaches Y at cost 3 with 1 estimated to go. Are their estimated totals equal?",
        "Yes",
        "No",
        "The two estimates are 1 + 3 and 3 + 1. Both total 4.",
    ),

    # Learning from examples
    (18, 1, 0): (
        {
            "Unsupervised clustering":
                "Clustering discovers groups without target classes. The expert has already supplied a class for each photo.",
            "Reinforcement learning":
                "The expert gives the correct category with each image. There is no reward for taking an action.",
        },
        "A system learns from emails marked spam or genuine. Which part of each training example supplies the target?",
        "The attached category",
        "The number of words in the email",
        "The category is what the system should predict. Word count can be an input.",
    ),
    (18, 1, 1): (
        {
            "Supervised classification":
                "Tempo and pitch describe a track. Neither tells the model the correct genre to predict.",
            "Reinforcement learning":
                "The app has no feedback on whether an action earned a good or bad result.",
        },
        "A library has unlabelled borrowing records and wants to discover groups of readers with similar habits. Which task fits?",
        "Clustering",
        "Predicting a supplied category",
        "The library wants groups to emerge from the patterns in its records.",
    ),
    (18, 1, 2): (
        {
            "Supervised classification":
                "The robot gets a score for its actions. Nobody supplies the correct move at each junction.",
            "Unsupervised clustering":
                "The robot is choosing moves to reach a goal. Grouping similar maze positions alone cannot rate those moves.",
        },
        "A game agent gets 10 points for winning and loses 1 per move. Which winning game earns the greater total reward?",
        "A game lasting 3 moves",
        "A game lasting 5 moves",
        "Both wins earn 10 points. Three moves incur a smaller penalty than five.",
    ),
    (18, 1, 3): (
        {
            "Classification":
                "A category such as short or long would suit classification. The shop wants a duration in minutes.",
            "Clustering":
                "Grouping similar journeys gives groups, while the recorded travel times supply values to predict.",
        },
        "A model learns from trips labelled on time or late. It must choose one of those two labels for a new trip. What is the task?",
        "Classification",
        "Regression",
        "The output is one of two categories, even if the input includes numerical journey times.",
    ),

    # Neural networks
    (18, 2, 0): (
        {
            "3":
                "Adding the inputs ignores their weights. The first input alone contributes 3 before the second is included.",
            "7":
                "Swapping the weights would give 1 × 1 + 2 × 3. Keep each weight paired with its own input.",
        },
        "A neuron has zero bias. The inputs 3 and 2 have weights 0 and 2 respectively. What is the weighted sum before activation?",
        "4",
        "7",
        "The first input contributes 3 × 0 = 0. The second contributes 2 × 2 = 4.",
    ),
    (18, 2, 1): (
        {
            "A large number of input pixels":
                "A high-resolution image can feed a network with just one hidden layer. Count the layers in sequence.",
            "Many labelled training images":
                "The number of examples describes the training set. It does not change the structure of the network.",
        },
        "Network X has one hidden layer of 100 neurons. Y has three hidden layers of 10 neurons each. Which network is deeper?",
        "Y",
        "X",
        "Y has more successive hidden layers even though it has fewer hidden neurons overall.",
    ),
    (18, 2, 2): (
        {
            "The label to assign to every unseen example":
                "A prediction for a new example requires that example as input. The current step uses a known training error.",
            "A replacement target for this training example":
                "The target is the reference for measuring error. Training adjusts the model to approach that reference.",
        },
        "A network predicts 4 for a training example whose known target is 7. Which should training adjust to improve the prediction?",
        "The network’s weights",
        "The example’s known target",
        "The target stays fixed. The error guides changes to the weights.",
    ),
    (18, 2, 3): (
        {
            "The network first needs the correct label for the photo":
                "The bird’s identity is what the camera is trying to predict. A label would help evaluate the prediction later.",
            "The network adjusts its weights using a known error":
                "Weight updates are a training step. The camera is using the weights it has already learned.",
        },
        "A trained model reads a new handwritten digit using fixed weights. Does it need backpropagation just to predict the digit?",
        "No",
        "Yes",
        "A forward pass produces a prediction. Backpropagation helps during training.",
    ),
}
