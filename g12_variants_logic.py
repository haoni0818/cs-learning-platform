"""Original parallel questions for the three declarative programming skills."""

VARIANTS = (
    # Predicates and facts
    (
        (
            (
                "A storage system records this fact. What is the predicate name?\nstores(locker, helmet).",
                "stores",
                "locker",
                "helmet",
                "Which word describes the relationship between the place and the object?",
                "stores names the relationship. Its arguments identify a location and an item.",
            ),
            (
                {
                    "locker": "locker is the first argument. It identifies the storage location.",
                    "helmet": "helmet is the second argument. It identifies the stored item.",
                },
                "Which word names the predicate in this fact?\nprints(kiosk, ticket).",
                "prints",
                "ticket",
                "prints names the relationship between the kiosk and the ticket.",
            ),
        ),
        (
            (
                "This fact gives a film, a room, a day and a time. How many arguments does screening take?\n"
                "screening(orbit, hall, wed, noon).",
                "4",
                "3",
                "5",
                "Count each value inside the parentheses once.",
                "orbit, hall, wed and noon each occupy a separate argument position.",
            ),
            (
                {
                    "3": "There are three commas. Each separates one argument from the next.",
                    "5": "Including screening adds an extra term. That word names the predicate.",
                },
                "How many arguments does this predicate have?\nempty(box).",
                "1",
                "2",
                "The only argument is box. The predicate name is empty.",
            ),
        ),
        (
            (
                "passes(Sender, Receiver) records a pass. Lowercase names are constants. Uppercase initials mark "
                "variables. Which fact records a pass from fox to owl?",
                "passes(fox, owl).",
                "passes(owl, fox).",
                "passes(fox, Owl).",
                "Identify the sender, then check that the receiver is a specific player.",
                "The sender fox comes first. The constant owl fixes the receiver in the second position.",
            ),
            (
                {
                    "passes(owl, fox).": "The first argument would make owl the sender, reversing the pass.",
                    "passes(fox, Owl).": "Owl begins with a capital letter, so the receiver could match different players.",
                },
                "In follows(Follower, Leader), lowercase names are constants. Which fact says that duck follows hen?",
                "follows(duck, hen).",
                "follows(hen, duck).",
                "The follower duck goes in the first position and the leader hen in the second.",
            ),
        ),
        (
            (
                "Uppercase initials mark variables. Lowercase arguments are constants. Which argument can take "
                "different values in this goal?\nserves(tram, Stop)",
                "Stop",
                "tram",
                "serves",
                "Check the initial letter of each argument.",
                "Stop is a variable. Each match can give a different stop for the same tram.",
            ),
            (
                {
                    "tram": "The lowercase constant tram restricts the search to one form of transport.",
                    "serves": "serves names the predicate. Only the terms inside the parentheses are arguments.",
                },
                "Uppercase initials mark variables and lowercase arguments are constants. Which argument is fixed "
                "in repairs(Worker, radio)?",
                "radio",
                "Worker",
                "The constant radio fixes the item. Worker can be bound to different people.",
            ),
        ),
    ),
    # Rules and clauses
    (
        (
            (
                "M is a variable. Which numbered clause is a rule?\n"
                "1  powered(pc).\n2  online(M) IF powered(M) AND linked(M).\n3  linked(pc).",
                "Line 2",
                "Line 1",
                "Line 3",
                "Which line requires other goals to succeed before a conclusion follows?",
                "Line 2 derives online(M) from two conditions. Lines 1 and 3 each state a fact about pc.",
            ),
            (
                {
                    "Line 1": "This line directly states that pc has power. It gives no conditions.",
                    "Line 3": "This is a fact about the connection. A rule can use the fact as evidence.",
                },
                "X is a variable. Which clause states a fact directly?",
                "frozen(lake).",
                "icy(X) IF frozen(X).",
                "The fact directly states that the lake is frozen. The rule uses IF to introduce a condition.",
            ),
        ),
        (
            (
                "How many clauses are in this knowledge base?\n"
                "baked(roll).\npacked(roll).\npacked(bun).\nready(X) IF baked(X) AND packed(X).",
                "4",
                "3",
                "5",
                "Each complete fact and each complete rule counts once.",
                "There are three facts and one rule. The two tests after IF form the body of that one rule.",
            ),
            (
                {
                    "3": "There are three facts. The rule defining ready is also a clause.",
                    "5": "AND joins conditions within a rule. It does not start a separate clause.",
                },
                "How many clauses are shown?\nripe(pear).\nripe(plum).\npick(X) IF ripe(X).",
                "3",
                "2",
                "Each ripe fact counts once. The complete rule defining pick adds one more clause.",
            ),
        ),
        (
            (
                "Which part of this rule is the head, the conclusion to be proved?\n"
                "qualifies(P) IF entered(P) AND trained(P).",
                "qualifies(P)",
                "entered(P)",
                "entered(P) AND trained(P)",
                "Which goal can this rule establish once all its tests succeed?",
                "qualifies(P) is the head. Both conditions after IF must hold for the same P.",
            ),
            (
                {
                    "entered(P)": "This is the first condition in the body. On its own it cannot establish the conclusion.",
                    "entered(P) AND trained(P)": "These two tests together make up the rule body.",
                },
                "Which part is the head of this rule?\nvisible(X) IF lit(X).",
                "visible(X)",
                "lit(X)",
                "visible(X) is the conclusion before IF. The rule checks lit(X) to prove it.",
            ),
        ),
        (
            (
                "A door D can open if that door is both unlocked and unblocked. D and E are variables. "
                "Which body enforces both checks on D?\ncan_open(D) IF ...",
                "unlocked(D) AND unblocked(D)",
                "unlocked(D) AND unblocked(E)",
                "unlocked(E) AND unblocked(D)",
                "Trace the door named in the head through each condition.",
                "Both tests use D, so the same door must satisfy both conditions.",
            ),
            (
                {
                    "unlocked(D) AND unblocked(E)": "The unblocked door E could be different from the unlocked door D.",
                    "unlocked(E) AND unblocked(D)": "This checks the lock on E. Door D might still be locked.",
                },
                "A parcel P needs both a label and a seal. P and Q are variables. Which body checks the same parcel P?",
                "labelled(P) AND sealed(P)",
                "labelled(P) AND sealed(Q)",
                "Repeating P binds both checks to one parcel. Q could match another parcel.",
            ),
        ),
    ),
    # Goals and matches
    (
        (
            (
                "stock(Shop, Item) records what a shop sells. Uppercase initials mark variables. "
                "The constant bay names a shop. Which goal finds all items sold by bay?",
                "stock(bay, I)",
                "stock(I, bay)",
                "stock(S, I)",
                "Which argument is known and which one should supply the answers?",
                "The first argument fixes the shop. The variable I in the second position matches each item sold there.",
            ),
            (
                {
                    "stock(I, bay)": "This puts bay in the item position and searches for shops instead.",
                    "stock(S, I)": "S could match any shop, so the results could include items sold elsewhere.",
                },
                "In cooks(Chef, Dish), C is a variable and soup is a dish. Which goal finds the chefs who cook soup?",
                "cooks(C, soup)",
                "cooks(soup, C)",
                "The dish goes second. C stands for each matching chef in the first position.",
            ),
        ),
        (
            (
                "Try the facts from top to bottom. What values of the variable X match the goal plays(jazz, X), "
                "in order?\nplays(rock, drums).\nplays(jazz, piano).\nplays(jazz, bass).",
                "piano, bass",
                "drums, piano, bass",
                "bass, piano",
                "Keep the first argument fixed and read the second argument of each matching fact.",
                "The first fact is for rock. The next two match jazz, giving piano and then bass.",
            ),
            (
                {
                    "drums, piano, bass": "The drums fact starts with rock. It fails the fixed first argument.",
                    "bass, piano": "Both values match, but the piano fact is tried before the bass fact.",
                },
                "Try these facts top to bottom. What is the first value of the variable Y for serves(cafe, Y)?\n"
                "serves(cafe, tea).\nserves(cafe, milk).",
                "tea",
                "milk",
                "Both facts match. The first fact binds Y to tea.",
            ),
        ),
        (
            (
                "Using only these clauses, which values of the variable G satisfy playable(G)?\n"
                "installed(orbit).\nlicensed(maze).\nlicensed(orbit).\nplayable(G) IF installed(G) AND licensed(G).",
                "orbit only",
                "maze only",
                "maze and orbit",
                "For each game, check both conditions with the same value of G.",
                "orbit has both an installation fact and a licence fact. Only a licence is recorded for maze.",
            ),
            (
                {
                    "maze only": "There is no installed(maze) fact. A licence alone cannot prove the goal.",
                    "maze and orbit": "Both games are licensed. The installation check rules out maze.",
                },
                "Using only these clauses, which values of the variable X satisfy ripe(X)?\n"
                "red(apple).\nred(pear).\nsoft(pear).\nripe(X) IF red(X) AND soft(X).",
                "pear only",
                "apple and pear",
                "Only pear occurs in both a red fact and a soft fact.",
            ),
        ),
        (
            (
                "X is a variable. Which fact matches the goal link(X, X)?\n"
                "1  link(a, b).\n2  link(c, c).\n3  link(b, a).",
                "Fact 2 only",
                "Facts 1 and 3 only",
                "All three facts",
                "Bind X to the first argument of one fact, then check the second argument of that fact.",
                "In fact 2, both occurrences of X can take the value c. The other facts have unequal arguments.",
            ),
            (
                {
                    "Facts 1 and 3 only": "Reversing a link in another fact does not make its two endpoints equal.",
                    "All three facts": "A repeated variable has one value within a match. The positions cannot vary independently.",
                },
                "The only fact is score(five, five). Does the goal score(N, N) succeed when N is a variable?",
                "Yes",
                "No",
                "Binding N to five satisfies both argument positions in the same fact.",
            ),
        ),
    ),
)

