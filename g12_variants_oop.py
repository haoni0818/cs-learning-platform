"""Parallel Python checks. Each row revisits the operation at the same offset in the original skill."""

VARIANTS = (
    (  # Classes and constructors
        (
            (
                'A Python class Seat has __init__(self, row, letter). Which call creates seat C in row 7?',
                'Seat(7, "C")',
                'Seat("C", 7)',
                'Seat(self, 7, "C")',
                "Match each value to the parameter that will receive it.",
                "Python supplies the new seat as self. The first argument sets row to 7 and the second sets letter to C.",
            ),
            (
                {
                    'Seat("C", 7)': "This puts C in row and 7 in letter. The request names the letter first, but the method takes row first.",
                    'Seat(self, 7, "C")': "The class call already supplies the instance. An explicit self adds an unwanted argument.",
                },
                "A Python class Tile has __init__(self, width, height). Which call creates a tile 6 units high and 4 units wide?",
                "Tile(4, 6)",
                "Tile(6, 4)",
                "The first supplied argument is the width, so it must be 4.",
            ),
        ),
        (
            (
                "In Player.__init__(self, start), start is the initial score. Which line stores it in the new player's public attribute score?",
                "self.score = start",
                "score = start",
                "start = self.score",
                "Which name must still hold the score after the method ends?",
                "The right side reads the parameter start. The left side stores that value on the current player.",
            ),
            (
                {
                    "score = start": "A bare score is local to this call. The player would have no score attribute from this line.",
                    "start = self.score": "This tries to read the score before setting it and makes start the destination.",
                },
                "In Badge.__init__(self, text), which line stores text in the new badge's public label attribute?",
                "self.label = text",
                "label = text",
                "The prefix self. makes label an attribute of this badge.",
            ),
        ),
        (
            (
                "Box(n) creates a new box with self.count = n. What does this Python code display?\n"
                "a = Box(2)\nb = Box(6)\nb.count = 9\nprint(a.count)",
                "2",
                "6",
                "9",
                "Trace the two boxes in separate columns.",
                "The first box starts with 2. Both the value 6 and the later change to 9 belong to the second box.",
            ),
            (
                {
                    "6": "This is the starting count of b. The print statement reads a.",
                    "9": "Only b.count was updated. Two calls to Box created separate objects.",
                },
                "In Python, Tag(n) creates a new tag with self.id = n. After x = Tag(5), y = Tag(8) and x.id = 3, what is y.id?",
                "8",
                "3",
                "Changing x leaves the second tag's id unchanged.",
            ),
        ),
        (
            (
                "A new Pack holds 8 cells. Its use(n) method subtracts n from its cells attribute. What does this Python code display?\n"
                "p = Pack()\nq = p\np.use(3)\nprint(q.cells)",
                "5",
                "8",
                "3",
                "Draw an arrow from each name to the pack it refers to.",
                "There is one pack. Calling use through p leaves 8 − 3 = 5 cells, visible through q too.",
            ),
            (
                {
                    "8": "The assignment q = p gives the same pack a second name. It does not copy the original count.",
                    "3": "The argument is the number used. The print statement asks for the number left.",
                },
                "In Python, a file object f has f.size = 12. After g = f and g.size = 4, what is f.size?",
                "4",
                "12",
                "Both names refer to the file whose size was changed to 4.",
            ),
        ),
    ),
    (  # Private data and getters
        (
            (
                "A Python class Parcel stores its mass in grams only in self.__mass. Which line in get_mass(self) lets a caller calculate fee = parcel.get_mass() * 3?",
                "return self.__mass",
                "return self.mass",
                "print(self.__mass)",
                "Identify the stored attribute and the value the multiplication needs.",
                "The getter must return the numeric value from the exact attribute self.__mass.",
            ),
            (
                {
                    "return self.mass": "The mass was stored with two leading underscores. The name mass refers to a different attribute.",
                    "print(self.__mass)": "Printing shows the mass on screen. A method ending here returns None, which cannot be multiplied by 3.",
                },
                "A class stores its length in self.__length. Which getter body supplies the length to a Python expression?",
                "return self.__length",
                "return self.length",
                "The getter uses the same two leading underscores as the stored attribute.",
            ),
        ),
        (
            (
                "A bus has 12 seats. Its Python method get_taken(self) returns the number in use. Which expression calculates the free seats on bus?",
                "12 - bus.get_taken()",
                "12 - bus.get_taken",
                "12 - bus.get_taken(bus)",
                "Check how many arguments the caller must supply when using a method on an object.",
                "Calling get_taken() on bus supplies self automatically. Subtract its returned count from the capacity.",
            ),
            (
                {
                    "12 - bus.get_taken": "The method has not run. Python cannot subtract the method itself from 12.",
                    "12 - bus.get_taken(bus)": "The object before the dot already supplies self. This call passes bus a second time.",
                },
                "The Python method get_age(self) returns a dog's age. Which expression calls it on dog?",
                "dog.get_age()",
                "dog.get_age(dog)",
                "The method takes only self, which comes from the object before the dot.",
            ),
        ),
        (
            (
                "In the Python class Locker, both the constructor and a setter assign to self.__pin. How does Python treat the two leading underscores?",
                "It rewrites the name using the class name.",
                "It blocks changes after the first assignment.",
                "It gives all lockers one shared PIN.",
                "Separate the spelling of an attribute from the value it holds.",
                "Python uses name mangling. Both methods in Locker use the same rewritten name and can update the PIN on that instance.",
            ),
            (
                {
                    "It blocks changes after the first assignment.": "A method in Locker can write to self.__pin again. The underscores do not make it constant.",
                    "It gives all lockers one shared PIN.": "The assignment uses self, so each locker can store a different PIN.",
                },
                "Two Python methods in the same class use self.__rank. One sets it to 2, then the other sets it to 5 on the same object. What does a getter returning self.__rank read?",
                "5",
                "2",
                "The same class rewrites the name consistently, so the second assignment updates the same attribute.",
            ),
        ),
        (
            (
                "The Python method show_total() runs print(14) and then ends without a return statement. What does the last line display?\n"
                "amount = bill.show_total()\nprint(amount)",
                "None",
                "14",
                'The string "14"',
                "Track the two print calls separately.",
                "The method displays 14 first. It returns None, so the final print displays None.",
            ),
            (
                {
                    "14": "The first print displays 14. The last print displays the value returned to amount.",
                    'The string "14"': "Printing the digits does not return text to the caller. There is no return statement.",
                },
                "A Python method prints 6 and then runs return 2. What is stored in x after x = meter.read() calls this method?",
                "2",
                "6",
                "The value following return goes into x. The other number appears on screen.",
            ),
        ),
    ),
    (  # Validated setters
        (
            (
                "A Python setter accepts an integer n only if it is from 4 to 9 inclusive. Which condition accepts exactly that range?",
                "n >= 4 and n <= 9",
                "n >= 4 and n < 9",
                "n >= 4 or n <= 9",
                "Test both endpoints and one number below the range.",
                "Both limits must hold at once. Equality is allowed at 4 and at 9.",
            ),
            (
                {
                    "n >= 4 and n < 9": "At n = 9 the second comparison fails, so a valid endpoint is rejected.",
                    "n >= 4 or n <= 9": "At n = 3 the second comparison is true. The or therefore accepts an invalid value.",
                },
                "A setter accepts only integers from 5 to 7 inclusive. Which Python test rejects 8 and accepts both endpoints?",
                "5 <= n <= 7",
                "5 <= n < 7",
                "The last comparison must allow 7 itself as well as smaller valid values.",
            ),
        ),
        (
            (
                "A camera starts at zoom 3. Its set_zoom(n) stores integers from 1 to 6 inclusive and ignores other values. What zoom remains after these Python calls?\n"
                "cam.set_zoom(5)\ncam.set_zoom(0)",
                "5",
                "3",
                "0",
                "Write the stored zoom after each request.",
                "The camera accepts 5. The next request is below 1, so the last accepted zoom stays in place.",
            ),
            (
                {
                    "3": "The first request already changed the zoom. Rejecting a later request does not restore the starting value.",
                    "0": "The last request is below the minimum. The setter ignores it.",
                },
                "A locker starts on floor 2. Its setter stores floors 1 to 5 inclusive and ignores other inputs. After requests for 4 and then 6, which floor is stored?",
                "4",
                "2",
                "The valid change to 4 remains in effect after 6 is rejected.",
            ),
        ),
        (
            (
                "A Python setter receives an integer n. It must store positive values and keep the old pace otherwise. Which line belongs before the assignment?\n"
                "def set_pace(self, n):\n    # Insert one line here\n    self.pace = n",
                "if n <= 0: return",
                "if n > 0: return",
                "if n <= 0: self.pace = 0",
                "Trace what happens for an invalid input before the final assignment runs.",
                "An early return for zero or a negative number leaves the previous pace untouched. Only a positive input reaches the assignment.",
            ),
            (
                {
                    "if n > 0: return": "This exits on a valid pace. A negative value would reach the assignment.",
                    "if n <= 0: self.pace = 0": "This overwrites the old pace and still lets the final assignment run. For n = −2 the stored pace becomes −2.",
                },
                "A Python setter should keep the old mark if n is negative. It first assigns self.mark = n and then returns False for n < 0. Starting at 7, what is stored after n = -1?",
                "-1",
                "7",
                "The write happened before the test. Returning False does not reverse it.",
            ),
        ),
        (
            (
                "A setter should accept every integer from 2 to 8 inclusive. Its Python test is 2 < n <= 8. Which input proves the test is wrong?",
                "2",
                "8",
                "1",
                "For each offered input, compare the required outcome with the actual test.",
                "The lower limit 2 should be accepted. The strict comparison 2 < n rejects it.",
            ),
            (
                {
                    "8": "The upper comparison allows equality, so 8 is accepted as required.",
                    "1": "A value below 2 should fail. Rejecting 1 shows no fault.",
                },
                "A setter must accept only integers from 1 to 6 inclusive. Its test is 1 <= n <= 7. Which input exposes the error?",
                "7",
                "6",
                "The test wrongly accepts 7. Both the rule and the test accept 6.",
            ),
        ),
    ),
)

