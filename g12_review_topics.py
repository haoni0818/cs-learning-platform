"""Short programming checks for G12. Keep topic, skill and item order stable.

The first answer in each tuple is correct before the public build shuffles it.
Each topic's four cards cover skill offsets 0, 1, 2 and one further example.
"""

TOPICS = [
    dict(
        name="Python OOP",
        skills=[
            dict(
                name="Classes and constructors",
                items=[
                    (
                        "The Python class Kite has an initialiser __init__(self, colour, size). Which call creates a red kite of size 3?",
                        'Kite("red", 3)',
                        'Kite(self, "red", 3)',
                        'Kite(3, "red")',
                        "Which argument does Python supply when it calls the initialiser?",
                        "Python passes the new instance as self. The two arguments you supply bind to colour and size, in that order.",
                    ),
                    (
                        "Inside a drone’s __init__(self, speed) method, which line saves speed as a public attribute of this particular drone?",
                        "self.speed = speed",
                        "speed = speed",
                        "speed = self.speed",
                        "Look at what receives the value on the left of the assignment.",
                        "Assigning to self.speed writes to the drone. A bare speed is a local name inside this method.",
                    ),
                    (
                        "Each new Lamp starts with its own self.level = 1. What does this code display?\n"
                        "a = Lamp()\nb = Lamp()\na.level = 4\nprint(b.level)",
                        "1",
                        "4",
                        "5",
                        "Count the calls to Lamp(). Which instance does the final assignment change?",
                        "The two calls create separate lamps. Only a receives the new level, so b still has its starting value.",
                    ),
                    (
                        "A robot starts at x = 2. Its move() method adds 1 to its own x. What does this code display?\n"
                        "r = Robot()\ns = r\ns.move()\nprint(r.x)",
                        "3",
                        "2",
                        "1",
                        "How many times does the code call Robot()?",
                        "Both names refer to the same robot. The move through s changes the x value that r sees from 2 to 3.",
                    ),
                ],
            ),
            dict(
                name="Private data and getters",
                items=[
                    (
                        "A Sensor stores self.__reading. Inside the same class, which getter body lets a caller use the number in a calculation?",
                        "return self.__reading",
                        "print(self.__reading)",
                        "return self.reading",
                        "Check both the attribute spelling and how a value reaches the caller.",
                        "A return statement sends the stored number to the caller. Printing alone leaves the caller with None. The underscores are part of the name.",
                    ),
                    (
                        "A Python method get_cost(self) returns an integer. Which expression calls it on the object trip and doubles the result?",
                        "trip.get_cost() * 2",
                        "trip.get_cost * 2",
                        "trip.get_cost(trip) * 2",
                        "What do the parentheses do after a method name?",
                        "Calling the bound method with () supplies trip as self automatically. Its integer result can then be multiplied.",
                    ),
                    (
                        "Inside a class, a constructor sets self.__code = 7. A getter later runs return self.__code. What does the double underscore do here in Python?",
                        "Python rewrites the attribute name using the class name.",
                        "Python makes the value read-only after construction.",
                        "Python shares the attribute across every instance.",
                        "Consider how Python distinguishes similarly named attributes in a subclass.",
                        "Python applies name mangling. A method in the same class can still read or change that attribute on its own instance.",
                    ),
                    (
                        "An object named timer stores 9 seconds. Its get_seconds() method prints 9 and then ends without a return statement. What is stored in result after this line?\n"
                        "result = timer.get_seconds()",
                        "None",
                        "9",
                        'The string "9"',
                        "Follow the value assigned to result separately from the screen output.",
                        "The console shows 9. A Python method that reaches its end without an explicit return value gives the caller None.",
                    ),
                ],
            ),
            dict(
                name="Validated setters",
                items=[
                    (
                        "A volume setter receives an integer value. Which Python condition accepts every integer from 0 to 10 inclusive and rejects all others?",
                        "0 <= value <= 10",
                        "0 < value < 10",
                        "value >= 0 or value <= 10",
                        "Try the two boundaries and a value just outside the range.",
                        "The chained comparison checks both inclusive bounds. The strict test excludes the endpoints and the or test even accepts 11.",
                    ),
                    (
                        "A seat setter accepts integers 1 to 8. It returns False on rejection and keeps the previous seat. Starting at 2, set_seat(6) runs, then set_seat(9). What remains stored?",
                        "6",
                        "2",
                        "9",
                        "Write the stored seat after each call, even if a call fails.",
                        "The first call saves 6. The second rejects 9, so the most recently accepted seat survives.",
                    ),
                    (
                        "A setter must leave the previous fan speed untouched when a value is invalid. Which order achieves this without saving a backup?",
                        "Test the input, then assign only if valid.",
                        "Assign first, then return False if invalid.",
                        "Reset to zero, then test and assign if valid.",
                        "At what point could the previous value be lost?",
                        "Validation before assignment keeps the old speed available on failure. Returning False cannot undo an earlier assignment.",
                    ),
                    (
                        "A setter should accept integers 1 to 5 inclusive. Its test is 1 <= n < 5. Which single input exposes the error?",
                        "5",
                        "1",
                        "6",
                        "Find a value where the written condition and the specification disagree.",
                        "The upper bound excludes 5 even though the specification accepts it. Both versions accept 1 and reject 6.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "In a Python initialiser, how does self help two objects keep different scores?",
                "self refers to the current instance. Each call can store its starting score in that instance’s self.score.",
            ),
            (
                "A caller needs to calculate a total using a getter. Why does the getter need to return the number?",
                "return passes the value to the caller. A method that only prints and reaches its end returns None.",
            ),
            (
                "A setter must reject an invalid update without changing state. When should it assign the new value?",
                "Check the input first. Assign only on the successful path and preserve the previous value on failure.",
            ),
            (
                "If b = a and a refers to an object, how many new objects does the assignment create?",
                "Zero. The two names refer to the same object, so a change through one name can be seen through the other.",
            ),
        ],
    ),
    dict(
        name="Declarative programming",
        skills=[
            dict(
                name="Predicates and facts",
                items=[
                    (
                        "Which word names the predicate in this fact?\nplays(aria, flute).",
                        "plays",
                        "aria",
                        "flute",
                        "Find the word that names the relationship between the two arguments.",
                        "plays names the relationship. The first argument identifies the musician and the second identifies the instrument.",
                    ),
                    (
                        "This fact records an event, a lane and a day. How many arguments does race have?\nrace(swim, lane2, sat).",
                        "3",
                        "2",
                        "4",
                        "Count the terms inside the parentheses.",
                        "The three arguments are swim, lane2 and sat. The predicate name sits outside the argument list.",
                    ),
                    (
                        "route(From, To) describes a one-way trip. Lowercase names are constants and uppercase initials mark variables. Which fact records a trip from pier to park?",
                        "route(pier, park).",
                        "route(park, pier).",
                        "route(Pier, Park).",
                        "Check the direction and whether both places are named constants.",
                        "The first argument gives the starting place. Lowercase pier and park specify the two places in the intended order.",
                    ),
                    (
                        "In the goal wears(Player, blue), uppercase initials mark variables and lowercase names denote predicates or constants. Which argument can be bound to different values?",
                        "Player",
                        "blue",
                        "wears",
                        "Separate the predicate from its arguments, then look at the first letters.",
                        "Player is a variable that can match different players. The colour blue is fixed, and wears is the predicate name.",
                    ),
                ],
            ),
            dict(
                name="Rules and clauses",
                items=[
                    (
                        "Which line is a rule that derives a conclusion from a condition?\n"
                        "1  swims(fern).\n2  fast(fern).\n3  races(P) IF swims(P) AND fast(P).",
                        "Line 3",
                        "Line 1",
                        "Line 2",
                        "Look for a conclusion that needs other goals to succeed.",
                        "Line 3 derives races(P) when both conditions hold. Lines 1 and 2 each state a fact directly.",
                    ),
                    (
                        "How many clauses are in this knowledge base?\n"
                        "sunny(mon).\nwarm(mon).\npicnic(D) IF sunny(D) AND warm(D).",
                        "3",
                        "4",
                        "2",
                        "Count each complete fact or rule once.",
                        "There are two facts and one rule. The two conditions joined by AND belong to the same rule.",
                    ),
                    (
                        "In this rule, which part is the head, the conclusion to be proved?\n"
                        "usable(X) IF charged(X) AND paired(X).",
                        "usable(X)",
                        "charged(X)",
                        "charged(X) AND paired(X)",
                        "Which predicate could a new query ask this rule to prove?",
                        "The head is usable(X). The body after IF gives the conditions that must succeed for the same X.",
                    ),
                    (
                        "A rehearsal needs the hall and the band free on the same day. D and E are variables. Which body completes this rule?\nrehearse(D) IF ...",
                        "hallFree(D) AND bandFree(D)",
                        "hallFree(D) AND bandFree(E)",
                        "hallFree(E) AND bandFree(D)",
                        "Which symbol must carry the same day through both tests?",
                        "Using D in both conditions ties each test to the day in the head. E could match a different day.",
                    ),
                ],
            ),
            dict(
                name="Goals and matches",
                items=[
                    (
                        "team(Person, Colour) gives a person’s team. Uppercase initials mark variables. Which goal finds all people on team gold?",
                        "team(P, gold)",
                        "team(gold, P)",
                        "team(P, C)",
                        "Put the unknown in the person position and keep the colour fixed.",
                        "P can match each person with gold as the second argument. Two variables would also accept other colours.",
                    ),
                    (
                        "Try the facts from top to bottom. What values of the variable X match the goal stop(X, north), in order?\n"
                        "stop(oak, north).\nstop(elm, south).\nstop(ash, north).",
                        "oak, ash",
                        "oak, elm, ash",
                        "ash, oak",
                        "Keep the second argument fixed for every candidate.",
                        "The first and third facts end in north. The middle fact ends in south, so elm is skipped.",
                    ),
                    (
                        "Only these facts are available. Which value of X makes launch(X) succeed?\n"
                        "ready(red).\nready(blue).\nsafe(blue).\nlaunch(X) IF ready(X) AND safe(X).",
                        "blue only",
                        "red only",
                        "red and blue",
                        "Test the same candidate against both conditions.",
                        "Both colours are ready, but only blue has a matching safe fact. The rule needs both predicates to succeed.",
                    ),
                    (
                        "X is a variable. Which fact matches the goal pair(X, X)?\n"
                        "1  pair(red, blue).\n2  pair(blue, red).\n3  pair(green, green).",
                        "Fact 3 only",
                        "Facts 1 and 2 only",
                        "All three facts",
                        "After the first occurrence of X is bound, what must the second one match?",
                        "A repeated variable must have one consistent value in the goal. Only the third fact puts the same colour in both positions.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "What information does the notation sails/2 give about a predicate?",
                "The predicate name is sails and it takes two arguments. The argument count is called its arity.",
            ),
            (
                "How do facts and rules both count as clauses?",
                "A fact states a relationship directly. A rule states a conclusion with conditions. Each complete fact or rule is one clause.",
            ),
            (
                "After finding one match for a goal, how can a logic program look for another?",
                "It can backtrack to a choice point, undo the relevant bindings and try another matching fact or rule.",
            ),
            (
                "Why repeat the same variable in two conditions joined by AND?",
                "Both conditions must succeed with the same value for that variable. Different variables could match different values.",
            ),
        ],
    ),
    dict(
        name="Assembly language",
        skills=[
            dict(
                name="Addressing modes",
                items=[
                    (
                        "M[8] = 3. LDM #n loads the literal n into the accumulator (ACC). What is in ACC after LDM #8?",
                        "8",
                        "3",
                        "11",
                        "Does the operand specify the value itself or a memory location?",
                        "Immediate addressing supplies the value 8 in the instruction. This load makes no read from memory address 8.",
                    ),
                    (
                        "M[a] is the value at address a. LDD a loads M[a] into the accumulator (ACC). If M[20] = 7 and M[7] = 4, what is ACC after LDD 20?",
                        "7",
                        "20",
                        "4",
                        "Direct addressing uses one data lookup.",
                        "The operand names address 20, which holds 7. Looking up the contents of address 7 would add a second lookup.",
                    ),
                    (
                        "LDX a reads memory at a + IX, where IX is the index register. If IX = 2 and address 42 holds 9, which address does LDX 40 read?",
                        "42",
                        "9",
                        "40",
                        "Find the location before considering what it contains.",
                        "The effective address is 40 + 2 = 42. The value 9 is the data stored at that location.",
                    ),
                    (
                        "A table begins at address 60 and IX holds an offset. Which instruction loads the table entry at address 60 + IX for any offset? LDM loads a literal, LDD uses a fixed address and LDX adds IX.",
                        "LDX 60",
                        "LDD 60",
                        "LDM #60",
                        "Which instruction changes the address it reads when IX changes?",
                        "Indexed addressing adds IX to the base address. A fixed address would always select the first entry.",
                    ),
                ],
            ),
            dict(
                name="Tracing registers",
                items=[
                    (
                        "LDR #n sets the index register IX to n. INC IX adds 1 to IX. LDX a loads the accumulator (ACC) from address a + IX. Addresses 30, 31 and 32 hold 6, 4 and 8. What is the final ACC?\n"
                        "LDR #1\nINC IX\nLDX 30",
                        "8",
                        "4",
                        "6",
                        "Update IX before choosing the address for the load.",
                        "IX starts at 1 and becomes 2. The load reads address 32, so ACC receives 8.",
                    ),
                    (
                        "The accumulator (ACC) starts at 6. CMP #n compares ACC with n and leaves ACC unchanged. What is in ACC immediately after CMP #4?",
                        "6",
                        "4",
                        "2",
                        "A comparison can affect a later jump. Does it assign a new value to ACC?",
                        "The comparison records that the values differ. ACC keeps its original value of 6.",
                    ),
                    (
                        "The accumulator (ACC) holds 5. STO a copies ACC to address a. SUB #n subtracts n from ACC. What value ends up at address 70?\n"
                        "STO 70\nSUB #2",
                        "5",
                        "3",
                        "2",
                        "Check when the program writes to memory.",
                        "STO saves 5. The subtraction later changes ACC to 3, with no second store to address 70.",
                    ),
                    (
                        "The accumulator (ACC) starts at 2 and address 10 holds 3. ADD a adds the value at a to ACC. STO a copies ACC to a. What is the final ACC?\n"
                        "ADD 10\nSTO 10\nADD 10",
                        "10",
                        "8",
                        "5",
                        "Track address 10 as well as ACC after each line.",
                        "The first addition gives 5. STO replaces the 3 in memory with 5. The second addition then gives 5 + 5 = 10.",
                    ),
                ],
            ),
            dict(
                name="Branches and updates",
                items=[
                    (
                        "The accumulator (ACC) holds 3. CMP #n tests ACC = n. JPE jumps if equal, JMP always jumps and END stops. Which label is reached?\n"
                        "CMP #4\nJPE HIT\nJMP MISS\nHIT: END\nMISS: END",
                        "MISS only",
                        "HIT only",
                        "HIT then MISS",
                        "If the equality test fails, execution continues on the next line.",
                        "The comparison fails because 3 differs from 4. JPE falls through to JMP MISS, where END stops execution.",
                    ),
                    (
                        "CMP #0 tests whether the accumulator is zero. JPE jumps if equal and JMP always jumps. Which line branches to STOP only when the comparison succeeds?",
                        "JPE STOP",
                        "JMP STOP",
                        "CMP #0",
                        "Separate the comparison from the instruction that acts on its result.",
                        "JPE uses the equality result to choose whether to jump. JMP would go to STOP regardless of the result.",
                    ),
                    (
                        "Address 50 holds a score. LDD a loads from address a, ADD #n adds n to the accumulator and STO a writes it back. Which line completes an increase of one in memory?\n"
                        "LDD 50\nADD #1\n...",
                        "STO 50",
                        "LDD 50",
                        "STO 1",
                        "Where must the updated score be saved?",
                        "The addition changes the accumulator. STO 50 copies that updated value into the original score location.",
                    ),
                    (
                        "The accumulator (ACC) starts at 2. SUB #1 reduces ACC by one. CMP #0 tests for zero without changing ACC. JPE jumps if equal, JMP always jumps and END stops. How many times does SUB run?\n"
                        "AGAIN: SUB #1\nCMP #0\nJPE DONE\nJMP AGAIN\nDONE: END",
                        "2",
                        "1",
                        "3",
                        "Check the value after each subtraction before deciding whether to repeat.",
                        "The first pass leaves 1, so execution jumps back. The second leaves 0 and takes the exit before a third subtraction.",
                    ),
                ],
            ),
        ],
        cards=[
            (
                "How do immediate and direct addressing differ?",
                "An immediate operand gives the value itself. A direct operand gives the address where the value is stored.",
            ),
            (
                "Why record both IX and ACC when tracing an indexed load?",
                "IX selects an offset from the base address. ACC receives the data from the resulting address. They can hold quite different numbers.",
            ),
            (
                "What happens when JPE follows a comparison that found unequal values?",
                "The jump is skipped and the next instruction runs. An unconditional JMP would always transfer control.",
            ),
            (
                "What is the effective address for LDX 80 if the index register IX holds 3?",
                "83. Indexed addressing adds the offset in IX to the base address before reading the data.",
            ),
        ],
    ),
]