HINTS = (
    (
        "Look immediately before the opening parenthesis.",
        "Start at one for the first term and add one for each comma.",
        "Read the argument positions from left to right. Check the case of each initial.",
        "Imagine looking up several destinations for one form of transport. Which position changes?",
    ),
    (
        "Look for a head followed by a body introduced by IF.",
        "Use the full stops to locate the ends of complete clauses.",
        "Read the rule aloud as a conclusion followed by its conditions.",
        "Two different variable names could allow two different doors to pass the tests.",
    ),
    (
        "Use the predicate definition to put the known shop in the right position.",
        "Write down a result only when the genre matches. Keep the order of the facts.",
        "Make two lists of games, one for each condition. Look for names on both lists.",
        "Replace both occurrences of the variable with one value and compare the entire goal.",
    ),
)

# Each later round keeps the same four operations in each skill.
ROUNDS = (
    (
        (
            # Predicates and facts
            (
                (
                    (
                        "Both facts concern the same robot. What is the predicate name in the second fact?\n"
                        "tests(robot, sensor).\nfits(robot, wheel).",
                        "fits", "tests", "robot",
                        "Read the second clause on its own. Which word describes the relationship?",
                        "fits names the relationship in the second fact. robot and wheel are its arguments.",
                    ),
                    (
                        {
                            "tests": "tests names the predicate in the first fact. The second fact records a different action.",
                            "robot": "The same object occurs in both facts as an argument. Its role is given by the predicate.",
                        },
                        "Which predicate name is common to these facts?\nloads(van, boxes).\nloads(ship, cars).",
                        "loads", "boxes",
                        "Both facts use loads before the argument list. The vehicles and their cargo differ.",
                    ),
                ),
                (
                    (
                        "trip(Start, End, Vehicle) records a journey. How many arguments are in the following fact?\n"
                        "trip(dock, dock, ferry).",
                        "3", "2", "4",
                        "Count argument positions even when a value occurs more than once.",
                        "The start and end each occupy a position, even though both are dock. The vehicle adds a third.",
                    ),
                    (
                        {
                            "2": "There are two distinct values. The repeated place still fills two separate positions.",
                            "4": "Including the predicate name adds one to the number of arguments.",
                        },
                        "How many arguments are supplied in this fact?\nconnects(hub, hub).",
                        "2", "1",
                        "The two occurrences of hub fill separate argument positions.",
                    ),
                ),
                (
                    (
                        "reports_to(Worker, Manager) records a reporting line. Lowercase names are constants. "
                        "Uppercase initials mark variables. Which fact says that oak manages elm?",
                        "reports_to(elm, oak).", "reports_to(oak, elm).", "reports_to(Elm, oak).",
                        "Work out who reports to whom before filling the two positions.",
                        "elm is the worker and oak is the manager. Both are specified using constants.",
                    ),
                    (
                        {
                            "reports_to(oak, elm).": "This places oak in the worker position and makes elm the manager.",
                            "reports_to(Elm, oak).": "Elm is a variable. It leaves the worker unspecified.",
                        },
                        "In written_by(Title, Author), lowercase names are constants. Which fact says that sky wrote mist?",
                        "written_by(mist, sky).", "written_by(sky, mist).",
                        "The title goes first, even though the sentence starts with the author.",
                    ),
                ),
                (
                    (
                        "Uppercase initials mark variables. Lowercase arguments are constants. "
                        "Which argument will receive the shelf code when this goal succeeds?\n"
                        "location(atlas, Shelf, reference)",
                        "Shelf", "atlas", "reference",
                        "Find the argument whose value still needs to be supplied by a match.",
                        "Shelf is the only variable. The item atlas and the section reference are fixed.",
                    ),
                    (
                        {
                            "atlas": "The lowercase name atlas identifies the specific item being located.",
                            "reference": "This constant limits the search to the reference section. Its value cannot change.",
                        },
                        "In slot(mon, Room), uppercase initials mark variables. Which term can be bound by a match?",
                        "Room", "mon",
                        "Room starts with an uppercase letter. The day mon stays fixed.",
                    ),
                ),
            ),
            # Rules and clauses
            (
                (
                    (
                        "X is a variable. Which clause gives a rule for admission?\n"
                        "1  admit(sam).\n2  paid(jay).\n3  admit(X) IF paid(X).",
                        "Line 3", "Line 1", "Line 2",
                        "Two clauses use the same predicate name. Which one gives a condition for using it?",
                        "Line 3 derives admission from payment. Line 1 directly admits sam and line 2 records a payment.",
                    ),
                    (
                        {
                            "Line 1": "This is a fact about sam. It gives no test for admitting anyone.",
                            "Line 2": "The payment fact can help a rule succeed. It makes no statement about admission.",
                        },
                        "Which clause defines a rule even though both clauses use the predicate free?",
                        "free(X) IF donated(X).", "free(map).",
                        "The IF clause derives a conclusion from a condition. The map is stated to be free directly.",
                    ),
                ),
                (
                    (
                        "How many complete clauses are shown?\n"
                        "closed(pool).\nno_entry(X) IF closed(X).\nno_entry(X) IF full(X).",
                        "3", "2", "1",
                        "Separate rules can have the same head.",
                        "One fact and two separate rules make three clauses. Each rule provides a way to prove no_entry(X).",
                    ),
                    (
                        {
                            "2": "Combining the two rules because their heads match loses a clause. Each has its own body.",
                            "1": "Counting only the fact leaves out both rules. Rules are clauses too.",
                        },
                        "How many clauses define the predicate open here?\nopen(sat).\nopen(D) IF holiday(D).",
                        "2", "1",
                        "The same predicate has a fact for Saturday and a separate rule for holidays.",
                    ),
                ),
                (
                    (
                        "L and H are variables. Which expression is the head of this rule, with its arguments in order?\n"
                        "below(L, H) IF above(H, L).",
                        "below(L, H)", "above(H, L)", "below(H, L)",
                        "Keep the argument order used in the conclusion.",
                        "The rule proves below(L, H) by checking the reverse relationship above(H, L).",
                    ),
                    (
                        {
                            "above(H, L)": "This is the condition after IF. It supplies the evidence for the conclusion.",
                            "below(H, L)": "The predicate name is right, but swapping the arguments reverses the conclusion.",
                        },
                        "Which expression is the head?\nreceives(B, A) IF sends(A, B).",
                        "receives(B, A)", "receives(A, B)",
                        "The head before IF lists the recipient B first, then the sender A.",
                    ),
                ),
                (
                    (
                        "member(P) means P is a member. holds(P, pass) means P holds a pass. P and Q are variables. "
                        "Which body requires the same person P to meet both conditions?\nmay_enter(P) IF ...",
                        "member(P) AND holds(P, pass)",
                        "member(Q) AND holds(P, pass)",
                        "member(P) AND holds(Q, pass)",
                        "Follow the variable in the head into the person position of each test.",
                        "Both predicates must refer to P. The second argument of holds fixes the item as a pass.",
                    ),
                    (
                        {
                            "member(Q) AND holds(P, pass)": "The member could be Q while P holds the pass. Membership of P is unchecked.",
                            "member(P) AND holds(Q, pass)": "P is a member, but the pass could belong to someone else.",
                        },
                        "User U must be active and have access to lab. U and V are variables. Which body checks both for U?",
                        "active(U) AND access(U, lab)", "active(U) AND access(V, lab)",
                        "The user in the access check must be the same U that passed the active check.",
                    ),
                ),
            ),
            # Goals and matches
            (
                (
                    (
                        "books(Guest, Room, Day) records a booking. Uppercase initials mark variables. "
                        "Which goal finds every guest who booked loft on fri?",
                        "books(G, loft, fri)", "books(G, fri, loft)", "books(G, loft, D)",
                        "Keep the room and day fixed in the positions given by the definition.",
                        "G returns the guest. The second argument fixes the room and the third fixes the day.",
                    ),
                    (
                        {
                            "books(G, fri, loft)": "This treats fri as the room and loft as the day.",
                            "books(G, loft, D)": "D could match any day, so bookings on other days would also be returned.",
                        },
                        "Given trains(Coach, Team, Day), which goal finds the coach C of blue on mon? C and D are variables.",
                        "trains(C, blue, mon)", "trains(C, blue, D)",
                        "The third argument must specify mon to restrict the results to that day.",
                    ),
                ),
                (
                    (
                        "Try the facts from top to bottom. In what order does X get values for gate(X, east)? "
                        "X is a variable.\ngate(pine, west).\ngate(yew, east).\ngate(ash, east).",
                        "yew, ash", "ash, yew", "pine, yew, ash",
                        "Keep the order of the matching facts, even when their names are out of alphabetical order.",
                        "The first fact has west. The remaining facts supply yew first and ash next.",
                    ),
                    (
                        {
                            "ash, yew": "Alphabetical order changes the order in which the two matching facts are tried.",
                            "pine, yew, ash": "The first fact fails the direction test. Its first argument cannot be returned.",
                        },
                        "Try the facts top to bottom. Which value is returned last for the variable F in bay(F, red)?\n"
                        "bay(zed, red).\nbay(ace, red).\nbay(dot, blue).",
                        "ace", "dot",
                        "The final fact is for blue. The last matching red fact gives ace.",
                    ),
                ),
                (
                    (
                        "Only these clauses are available. Which values of the variable B satisfy ships(B)?\n"
                        "wrapped(box).\nwrapped(tin).\nlabel(tin, paid).\nlabel(box, due).\n"
                        "ships(B) IF wrapped(B) AND label(B, paid).",
                        "tin only", "box only", "box and tin",
                        "Check the second argument of each label as well as the item it belongs to.",
                        "Both items are wrapped. Only tin has a label with paid in the required position.",
                    ),
                    (
                        {
                            "box only": "The label for box records due. The rule requires paid.",
                            "box and tin": "A label by itself is insufficient. Its payment status must also match.",
                        },
                        "Using only these clauses, which value of the variable P satisfies passes(P)?\n"
                        "sat(fox).\nsat(owl).\ngrade(fox, pass).\npasses(P) IF sat(P) AND grade(P, pass).",
                        "fox", "owl",
                        "Both sat the test, but only fox has the required grade fact.",
                    ),
                ),
                (
                    (
                        "X is a variable. Which fact matches the goal path(X, hub, X)?\n"
                        "1  path(oak, hub, elm).\n2  path(oak, park, oak).\n3  path(elm, hub, elm).",
                        "Fact 3 only", "Facts 2 and 3", "Facts 1 and 3",
                        "Check the middle constant and compare the two outside positions.",
                        "Fact 3 has hub in the middle and allows X to be elm at both ends.",
                    ),
                    (
                        {
                            "Facts 2 and 3": "The endpoints in fact 2 match each other, but the middle value is park.",
                            "Facts 1 and 3": "Fact 1 uses the right middle value, but X cannot be both oak and elm.",
                        },
                        "The only fact is line(a, b, a). Does line(V, b, V) succeed if V is a variable?",
                        "Yes", "No",
                        "The two occurrences of V both match a. The fixed middle argument also matches.",
                    ),
                ),
            ),
        ),
        (
            (
                "Ignore any word that occurs inside the argument list of the requested fact.",
                "Trace the start, the destination and the transport separately.",
                "Put the person who takes instructions in the first position. Check the capital letters.",
                "Read the initials of the terms between the parentheses.",
            ),
            (
                "Distinguish an unconditional statement from a conclusion that needs a test.",
                "Mark each full stop before counting.",
                "Copy the part before IF exactly as written.",
                "Imagine one person has membership while a different person holds the required item.",
            ),
            (
                "Read each possible goal as a request. Does it restrict the search to one day?",
                "Cross out facts with the wrong direction before reading the remaining names.",
                "Try substituting each package into the full rule, including the fixed term.",
                "Substitute one value for every occurrence of the variable before comparing a fact.",
            ),
        ),
    ),
    (
        (
            # Predicates and facts
            (
                (
                    (
                        "A fact is changed to record another bird in another place. "
                        "Which word must stay the same to keep the predicate name?\nnests(robin, hedge).",
                        "nests", "robin", "hedge",
                        "Separate the relationship from the two things it relates.",
                        "nests names the relationship. Changing the bird and the place changes the arguments.",
                    ),
                    (
                        {
                            "robin": "This names the particular bird. Another bird would replace this argument.",
                            "hedge": "This names the nesting place. A new place would change the second argument.",
                        },
                        "Which word is the predicate name in this one-argument fact?\nsilent(alarm).",
                        "silent", "alarm",
                        "silent names the property being asserted about the argument alarm.",
                    ),
                ),
                (
                    (
                        "The fact below contains no commas. How many arguments does the predicate have?\navailable(fri).",
                        "1", "0", "2",
                        "A single term can form a complete argument list.",
                        "fri occupies one argument position. A comma is only needed to separate terms.",
                    ),
                    (
                        {
                            "0": "No commas are needed when just one argument is present.",
                            "2": "available is the predicate name. Only the day is supplied as an argument.",
                        },
                        "The goal is cost(book, Price). Price is a variable. How many arguments does cost have?",
                        "2", "1",
                        "A variable occupies an argument position just as a constant does.",
                    ),
                ),
                (
                    (
                        "delivery(Item, From, To) records a shipment. Lowercase names are constants and uppercase "
                        "initials mark variables. Which fact records a drum sent to port from mill?",
                        "delivery(drum, mill, port).",
                        "delivery(drum, port, mill).",
                        "delivery(Item, mill, port).",
                        "The destination is mentioned before the starting point in the sentence.",
                        "The arguments give the specific item, then the origin mill and the destination port.",
                    ),
                    (
                        {
                            "delivery(drum, port, mill).": "This describes the reverse shipment, starting at port.",
                            "delivery(Item, mill, port).": "Item is a variable. It leaves the object being shipped unspecified.",
                        },
                        "In loan(Item, User), lowercase names are constants and uppercase initials mark variables. "
                        "Which fact records that jay borrowed tent?",
                        "loan(tent, jay).", "loan(Tent, jay).",
                        "The lowercase constant tent identifies the borrowed item. Tent would be a variable.",
                    ),
                ),
                (
                    (
                        "Uppercase initials mark variables. Try these facts in order. Which argument of the goal "
                        "files(Document, public) takes a new value on the second match?\n"
                        "files(map, public).\nfiles(menu, public).",
                        "Document", "public", "files",
                        "Compare the two facts position by position. Which part changes?",
                        "Document is bound to map for the first match and to menu for the second.",
                    ),
                    (
                        {
                            "public": "Both matches have public in the second position. That constant stays fixed.",
                            "files": "This predicate name identifies the relationship in both facts. It cannot be bound as an argument.",
                        },
                        "The goal is price(bag, Amount). Uppercase initials mark variables. "
                        "Which argument receives the value ten from this fact?\nprice(bag, ten).",
                        "Amount", "bag",
                        "The second position of the goal contains the variable that matches ten.",
                    ),
                ),
            ),
            # Rules and clauses
            (
                (
                    (
                        "All the names inside parentheses are constants. Which clause is a rule?\n"
                        "1  rings(bell) IF noon(clock).\n2  noon(clock).\n3  rings(chime).",
                        "Line 1", "Line 2", "Line 3",
                        "A rule can have a fixed conclusion about one object.",
                        "Line 1 makes ringing the bell depend on the clock. Lines 2 and 3 state facts directly.",
                    ),
                    (
                        {
                            "Line 2": "This directly states a property of the clock. It is the evidence used by a rule.",
                            "Line 3": "This directly states that the chime rings. Sharing a predicate with a rule does not make it a rule.",
                        },
                        "Which is a rule about a specific place?",
                        "wet(park) IF raining(park).", "raining(park).",
                        "The condition after IF makes wet(park) a conditional conclusion even though the place is fixed.",
                    ),
                ),
                (
                    (
                        "A printer wraps one rule across several lines. How many clauses are in this knowledge base?\n"
                        "item(pin).\nusable(X) IF\n  item(X) AND\n  clean(X).\nclean(pin).",
                        "3", "5", "2",
                        "A line break does not end a clause.",
                        "The middle three lines form one rule. Together with two facts, that gives three clauses.",
                    ),
                    (
                        {
                            "5": "There are five printed lines. The rule continues until the full stop after its final condition.",
                            "2": "Counting the two facts misses the complete rule between them.",
                        },
                        "How many clauses appear here?\nopen(deck).\naccessible(X) IF\n  open(X).",
                        "2", "3",
                        "The fact ends on the first line. The other two lines together make one rule.",
                    ),
                ),
                (
                    (
                        "The head of a rule contains its full conclusion. Which expression is the head here?\n"
                        "award(P, medal) IF entered(P) AND won(P).",
                        "award(P, medal)", "award", "won(P)",
                        "Identify the conclusion together with its complete argument list.",
                        "The head states what P receives. Both the variable P and the constant medal are part of it.",
                    ),
                    (
                        {
                            "award": "That gives only the predicate name. The arguments are missing from the head.",
                            "won(P)": "This is the final condition. It helps to prove the conclusion before IF.",
                        },
                        "Which expression is the complete head?\ncolour(B, red) IF ripe(B).",
                        "colour(B, red)", "colour",
                        "The head names the predicate and supplies both arguments, including the colour constant.",
                    ),
                ),
                (
                    (
                        "runs(Service, Day) records a service running on a given day. D and E are variables. "
                        "A day D suits a trip only when bus and ferry both run that day. Which body completes the rule?\n"
                        "trip(D) IF ...",
                        "runs(bus, D) AND runs(ferry, D)",
                        "runs(bus, D) AND runs(ferry, E)",
                        "runs(bus, D) AND runs(bus, D)",
                        "Each service needs a test, and the day must be shared.",
                        "The first arguments name different services. Repeating D in both second positions fixes the same day.",
                    ),
                    (
                        {
                            "runs(bus, D) AND runs(ferry, E)": "The ferry could run on a different day E, leaving no connection on D.",
                            "runs(bus, D) AND runs(bus, D)": "Testing the bus twice leaves the ferry unchecked.",
                        },
                        "D is a variable. A venue must offer both art and music on day D. Which body requires both?",
                        "offers(art, D) AND offers(music, D)", "offers(art, D) AND offers(art, D)",
                        "The two tests name different activities and refer to the same day.",
                    ),
                ),
            ),
            # Goals and matches
            (
                (
                    (
                        "flight(Origin, Destination) records a one-way service. Capital letters denote variables. "
                        "Which goal finds all places with a direct flight into bay?",
                        "flight(O, bay)", "flight(bay, D)", "flight(O, D)",
                        "Decide whether the known place is the destination or the origin.",
                        "The flight ends at bay. O in the first position can match each origin.",
                    ),
                    (
                        {
                            "flight(bay, D)": "This finds flights leaving bay. The question asks about arrivals.",
                            "flight(O, D)": "Both positions are variables, so flights to other destinations also match.",
                        },
                        "In sends(Sender, Receiver), M is a variable. Which goal finds all senders of messages to ivy?",
                        "sends(M, ivy)", "sends(ivy, M)",
                        "The receiver is specified in the second position. The sender remains unknown.",
                    ),
                ),
                (
                    (
                        "The variable T is in the middle of the goal trip(red, T, bay). "
                        "Try these facts top to bottom. In which order are the values of T returned?\n"
                        "trip(red, noon, bay).\ntrip(red, dawn, hill).\ntrip(blue, dusk, bay).\ntrip(red, night, bay).",
                        "noon, night", "noon, dawn, night", "noon, dusk, night",
                        "A fact must match both outside arguments before its middle value is returned.",
                        "The first and last facts match both constants, giving noon followed by night.",
                    ),
                    (
                        {
                            "noon, dawn, night": "The dawn trip ends at hill. Its last argument fails to match bay.",
                            "noon, dusk, night": "The dusk trip starts with blue. Its first argument fails to match red.",
                        },
                        "Try these facts top to bottom. Which value first matches the variable X in row(a, X, b)?\n"
                        "row(a, one, c).\nrow(a, two, b).",
                        "two", "one",
                        "The first fact ends in c. The next one matches both fixed positions.",
                    ),
                ),
                (
                    (
                        "Only these clauses are available. Which values of the variable T satisfy starts(T)?\n"
                        "fuelled(van).\nchecked(bus).\nstarts(T) IF fuelled(T) AND checked(T).",
                        "No values", "van only", "van and bus",
                        "Check whether one vehicle appears in both sets of facts.",
                        "The van has fuel and the bus has been checked. Neither vehicle satisfies both conditions.",
                    ),
                    (
                        {
                            "van only": "The van passes the fuel test. There is no matching checked fact for the van.",
                            "van and bus": "Each vehicle passes a different test. AND requires both tests for one vehicle.",
                        },
                        "Using only these clauses, does open(P) have a solution for the variable P?\n"
                        "staffed(shop).\nstocked(cafe).\nopen(P) IF staffed(P) AND stocked(P).",
                        "No", "Yes",
                        "No single place has both properties. The two facts refer to different places.",
                    ),
                ),
                (
                    (
                        "N is a variable. Which facts can each supply a solution to the goal match(N, N)?\n"
                        "1  match(one, one).\n2  match(two, one).\n3  match(two, two).",
                        "Facts 1 and 3", "Fact 1 only", "All three facts",
                        "Use one value of N within a solution. A new match can give another value.",
                        "Fact 1 binds N to one in both positions. Fact 3 gives a second solution with N bound to two.",
                    ),
                    (
                        {
                            "Fact 1 only": "After the first solution, a new match can bind N to another value.",
                            "All three facts": "Fact 2 would require N to be both two and one within one solution.",
                        },
                        "With X a variable, how many different values satisfy tag(X, X) using these facts?\n"
                        "tag(a, a).\ntag(b, b).",
                        "2", "1",
                        "One solution binds X to a. A separate solution binds X to b.",
                    ),
                ),
            ),
        ),
        (
            (
                "Read the argument list as the details of one record. What names the kind of record?",
                "Count only the terms between the parentheses.",
                "Label the three positions with their roles before matching the values.",
                "Look for the uppercase initial inside the goal.",
            ),
            (
                "Check whether the truth of one statement depends on another.",
                "Count completed statements using their full stops.",
                "Locate the text before IF and keep every term in it.",
                "Try a day on which only one service runs. The intended body must fail.",
            ),
            (
                "Read each goal as a one-way journey from its first argument to its second.",
                "Cross out every fact with a different first or last argument. Keep the remaining order.",
                "Substitute one candidate into the whole body before testing the next candidate.",
                "Restart the matching process for each fact, keeping repeated variables consistent.",
            ),
        ),
    ),
)