HINTS = (
    (
        "Read the initialiser from left to right, allowing for the new instance.",
        "In an assignment, which side receives the value?",
        "Count the constructor calls, then follow the name inside print.",
        "Does the assignment between the two names call a constructor?",
    ),
    (
        "Trace what reaches the caller when the method finishes.",
        "Find the difference between referring to a method and running it.",
        "Think about how Python distinguishes similar names in different classes.",
        "Which statement would explicitly send a value back to the caller?",
    ),
    (
        "Would satisfying just one of the two limits be enough?",
        "Look for the most recent request that meets both limits.",
        "Which path through the method must end before any write?",
        "Look for a boundary where equality changes the result.",
    ),
)

# Further rounds preserve the four operations in each skill, in order.
ROUNDS = (
    (
        (
            (  # Classes and constructors
                (
                    (
                        'The call Pass(4, "East") must set days to 4 and gate to "East". Which Python initialiser header binds the arguments to those names?',
                        "def __init__(self, days, gate):",
                        "def __init__(self, gate, days):",
                        "def __init__(days, gate):",
                        "Allow a parameter for the pass being created before matching the two supplied values.",
                        "Python passes the new object first. The next two parameters receive 4 and East, in that order.",
                    ),
                    (
                        {
                            "def __init__(self, gate, days):": "This would give gate the number 4 and days the text East.",
                            "def __init__(days, gate):": "There are only two places for three values including the instance.",
                        },
                        'In Python, Label has __init__(self, size, text). In Label(12, "Exit"), which parameter receives 12?',
                        "size", "text",
                        "The first explicit argument fills the parameter immediately after self.",
                    ),
                ),
                (
                    (
                        "Which line should replace the last line so that each diver keeps the supplied depth as a public attribute named depth?\n"
                        "class Diver:\n    def __init__(self, metres):\n        depth = metres",
                        "self.depth = metres",
                        "self.metres = metres",
                        "depth = self.metres",
                        "After construction, the caller needs to read diver.depth.",
                        "The left side names the instance attribute depth. The parameter metres supplies its initial value.",
                    ),
                    (
                        {
                            "self.metres = metres": "This creates an attribute called metres. The caller needs an attribute called depth.",
                            "depth = self.metres": "This reads an unset attribute and targets a local variable named depth.",
                        },
                        "A method starts with self.cost = 5 and then runs cost = 8. What is self.cost at the end?",
                        "5", "8",
                        "The second assignment creates a local name. It leaves the object's cost at 5.",
                    ),
                ),
                (
                    (
                        "A new Cup starts with self.points = 0. What does this Python code display?\n"
                        "red = Cup()\nblue = Cup()\nblue.points = 3\nred.points = 1\nprint(red.points, blue.points)",
                        "1 3", "1 1", "3 1",
                        "Label each change with the object being updated.",
                        "The two calls create different cups. The print reads red first, then blue, regardless of which score was set first.",
                    ),
                    (
                        {
                            "1 1": "The last write only affects red. The blue cup keeps its own points.",
                            "3 1": "That is the order of the writes. The print arguments ask for the scores in the opposite order.",
                        },
                        "Each new Python Card has self.face_up = False. After a = Card(), b = Card() and b.face_up = True, what is a.face_up?",
                        "False", "True",
                        "Only the second card was turned over.",
                    ),
                ),
                (
                    (
                        "A new Bookmark starts on page 1. Its jump(n) method sets its page to n. What does this Python code display?\n"
                        "a = Bookmark()\nb = a\nb.jump(6)\nprint(a.page)",
                        "6", "1", "7",
                        "Decide whether b = a creates a second bookmark.",
                        "Both names refer to one bookmark. The jump replaces its page with 6.",
                    ),
                    (
                        {
                            "1": "The update through b is visible through a because both names refer to the same object.",
                            "7": "This adds 6 to the starting page. The method sets an absolute page number.",
                        },
                        "In Python, a refers to a photo titled 'Hill'. After b = a, the program runs a.title = 'Lake'. What is b.title?",
                        "'Lake'", "'Hill'",
                        "The change through a updates the single photo that b also refers to.",
                    ),
                ),
            ),
            (  # Private data and getters
                (
                    (
                        "A Python object stores two integers, self.__width and self.__height. Which line completes get_height(self) so the caller can use its result in a calculation?",
                        "return self.__height",
                        "return self.__width",
                        "print(self.__height)",
                        "Check which dimension the caller requests and how it reaches the caller.",
                        "The getter returns the height attribute. This makes the stored integer available to the calling expression.",
                    ),
                    (
                        {
                            "return self.__width": "This returns a number, but it is the other dimension.",
                            "print(self.__height)": "The right attribute is displayed. The caller still receives None when the method ends.",
                        },
                        "A Python class stores self.__date and self.__time. Which getter body supplies only the stored time?",
                        "return self.__time", "return self.__date",
                        "A getter for time needs the attribute that stores the time.",
                    ),
                ),
                (
                    (
                        "In Python, get_total(self) returns an integer. Which statement stores the result of calling it on cart in amount?",
                        "amount = cart.get_total()",
                        "amount = cart.get_total",
                        "amount = cart.get_total(self)",
                        "Distinguish the method itself from what it produces when called.",
                        "The empty parentheses run the method on cart. Python supplies cart as self and assigns the returned integer to amount.",
                    ),
                    (
                        {
                            "amount = cart.get_total": "This stores a reference to the method. No total has been calculated.",
                            "amount = cart.get_total(self)": "The call through cart already supplies the instance. The method takes no further arguments.",
                        },
                        "Calling step.get_height() returns 3. Which Python expression adds one to that value?",
                        "step.get_height() + 1", "step.get_height + 1",
                        "The call produces 3 before the addition, giving 4.",
                    ),
                ),
                (
                    (
                        "A Python class sets self.__code = 4. Another method in that class sets self.code = 9. What does a getter returning self.__code now give for this object?",
                        "4", "9", "An attribute error",
                        "Compare the spelling of the two attributes, including the leading underscores.",
                        "Python rewrites __code using the class name. The separate attribute code can change without changing __code.",
                    ),
                    (
                        {
                            "9": "That value was assigned to code. It was never assigned to the name written as __code.",
                            "An attribute error": "A method defined in the same class can read the initialised attribute using self.__code.",
                        },
                        "Within one Python class, do self.__size and self.size refer to the same attribute?",
                        "No", "Yes",
                        "The double leading underscore causes Python to rewrite only the first name.",
                    ),
                ),
                (
                    (
                        "A Python method display() runs print('Ready') and ends without a return statement. Which value is assigned to status?\n"
                        "status = panel.display()",
                        "None", "'Ready'", "True",
                        "What value does the assignment use once the method ends?",
                        "Ready appears on screen. A method that finishes without returning a value supplies None to the assignment.",
                    ),
                    (
                        {
                            "'Ready'": "Ready is the displayed text. It is never returned to the caller.",
                            "True": "Finishing successfully does not automatically return a success flag.",
                        },
                        "A Python method runs print('Start') followed by return 'Go'. Which text does the caller receive?",
                        "'Go'", "'Start'",
                        "The first string goes to the display. The return statement supplies the second string to the caller.",
                    ),
                ),
            ),
            (  # Validated setters
                (
                    (
                        "A track number n is an integer. A Python setter accepts tracks 1 to 12 inclusive. Which condition is True exactly when the setter must reject n?",
                        "n < 1 or n > 12",
                        "n < 1 and n > 12",
                        "n <= 1 or n >= 12",
                        "The condition describes rejection. Test a value below the range and a valid endpoint.",
                        "A track is invalid if it is below 1 or above 12. The two endpoints are valid.",
                    ),
                    (
                        {
                            "n < 1 and n > 12": "No integer can be below 1 and above 12 at once. Even 0 would escape rejection.",
                            "n <= 1 or n >= 12": "This would reject track 1 and track 12, both of which are allowed.",
                        },
                        "A valid integer delay is 0 to 5 inclusive. Which Python condition rejects only out-of-range delays?",
                        "d < 0 or d > 5", "d <= 0 or d > 5",
                        "A delay of zero is allowed, so the lower rejection test must exclude equality.",
                    ),
                ),
                (
                    (
                        "A dial starts at 4. Its setter stores integers 0 to 8 inclusive and returns True. Otherwise it returns False without changing the dial. What is stored at the end?\n"
                        "dial.set(0)\nok = dial.set(-1)",
                        "0", "4", "-1",
                        "Keep a separate record of the dial setting and the success flag.",
                        "The first call stores the valid lower endpoint 0. The second returns False and leaves 0 on the dial.",
                    ),
                    (
                        {
                            "4": "Zero is an allowed setting. The first call replaces the starting value.",
                            "-1": "The final request is below the valid range. A failed call cannot replace the last valid setting.",
                        },
                        "A setter accepts integer codes from 2 to 4 inclusive and ignores others. It starts at 3. After requests for 4 and then 5, which code is stored?",
                        "4", "5",
                        "The maximum is valid. The request above the maximum is ignored.",
                    ),
                ),
                (
                    (
                        "A setter should reject negative bids without changing the stored bid. Starting with bid.amount = 8, what remains after bid.set_amount(-3)?\n"
                        "def set_amount(self, n):\n    self.amount = n\n    if n < 0:\n        return False",
                        "-3", "8", "0",
                        "Trace the lines as written, even if the method fails its specification.",
                        "The method writes -3 before checking it. Move the assignment after the rejection test to keep the old bid on failure.",
                    ),
                    (
                        {
                            "8": "Keeping 8 is the intended behaviour. The code overwrites it before testing n.",
                            "0": "There is no assignment of zero. The method only writes n and then reports failure.",
                        },
                        "A setter should ignore invalid input. With no backup, should it check validity before or after replacing the old value?",
                        "Before replacing it", "After replacing it",
                        "Checking first allows an invalid request to exit without any write.",
                    ),
                ),
                (
                    (
                        "An integer speed should be accepted only from 0 to 6 inclusive. The setter tests -1 <= speed <= 6. Which input shows that it accepts an invalid value?",
                        "-1", "0", "-2",
                        "Find an input outside the required range that still passes the code.",
                        "The test allows -1 because its lower comparison includes equality. The specification starts at 0.",
                    ),
                    (
                        {
                            "0": "Zero is accepted correctly. It is the minimum allowed speed.",
                            "-2": "This value falls below both limits, so both the rule and the code reject it.",
                        },
                        "A valid integer month is 1 to 12 inclusive. Which value shows the fault in the test 0 <= m <= 12?",
                        "0", "1",
                        "The test accepts zero, which is not a valid month.",
                    ),
                ),
            ),
        ),
        (
            (
                "Count all the values the method receives when a class is called.",
                "Match the attribute on the left to the name required outside the method.",
                "Read the arguments of print from left to right after the final update.",
                "Check whether the method replaces a page number or advances by an offset.",
            ),
            (
                "Consider what a caller could multiply by another number.",
                "How many explicit arguments does this method take when called through an instance?",
                "Which attribute did the second assignment actually change?",
                "Look for a statement that sends a value back to the caller.",
            ),
            (
                "Can one invalid track number fall outside both ends at once?",
                "Check whether the first request sits inside the permitted interval.",
                "Does returning a Boolean undo an earlier assignment?",
                "Compare the two minimum speeds, then test the smaller one.",
            ),
        ),
    ),
    (
        (
            (  # Classes and constructors
                (
                    (
                        "Which Python statement creates a Route using the given time and destination? The class defines __init__(self, destination, minutes).\n"
                        "time = 15\nplace = 'Park'",
                        "trip = Route(place, time)",
                        "trip = Route(time, place)",
                        "trip = Route(self, place, time)",
                        "Match the meaning of each variable to its parameter, regardless of the order of the assignments.",
                        "The destination comes from place and the duration from time. Python passes the new route as self.",
                    ),
                    (
                        {
                            "trip = Route(time, place)": "The value 15 would go into destination. The order in the initialiser sets the argument order.",
                            "trip = Route(self, place, time)": "The call must supply two explicit values. The new instance is passed automatically.",
                        },
                        "A Python class Song has __init__(self, title, seconds). Which call creates a song named Rain lasting 90 seconds?",
                        "Song('Rain', 90)", "Song(90, 'Rain')",
                        "The first supplied value fills title, followed by the duration.",
                    ),
                ),
                (
                    (
                        "A Python initialiser must copy the parameter into a public attribute of the same name. Which line replaces pass?\n"
                        "class Key:\n    def __init__(self, number):\n        pass",
                        "self.number = number",
                        "number = self.number",
                        "number = number",
                        "Identify the source of the initial value and its destination.",
                        "The parameter number supplies the value. Writing to self.number keeps it on this particular key.",
                    ),
                    (
                        {
                            "number = self.number": "The new key has no number attribute yet. This reads the missing attribute instead of creating it.",
                            "number = number": "The parameter keeps its own value, but the object receives no attribute.",
                        },
                        "In Pen.__init__(self, ink), which assignment lets a caller later read the colour as pen.colour?",
                        "self.colour = ink", "self.ink = ink",
                        "The attribute name must match the name after the dot in pen.colour.",
                    ),
                ),
                (
                    (
                        "Each new Bin starts with 5 items. take() removes one item from that bin. What does this Python code display?\n"
                        "x = Bin()\ny = Bin()\nx.take()\ny.take()\nprint(y.items)",
                        "4", "3", "5",
                        "Count the calls made on y alone.",
                        "There are two bins. Only one item is taken from y, leaving 4.",
                    ),
                    (
                        {
                            "3": "This deducts both items from one bin. The first call changes only x.",
                            "5": "The second call runs on y, so its starting count falls by one.",
                        },
                        "Each new Tally has self.value = 1. In Python, p = Tally() and q = Tally() run, then p.value = 6. What is q.value?",
                        "1", "6",
                        "The value assigned to p does not change the separately created tally q.",
                    ),
                ),
                (
                    (
                        "A Python object flag has flag.name = 'Start'. What does this code display?\n"
                        "left = flag\nright = flag\nleft.name = 'End'\nprint(right.name, flag.name)",
                        "End End", "Start End", "Start Start",
                        "Count the objects separately from the names given to them.",
                        "All three names refer to one flag. Changing its name through left is visible through both right and flag.",
                    ),
                    (
                        {
                            "Start End": "The assignment to right gives another reference to the flag. It does not preserve the old name.",
                            "Start Start": "The assignment through left updates the shared flag. There is no separate flag for left.",
                        },
                        "In Python, a refers to a drum with a.volume = 2. After b = a and b.volume = 5, what is a.volume?",
                        "5", "2",
                        "The update through b affects the same drum that a refers to.",
                    ),
                ),
            ),
            (  # Private data and getters
                (
                    (
                        "A wallet's only attribute is the integer self.__coins. Which line replaces pass so that wallet.get_coins() + 1 works in Python?\n"
                        "def get_coins(self):\n    pass",
                        "return self.__coins",
                        "coins = self.__coins",
                        "return self.coins",
                        "The caller needs a value from this method and the wallet has only the named attribute.",
                        "The method must read self.__coins and return its value so the caller can add 1.",
                    ),
                    (
                        {
                            "coins = self.__coins": "This only creates a local value. Ending the method here would send None back to the caller.",
                            "return self.coins": "The public name coins is different from the stored attribute __coins.",
                        },
                        "A Python method sets n = self.__stock. Which final line lets the caller compare the stock with zero?",
                        "return n", "print(n)",
                        "The comparison needs the returned number. Printing only displays it.",
                    ),
                ),
                (
                    (
                        "A Python method get_fuel(self) returns an integer. Which expression tests whether the object van has fewer than 5 units of fuel?",
                        "van.get_fuel() < 5",
                        "van.get_fuel < 5",
                        "van.get_fuel(5) < 5",
                        "Which part of the expression obtains the number, and which part compares it?",
                        "Call the method on van with no extra argument. Compare the returned fuel level with 5.",
                    ),
                    (
                        {
                            "van.get_fuel < 5": "This compares the method itself with an integer. The method has not been called.",
                            "van.get_fuel(5) < 5": "The threshold belongs in the comparison. This method accepts no threshold argument.",
                        },
                        "The Python object team has a method score(self) that returns 8. Which expression evaluates to True?",
                        "team.score() == 8", "team.score == 8",
                        "Only the method call produces the number 8 for comparison.",
                    ),
                ),
                (
                    (
                        "A Python class sets self.__limit = 10. Its own method later runs self.__limit = 12. Why can a getter in that class now read 12 from self.__limit?",
                        "Python rewrites the name consistently in all three methods.",
                        "The first assignment made the value read-only.",
                        "Each method gets its own separate copy of the attribute.",
                        "Consider which class defines the three methods.",
                        "Python uses the same class name when rewriting __limit in each method. The later write updates the same instance attribute.",
                    ),
                    (
                        {
                            "The first assignment made the value read-only.": "A double underscore does not prevent a later write from inside the class.",
                            "Each method gets its own separate copy of the attribute.": "A separate copy per method could not pass the updated value to the getter. The attribute belongs to the instance.",
                        },
                        "A Python class sets self.__mode = 'auto' and later sets self.mode = 'off'. What does a getter in that class read from self.__mode?",
                        "'auto'", "'off'",
                        "Name mangling keeps __mode distinct from the public attribute mode.",
                    ),
                ),
                (
                    (
                        "The caller expects 3. What does this Python code actually store in total?\n"
                        "class Box:\n    def get_count(self):\n        print(3)\n\nbox = Box()\ntotal = box.get_count()",
                        "None", "3", "0",
                        "Find the statement that determines what the caller receives.",
                        "The method displays 3 but reaches the end without returning a value. Assigning its result stores None.",
                    ),
                    (
                        {
                            "3": "That number is displayed. The method would need to return 3 to store it in total.",
                            "0": "Python does not supply a default integer when a method finishes without a return statement.",
                        },
                        "A Python method only runs print(False). What value is stored by result = item.show() when it calls this method?",
                        "None", "False",
                        "The Boolean is printed. The method has no return statement, so its result is None.",
                    ),
                ),
            ),
            (  # Validated setters
                (
                    (
                        "A Python setter already checks n >= 2. It must accept exactly the integers 2 to 5 inclusive. Which full test enforces both limits?",
                        "n >= 2 and n <= 5",
                        "n >= 2 and n >= 5",
                        "n >= 2 or n <= 5",
                        "Check which way the comparison at the maximum should face.",
                        "The number must reach the minimum and stay at or below the maximum. A value of 5 is allowed.",
                    ),
                    (
                        {
                            "n >= 2 and n >= 5": "This accepts 6 and rejects 3. The second comparison sets another minimum.",
                            "n >= 2 or n <= 5": "Passing either test is enough with or. For example, 1 passes the upper test.",
                        },
                        "A temperature setter accepts integers from -2 to 2 inclusive. Which test accepts both endpoints and rejects -3?",
                        "-2 <= t <= 2", "-2 < t <= 2",
                        "The lower endpoint must pass, so the test allows equality at -2.",
                    ),
                ),
                (
                    (
                        "A game starts at level 1. set_level(n) stores an integer from 1 to 4 inclusive and otherwise keeps the last valid level. What does this Python code display?\n"
                        "game.set_level(4)\ngame.set_level(5)\nprint(game.level)",
                        "4", "1", "5",
                        "Trace the effect of the maximum valid request before testing the next request.",
                        "The setter stores 4. The request for 5 is invalid, so the level remains 4.",
                    ),
                    (
                        {
                            "1": "The first call succeeded. The later rejection does not start the game again.",
                            "5": "This is the last requested level, but it exceeds the maximum and cannot be stored.",
                        },
                        "A timer accepts whole minutes from 1 to 9 and ignores other inputs. Starting at 5, it receives 2 and then 0. What is its final setting?",
                        "2", "0",
                        "The valid setting 2 survives the rejected request for zero minutes.",
                    ),
                ),
                (
                    (
                        "A Python method must accept a non-negative integer n and leave the old value untouched for negative n. Where should self.stock = n go?\n"
                        "def set_stock(self, n):\n    if n < 0:\n        return False\n    return True",
                        "Immediately before return True, outside the if",
                        "Before the if statement",
                        "After return True, outside the if",
                        "Locate the line reached only on success while the method is still running.",
                        "Invalid input exits at return False. A valid update must run after that test and before the successful return.",
                    ),
                    (
                        {
                            "Before the if statement": "The invalid input would already be stored by the time the method returned False.",
                            "After return True, outside the if": "A return ends the call. The assignment would never run, even for a valid value.",
                        },
                        "A setter returns False immediately for any n below 1. It assigns self.size = n only after that test. If size was 7, what remains after a call with n = 0?",
                        "7", "0",
                        "The rejection ends the call before the assignment can change the stored size.",
                    ),
                ),
                (
                    (
                        "A lift should accept floors 1 to 9 inclusive. A test with floor 5 passed. Which extra input would expose the error in the Python test 1 <= floor < 9?",
                        "9", "8", "10",
                        "Choose a test where the expected result differs from the result of the condition.",
                        "The lift should accept the top floor. The strict upper test rejects 9.",
                    ),
                    (
                        {
                            "8": "Floor 8 is below the upper limit and passes correctly. It cannot reveal the missing endpoint.",
                            "10": "Floor 10 is outside the permitted range. The code correctly rejects it.",
                        },
                        "A PIN length should be 4 to 6 digits inclusive. Which input exposes the mistake in 4 < length <= 6?",
                        "4", "6",
                        "The test rejects the shortest permitted length because equality is missing at the lower end.",
                    ),
                ),
            ),
        ),
        (
            (
                "Read the values of time and place before choosing the order of the call.",
                "Which name will still be available through the key object after the call?",
                "Sketch one starting count for each constructor call.",
                "Trace where right points when the flag's name changes.",
            ),
            (
                "Will a local assignment alone put an integer into the addition?",
                "Which parameters appear after the instance in the method header?",
                "Decide whether two leading underscores make an attribute immutable.",
                "Trace the display and the assignment on separate lines.",
            ),
            (
                "Try one value in the middle of the range and one just outside it.",
                "Distinguish a rejected change from a reset to the initial level.",
                "Trace one negative input and one positive input through the two returns.",
                "Compare a floor on the boundary with a floor just outside it.",
            ),
        ),
    ),
)
