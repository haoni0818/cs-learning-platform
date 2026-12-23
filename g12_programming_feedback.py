"""Choice-specific advice and original follow-up questions for G12 programming.

Stable topic, skill and item positions refer to g12_review_topics.TOPICS.
Each tip is keyed by the exact option text so shuffling preserves its meaning.
"""

FEEDBACK = {
    # Python OOP · Classes and constructors
    (0, 0, 0): (
        {
            "Kite(self, \"red\", 3)":
                "The new kite is passed into __init__ automatically. Adding self here supplies an extra argument.",
            "Kite(3, \"red\")":
                "The first supplied value fills colour. With these arguments, the colour would be 3.",
        },
        "The Python class Grid has __init__(self, rows, cols). Which call requests 2 rows and 5 columns?",
        "Grid(2, 5)",
        "Grid(5, 2)",
        "Python supplies the Grid instance. The next two values fill rows and cols in order.",
    ),
    (0, 0, 1): (
        {
            "speed = speed":
                "This assigns the local parameter to itself. No part of the drone is updated.",
            "speed = self.speed":
                "The right side tries to read a drone attribute. The left side would update only a local name.",
        },
        "In a Python method, n holds a new page count. Which line stores it on the current book?",
        "self.pages = n",
        "pages = n",
        "Writing to self.pages keeps the count on this book after the method finishes.",
    ),
    (0, 0, 2): (
        {
            "4":
                "Level 4 belongs to a. The second call to Lamp() created a separate object for b.",
            "5":
                "Nothing adds the two levels. The print statement reads a single attribute.",
        },
        "Each new Python Counter starts with self.total = 0. After p = Counter(), q = Counter() and q.total = 6, what is p.total?",
        "0",
        "6",
        "The calls created two counters. Only the counter named q received an update.",
    ),
    (0, 0, 3): (
        {
            "2":
                "Assigning s = r gives the same robot another name. Moving through s is visible through r.",
            "1":
                "One is the distance moved. The robot already had a starting position.",
        },
        "In Python, a purse p has p.coins = 4. After spare = p and p.coins = 7, what is spare.coins?",
        "7",
        "4",
        "Both names point to one purse, so reading through spare shows the updated balance.",
    ),

    # Python OOP · Private data and getters
    (0, 1, 0): (
        {
            "print(self.__reading)":
                "Printing displays a number. The calling calculation would receive None.",
            "return self.reading":
                "The name reading lacks the two leading underscores used to store the value.",
        },
        "A Python class stores self.__price. Which line in its getter lets the caller add tax to that price?",
        "return self.__price",
        "print(self.__price)",
        "The caller can use the returned price in an expression. Console output cannot supply the value.",
    ),
    (0, 1, 1): (
        {
            "trip.get_cost * 2":
                "Without parentheses, the expression refers to the method itself. No integer has been produced.",
            "trip.get_cost(trip) * 2":
                "Calling through trip already supplies the instance. Passing trip again gives an extra argument.",
        },
        "A Python object box has a method weight(self) that returns 6. Which expression gives the number 6?",
        "box.weight()",
        "box.weight",
        "The parentheses run the method. The bare name refers to a bound method.",
    ),
    (0, 1, 2): (
        {
            "Python makes the value read-only after construction.":
                "A method inside the class can assign a new value to this attribute after construction.",
            "Python shares the attribute across every instance.":
                "An assignment through self stores data on that instance. The underscores change how the name is stored.",
        },
        "In Python, a class sets self.__count = 0. Can a method in the same class later run self.__count = 1?",
        "Yes",
        "No",
        "Python rewrites both occurrences of __count the same way, so the method can update the existing attribute.",
    ),
    (0, 1, 3): (
        {
            "9":
                "The 9 is visible on screen. Assignment takes the method’s return value.",
            "The string \"9\"":
                "Displaying digits does not return a string. That would require an explicit return of text.",
        },
        "In Python, job.run() prints \"OK\" and then runs return 8. What does x hold after x = job.run()?",
        "8",
        "\"OK\"",
        "The print goes to the screen. The value after return goes into x.",
    ),

    # Python OOP · Validated setters
    (0, 2, 0): (
        {
            "0 < value < 10":
                "Both comparisons are strict. A valid minimum or maximum volume fails the test.",
            "value >= 0 or value <= 10":
                "Try 12. It passes the lower bound, so or accepts it even though it is too high.",
        },
        "A Python setter accepts integers from 2 through 6 inclusive. Which test accepts both endpoints and rejects 7?",
        "2 <= n <= 6",
        "2 < n < 6",
        "Each <= allows equality at its boundary. The upper bound still rejects 7.",
    ),
    (0, 2, 1): (
        {
            "2":
                "The first valid call replaced the starting seat. Rejecting a later call keeps that newer seat.",
            "9":
                "The second input exceeds the seat limit. A rejected request leaves the stored seat alone.",
        },
        "A setter accepts pins 1 to 4 and ignores other inputs. It starts at 1. After requests for 3 and then 0, which pin is stored?",
        "3",
        "1",
        "The valid request changes the pin to 3. Ignoring 0 preserves that change.",
    ),
    (0, 2, 2): (
        {
            "Assign first, then return False if invalid.":
                "Returning False reports a failure. It does not undo a write that already happened.",
            "Reset to zero, then test and assign if valid.":
                "Resetting first destroys the previous speed, even when the proposed replacement fails the test.",
        },
        "A lamp holds brightness 6. A setter writes 12, notices it exceeds 10 and returns False without another write. What is stored?",
        "12",
        "6",
        "The write already happened. Keeping 6 would require a check before the write or an explicit restore.",
    ),
    (0, 2, 3): (
        {
            "1":
                "The test includes its lower bound. This input passes both the test and the specification.",
            "6":
                "This value is above the permitted maximum. Rejecting it is the expected behaviour.",
        },
        "A setter should accept integers 3 to 9 inclusive. Its code tests 3 < x <= 9. Which input reveals the fault?",
        "3",
        "9",
        "The strict lower comparison rejects 3. The upper comparison accepts 9 as required.",
    ),

    # Declarative programming · Predicates and facts
    (1, 0, 0): (
        {
            "aria":
                "The first argument names the person taking part in the relationship.",
            "flute":
                "The second argument names an instrument. Look outside the parentheses for the relationship name.",
        },
        "Consider the fact carries(bus, parcels). Which word is the predicate?",
        "carries",
        "bus",
        "The word before the parentheses names the relationship between the bus and the parcels.",
    ),
    (1, 0, 1): (
        {
            "2":
                "Two commas separate the arguments. There is also a term before the first comma.",
            "4":
                "The name race identifies the predicate. Count only the terms between its parentheses.",
        },
        "Consider the fact visits(lee, zoo). How many arguments does visits have?",
        "2",
        "3",
        "The two terms in the list are lee and zoo. The name visits labels the predicate.",
    ),
    (1, 0, 2): (
        {
            "route(park, pier).":
                "Putting park first makes it the starting place and reverses the trip.",
            "route(Pier, Park).":
                "Uppercase initials turn the two place names into variables, leaving both places unspecified.",
        },
        "In lends(Owner, Item), lowercase names are constants. Which fact says that jo lends a drum?",
        "lends(jo, drum).",
        "lends(drum, jo).",
        "The owner goes first, followed by the item being lent.",
    ),
    (1, 0, 3): (
        {
            "blue":
                "The lowercase colour stays fixed during the search. Only matches for that colour succeed.",
            "wears":
                "The word before the parentheses names the relationship. Both arguments are inside the parentheses.",
        },
        "Uppercase initials mark variables. In borrows(mia, Book), which argument can take a new value for each match?",
        "Book",
        "mia",
        "Book can match different items while the lowercase name mia keeps the borrower fixed.",
    ),

    # Declarative programming · Rules and clauses
    (1, 1, 0): (
        {
            "Line 1":
                "This line states that fern swims. It contains no condition to test.",
            "Line 2":
                "This line directly asserts a property of fern. Using it in another clause does not turn it into a rule.",
        },
        "Which clause makes entry depend on a condition?",
        "enters(X) IF invited(X).",
        "invited(zoe).",
        "The IF clause requires an invitation before entry can be inferred. The other clause simply records an invitation.",
    ),
    (1, 1, 1): (
        {
            "4":
                "The AND separates tests within a single rule. It does not end a clause.",
            "2":
                "Counting only the two facts leaves out the complete rule, which also counts once.",
        },
        "How many clauses are in this knowledge base?\nopen(shop).\nbusy(X) IF open(X) AND sale(X).",
        "2",
        "3",
        "There is one fact and one rule. Both conditions after IF belong to the same rule.",
    ),
    (1, 1, 2): (
        {
            "charged(X)":
                "This is a condition checked first in the body. The head states what that check helps prove.",
            "charged(X) AND paired(X)":
                "Together these are the two conditions that must hold. They form the body of the rule.",
        },
        "Consider the rule grows(P) IF watered(P). Which part is the head?",
        "grows(P)",
        "watered(P)",
        "The head is the conclusion before IF. This rule uses watered(P) as the condition.",
    ),
    (1, 1, 3): (
        {
            "hallFree(D) AND bandFree(E)":
                "The hall is tied to the rehearsal day, but the band could be free on a different day E.",
            "hallFree(E) AND bandFree(D)":
                "The band is tied to the rehearsal day, but the hall could be free on a different day E.",
        },
        "A rider needs a helmet and a bike. R and S are variables. Which body makes both checks apply to the same rider R?",
        "helmet(R) AND bike(R)",
        "helmet(R) AND bike(S)",
        "Repeating R carries the same rider through both checks. S could be a different person.",
    ),

    # Declarative programming · Goals and matches
    (1, 2, 0): (
        {
            "team(gold, P)":
                "Gold is fixed in the person position. This asks which team a person called gold belongs to.",
            "team(P, C)":
                "Leaving the colour variable lets people from any team match.",
        },
        "In lives(Person, Town), uppercase initials mark variables. Which goal finds the town where sam lives?",
        "lives(sam, T)",
        "lives(T, sam)",
        "The first argument fixes the person. The variable in the second position matches that person’s town.",
    ),
    (1, 2, 1): (
        {
            "oak, elm, ash":
                "The elm fact has south in the fixed position. A match must satisfy the direction as well as X.",
            "ash, oak":
                "These are the matching places in reverse order. Follow the order in which the facts are tried.",
        },
        "Try the facts top to bottom. Which value of X first matches sells(X, tea)?\nsells(bo, rice).\nsells(ivy, tea).\nsells(max, tea).",
        "ivy",
        "max",
        "Skip the rice fact. Both remaining facts match, and the one for ivy comes first.",
    ),
    (1, 2, 2): (
        {
            "red only":
                "Red passes the ready check. The rule also needs a safe fact for that same colour.",
            "red and blue":
                "Each proposed colour needs both facts. There is no safe fact for red.",
        },
        "Who can be admitted using only these clauses?\npaid(lee).\npaid(kim).\npresent(kim).\nadmit(X) IF paid(X) AND present(X).",
        "kim only",
        "lee and kim",
        "Kim appears in both sets of facts. Lee has paid but has no matching present fact.",
    ),
    (1, 2, 3): (
        {
            "Facts 1 and 2 only":
                "Reversing two unequal colours still leaves them unequal. Test each fact separately.",
            "All three facts":
                "Treating the two positions as independent would require different variables.",
        },
        "The only fact is seats(aisle, window). Does the goal seats(Y, Y) succeed if Y is a variable?",
        "No",
        "Yes",
        "The first position binds Y to aisle. The second position would then have to contain aisle as well.",
    ),

    # Assembly language · Addressing modes
    (2, 0, 0): (
        {
            "3":
                "That value comes from a memory lookup. The # sign marks a literal in the instruction.",
            "11":
                "Adding the address and its contents would require arithmetic. This instruction only loads a value.",
        },
        "Address 5 holds 9. LDM #n loads the literal n into the accumulator. What does LDM #5 load?",
        "5",
        "9",
        "The # sign supplies the number directly. The contents of address 5 are irrelevant.",
    ),
    (2, 0, 1): (
        {
            "20":
                "The operand specifies where to read. The accumulator receives the contents of that location.",
            "4":
                "This result follows a second address. A direct load stops after one memory read.",
        },
        "Address 12 holds 6 and address 6 holds 1. LDD a reads the value at address a. What does LDD 12 load?",
        "6",
        "1",
        "One read of address 12 returns 6. No instruction asks for the contents of address 6.",
    ),
    (2, 0, 2): (
        {
            "9":
                "That is the data found in memory. The question asks for the address used to find it.",
            "40":
                "The base address alone would select the first entry. Include the offset held in IX.",
        },
        "LDX a reads from address a + IX, where IX is the index register. With IX = 3, which address does LDX 10 read?",
        "13",
        "10",
        "Start at 10 and move three locations forward. The load reads address 13.",
    ),
    (2, 0, 3): (
        {
            "LDD 60":
                "A fixed load stays on the first entry even after IX changes.",
            "LDM #60":
                "Loading a literal supplies the table’s base number without reading an entry.",
        },
        "LDX a reads address a + IX and LDD a reads address a. Which instruction always reads address 25 even when IX changes?",
        "LDD 25",
        "LDX 25",
        "Direct addressing uses the given address every time. An indexed load moves when the index changes.",
    ),

    # Assembly language · Tracing registers
    (2, 1, 0): (
        {
            "4":
                "That value is at the location selected before the increment. Update IX before loading.",
            "6":
                "That is the first entry. Selecting it would require an offset of zero.",
        },
        "IX starts at 2. INC IX adds one. LDX 20 reads address 20 + IX. After INC IX, which address does LDX 20 read?",
        "23",
        "22",
        "The increment changes IX to 3 before the load, giving address 20 + 3.",
    ),
    (2, 1, 1): (
        {
            "4":
                "The operand is the value being compared against. CMP does not copy it into the accumulator.",
            "2":
                "This is the difference between the operands. CMP does not store a subtraction result in ACC.",
        },
        "The accumulator holds 7. CMP #2 compares it with 2 without changing it. ADD #1 then adds one. What does the accumulator hold now?",
        "8",
        "3",
        "The comparison leaves 7 in place. The addition increases it to 8.",
    ),
    (2, 1, 2): (
        {
            "3":
                "This is the later accumulator value. Memory changes only when a store writes to it.",
            "2":
                "The 2 tells SUB how much to subtract. It is never written to memory.",
        },
        "The accumulator holds 8. SUB #1 subtracts one, then STO 12 copies the result to address 12. What is stored there?",
        "7",
        "8",
        "The subtraction runs before the store, so the store copies the updated value.",
    ),
    (2, 1, 3): (
        {
            "8":
                "This uses the original memory value twice. The intervening store replaces it before the second addition.",
            "5":
                "This is the running total after the first addition. One more addition executes after the store.",
        },
        "The accumulator holds 4. STO 9 copies it to address 9, then ADD 9 adds the value at that address. What is the final accumulator value?",
        "8",
        "4",
        "The store leaves 4 in the accumulator and puts a copy in memory. The addition combines the two values.",
    ),

    # Assembly language · Branches and updates
    (2, 2, 0): (
        {
            "HIT only":
                "A jump to HIT requires equality. The accumulator and the comparison value differ.",
            "HIT then MISS":
                "Each label contains END. Reaching either label stops execution before the other can run.",
        },
        "The accumulator holds 5. CMP #5 tests equality, JPE jumps if equal and JMP always jumps. Which label is reached first?\nCMP #5\nJPE OPEN\nJMP WAIT",
        "OPEN",
        "WAIT",
        "The comparison succeeds, so the conditional jump skips the jump to WAIT.",
    ),
    (2, 2, 1): (
        {
            "JMP STOP":
                "This unconditional jump would also run when the comparison failed.",
            "CMP #0":
                "The comparison records a result. It does not transfer control to a label.",
        },
        "A comparison found unequal values. JPE jumps if equal and JMP always jumps. Which instruction would still jump to EXIT?",
        "JMP EXIT",
        "JPE EXIT",
        "JMP transfers control regardless of the result. JPE would continue with the next instruction.",
    ),
    (2, 2, 2): (
        {
            "LDD 50":
                "A second load would overwrite the updated accumulator with the old score still in memory.",
            "STO 1":
                "The operand of STO specifies a destination address. The amount added does not set that address.",
        },
        "An updated stock count is in the accumulator. Stock is held at address 18. STO a writes to address a and LDD a reads from it. Which line saves the update?",
        "STO 18",
        "LDD 18",
        "STO copies the updated count into memory. LDD would replace it with the previous count.",
    ),
    (2, 2, 3): (
        {
            "1":
                "After one subtraction the accumulator is still positive. The conditional exit is skipped.",
            "3":
                "Once the comparison detects zero the exit jump skips the jump back to AGAIN.",
        },
        "A loop starts with 4 in the accumulator. Each pass subtracts 1, then exits if the result is zero. How many jumps back to the start occur?",
        "3",
        "4",
        "Results 3, 2 and 1 cause jumps back. The fourth subtraction gives zero and exits immediately.",
    ),
}
