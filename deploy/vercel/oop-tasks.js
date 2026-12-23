window.OOPTasks = [
  {
    "id": "constructor",
    "title": "Build a library book",
    "skill": "Constructor and getters",
    "brief": "Your school library needs one Book object for each edition of a title. Complete the class so a catalogue can read the details.",
    "requirements": [
      "Book(title, year) stores a string in self.__title and an integer in self.__year. Use these exact private names.",
      "Return those values from get_title() and get_year(). Keep each book’s data separate.",
      "Return the title, a space and the year in parentheses from label()."
    ],
    "starter": "class Book:\n    def __init__(self, title, year):\n        # Two leading underscores mark a private field in this exercise.\n        # TODO Store title and year on this book.\n        pass\n\n    def get_title(self):\n        # TODO Return this book's title.\n        pass\n\n    def get_year(self):\n        # TODO Return the year as an integer.\n        pass\n\n    def label(self):\n        # TODO Return a single string for the catalogue.\n        pass\n",
    "hint": "In the constructor, self refers to the new book. Assign each parameter to a field on self so other methods can use it.",
    "example": "book = Book(\"Moon Atlas\", 2024)\nbook.get_title()  # \"Moon Atlas\"\nbook.get_year()   # 2024\nbook.label()      # \"Moon Atlas (2024)\"",
    "tests": [
      {
        "name": "Private fields",
        "code": "book = Book(\"Shore Birds\", 2017)\nother = Book(\"Field Notes\", 2022)\nassert getattr(book, \"_Book__title\", None) == \"Shore Birds\", \"Store the title in self.__title on each book.\"\nyear = getattr(book, \"_Book__year\", None)\nassert isinstance(year, int) and year == 2017, \"Store the year as an integer in self.__year.\"",
        "hint": "Use exactly two leading underscores on each field. Python changes these names internally when it builds the class."
      },
      {
        "name": "Title getter",
        "code": "book = Book(\"An Ocean of Stars\", 2019)\nassert book.get_title() == \"An Ocean of Stars\", \"get_title() should return the original title, including spaces.\"",
        "hint": "Return the value you stored on self. Printing it does not give the caller a value."
      },
      {
        "name": "Year getter",
        "code": "book = Book(\"Street Trees\", 1984)\nyear = book.get_year()\nassert isinstance(year, int) and year == 1984, \"get_year() should return the integer 1984.\"",
        "hint": "Keep the year as an integer. Convert it to text only when you build the label."
      },
      {
        "name": "Independent books",
        "code": "first = Book(\"Tides\", 2008)\nsecond = Book(\"Orbits\", 2020)\nassert (first.get_title(), first.get_year()) == (\"Tides\", 2008), \"The first book lost its data after another book was created.\"\nassert (second.get_title(), second.get_year()) == (\"Orbits\", 2020), \"The second book should keep its own details.\"",
        "hint": "Store the two fields on self inside __init__. A shared class variable can be overwritten when you create another book."
      },
      {
        "name": "Catalogue label",
        "code": "atlas = Book(\"World Maps\", 2018)\nguide = Book(\"Glaciers\", 2025)\nassert atlas.label() == \"World Maps (2018)\", \"The first label should still use World Maps and 2018.\"\nassert guide.label() == \"Glaciers (2025)\", \"Use one space before the opening parenthesis and keep this book’s own values.\"",
        "hint": "Combine the title and year into one string. Check the space and both parentheses against the example."
      }
    ]
  },
  {
    "id": "setter",
    "title": "Track reading progress",
    "skill": "Validated setters and state",
    "brief": "A reading app saves a page number when the reader stops. Reject impossible page numbers without losing the previous bookmark.",
    "requirements": [
      "ReadingLog(pages) receives a positive integer. Start at page 0 and return the saved page from get_page().",
      "set_page(page) receives an integer. Save any value from 0 through pages inclusive and return True. Moving backwards is allowed.",
      "For any other integer, return False and keep the saved page unchanged.",
      "pages_left() returns the total pages minus the saved page."
    ],
    "starter": "class ReadingLog:\n    def __init__(self, pages):\n        # TODO Save the length of the book and set the starting page.\n        pass\n\n    def get_page(self):\n        # TODO Return the saved page.\n        pass\n\n    def set_page(self, page):\n        # TODO Validate before changing the bookmark.\n        pass\n\n    def pages_left(self):\n        # TODO Calculate the pages still to read.\n        pass\n",
    "hint": "Check both limits before assigning a new value. A rejected update should leave the current state untouched.",
    "example": "log = ReadingLog(80)\nlog.set_page(30)  # True\nlog.set_page(81)  # False\nlog.get_page()    # 30\nlog.pages_left()  # 50",
    "tests": [
      {
        "name": "Starting page",
        "code": "assert ReadingLog(75).get_page() == 0, \"A new reading log should start on page 0.\"",
        "hint": "Initialise a separate bookmark in the constructor. The book length and starting page have different roles."
      },
      {
        "name": "Moving the bookmark",
        "code": "log = ReadingLog(120)\nassert log.set_page(42) is True, \"Saving page 42 should return True.\"\nassert log.get_page() == 42, \"Save the new page on this reading log.\"\nanother = ReadingLog(12)\nassert log.get_page() == 42, \"Opening a second book should leave the first bookmark on page 42.\"\nassert log.set_page(9) is True, \"Moving back from page 42 to page 9 should return True.\"\nassert log.get_page() == 9, \"After moving back, the saved page should be 9.\"",
        "hint": "Keep a separate bookmark on each log. A reader can move backwards as well as forwards."
      },
      {
        "name": "Both endpoints",
        "code": "log = ReadingLog(16)\nassert log.set_page(16) is True, \"The last page must be allowed.\"\nassert log.get_page() == 16, \"Save the final page when the reader reaches it.\"\nassert log.set_page(0) is True, \"Page 0 is a valid bookmark.\"\nassert log.get_page() == 0, \"Saving page 0 should reset the bookmark.\"",
        "hint": "Both limits are inclusive. Check what your comparisons do when the new value equals either limit."
      },
      {
        "name": "Rejected changes",
        "code": "log = ReadingLog(22)\nlog.set_page(8)\nassert log.set_page(-1) is False, \"A negative page must return False.\"\nassert log.get_page() == 8, \"A negative page must leave page 8 saved.\"\nassert log.set_page(23) is False, \"A page beyond the end must return False.\"\nassert log.get_page() == 8, \"A page beyond the end must leave page 8 saved.\"\nassert log.set_page(2) is True, \"Rejecting a page should still allow later valid changes.\"\nassert log.get_page() == 2, \"Save the next valid page after an invalid attempt.\"",
        "hint": "Move the assignment into the valid branch. On rejection, return False without resetting the bookmark."
      },
      {
        "name": "Remaining pages",
        "code": "log = ReadingLog(45)\nassert log.pages_left() == 45, \"All 45 pages should remain at the start.\"\nlog.set_page(11)\nassert log.pages_left() == 34, \"After page 11, 34 of 45 pages remain.\"\nlog.set_page(45)\nassert log.pages_left() == 0, \"No pages remain after the final page.\"\nlog.set_page(7)\nassert log.pages_left() == 38, \"Moving back to page 7 leaves 38 pages, even after finishing the book.\"",
        "hint": "Use the current page each time pages_left() runs so updates are reflected immediately."
      }
    ]
  },
  {
    "id": "collection",
    "title": "Search magazine issues",
    "skill": "Lists of objects",
    "brief": "The magazine archive keeps Issue objects in arrival order. Use the supplied class to search the list without rearranging it.",
    "requirements": [
      "count_since(issues, year) returns the number of issues published in that year or later.",
      "newest(issues) returns the original Issue with the highest year. For a tie, return the first one in the list.",
      "For an empty list, return 0 from count_since() and None from newest().",
      "Keep the original list and all its objects in their existing order."
    ],
    "starter": "class Issue:\n    def __init__(self, year):\n        self.__year = year\n\n    def get_year(self):\n        return self.__year\n\n\ndef count_since(issues, year):\n    # TODO Count all qualifying objects.\n    pass\n\n\ndef newest(issues):\n    # TODO Return an object from the list, or None.\n    pass\n",
    "hint": "Keep a reference to the best issue seen so far. Replace it only when a strictly newer year appears.",
    "example": "a = Issue(2018)\nb = Issue(2022)\nc = Issue(2022)\ncount_since([a, b, c], 2022)  # 2\nnewest([a, b, c]) is b         # True",
    "tests": [
      {
        "name": "Count from a year",
        "code": "issues = [Issue(2021), Issue(2019), Issue(2021), Issue(2024)]\nassert count_since(issues, 2021) == 3, \"Both 2021 issues and the 2024 issue should count.\"\nassert count_since(issues, 2025) == 0, \"No issue reaches 2025.\"\nassert count_since([Issue(2020)], 2018) == 1, \"An issue published after the threshold counts even when no issue matches it exactly.\"",
        "hint": "Call get_year() on each issue and include every year equal to the threshold. Count repeated years separately."
      },
      {
        "name": "Newest object",
        "code": "latest = Issue(2023)\nissues = [Issue(2019), latest, Issue(2008)]\nassert newest(issues) is latest, \"Return the 2023 Issue object from the middle of the list.\"\nassert newest([latest, Issue(2008)]) is latest, \"A newer issue can already be at the start.\"\nassert newest([Issue(2008), latest]) is latest, \"Include the final element in the search.\"\nassert newest([latest]) is latest, \"An archive with one issue should return that issue.\"",
        "hint": "Use the first issue as a candidate, compare every remaining year and return the original object."
      },
      {
        "name": "First in a tie",
        "code": "first = Issue(2020)\nother = Issue(2020)\nassert newest([Issue(2013), first, other]) is first, \"Two issues share 2020. Keep the first of the two.\"",
        "hint": "An equal year should leave the current winner unchanged."
      },
      {
        "name": "Empty archive",
        "code": "assert count_since([], 2020) == 0, \"An empty archive should have a count of 0.\"\nassert newest([]) is None, \"An empty archive has no newest issue. Return None.\"",
        "hint": "Handle the empty list before reading its first element. A counter can start at zero."
      },
      {
        "name": "Arrival order",
        "code": "original = [Issue(2015), Issue(2023), Issue(1999)]\nitems = original[:]\nassert count_since(items, 2010) == 2, \"The two later issues should count.\"\nassert items == original, \"Counting changed the arrival order.\"\nassert newest(items) is original[1], \"The second issue should be returned.\"\nassert items == original, \"Searching changed the arrival order.\"",
        "hint": "Use a loop or search a separate copy. Sorting the supplied list in place loses the archive order."
      }
    ]
  },
  {
    "id": "aggregation",
    "title": "Share articles between lists",
    "skill": "Aggregation",
    "brief": "Two reading groups can recommend the same Article. When an editor revises its reading time, every list containing it should reflect the change.",
    "requirements": [
      "Create an empty ReadingList() with its own collection of articles.",
      "add(article) appends the supplied object. The same article may appear more than once.",
      "at(index) returns the original Article at that position. Indices start at 0 and are always valid.",
      "total_minutes() sums the current reading times of all entries. Return 0 for an empty list."
    ],
    "starter": "class Article:\n    def __init__(self, minutes):\n        self.__minutes = minutes\n\n    def get_minutes(self):\n        return self.__minutes\n\n    def set_minutes(self, minutes):\n        self.__minutes = minutes\n\n\nclass ReadingList:\n    def __init__(self):\n        # TODO Give this group its own empty list.\n        pass\n\n    def add(self, article):\n        # TODO Keep the supplied object.\n        pass\n\n    def at(self, index):\n        # TODO Return the object at this position.\n        pass\n\n    def total_minutes(self):\n        # TODO Use each article's current reading time.\n        pass\n",
    "hint": "An Article can exist outside the ReadingList. Store a reference to it and read its minutes when someone requests the total.",
    "example": "story = Article(8)\ngroup = ReadingList()\ngroup.add(story)\ngroup.at(0) is story    # True\nstory.set_minutes(10)\ngroup.total_minutes()   # 10",
    "tests": [
      {
        "name": "Empty list",
        "code": "assert ReadingList().total_minutes() == 0, \"A new reading list should total 0 minutes.\"",
        "hint": "Start the running total at zero so it works even when the loop visits no articles."
      },
      {
        "name": "Original objects",
        "code": "short = Article(4)\nlong = Article(11)\ngroup = ReadingList()\ngroup.add(long)\ngroup.add(short)\nassert group.at(0) is long, \"Position 0 must refer to the first Article supplied.\"\nassert group.at(1) is short, \"Position 1 must refer to the second Article supplied.\"\ngroup.add(long)\nassert group.at(2) is long, \"The repeated article should also be at position 2.\"",
        "hint": "Append the supplied Article and return that same object when asked for its index."
      },
      {
        "name": "Repeated entries",
        "code": "story = Article(5)\ngroup = ReadingList()\ngroup.add(story)\ngroup.add(Article(7))\ngroup.add(story)\nassert group.total_minutes() == 17, \"Count all three entries, including both copies of the 5-minute entry.\"",
        "hint": "Visit each list position in turn. A set or a duplicate check would discard a valid second entry."
      },
      {
        "name": "Revised times",
        "code": "story = Article(9)\ngroup = ReadingList()\ngroup.add(story)\ngroup.add(Article(6))\nassert group.total_minutes() == 15, \"Before the edit the two articles take 9 and 6 minutes.\"\nstory.set_minutes(3)\nassert group.total_minutes() == 9, \"The revised article takes 3 minutes. With the other 6, the total should be 9.\"",
        "hint": "Read each article’s current minutes whenever a total is requested. An earlier total can become stale."
      },
      {
        "name": "Shared article, separate lists",
        "code": "shared = Article(5)\na = ReadingList()\nb = ReadingList()\na.add(shared)\na.add(Article(2))\nb.add(shared)\nshared.set_minutes(7)\nassert a.total_minutes() == 9, \"Group A has the revised article plus a 2-minute article.\"\nassert b.total_minutes() == 7, \"Group B should see the edit but no extra article.\"",
        "hint": "Create a fresh collection in each constructor. Two lists can still hold a reference to the same Article."
      }
    ]
  },
  {
    "id": "inheritance",
    "title": "Add digital editions",
    "skill": "Inheritance and super",
    "brief": "Every LibraryItem has a catalogue code. An EBook also needs its download size. Reuse the supplied parent class for the code.",
    "requirements": [
      "Make EBook inherit from LibraryItem. Its constructor receives a string code and a positive integer size_kb.",
      "Call super().__init__(code) once to initialise the parent. Keep get_code() working for each edition.",
      "Store the size on the object and return it from get_size_kb().",
      "fits(free_kb) returns True when the entire download fits, including an exact fit. Otherwise return False."
    ],
    "starter": "class LibraryItem:\n    def __init__(self, code):\n        self.__code = code\n\n    def get_code(self):\n        return self.__code\n\n\n# TODO Change the next line to inherit from LibraryItem.\nclass EBook:\n    def __init__(self, code, size_kb):\n        # TODO Set up the parent and store the download size.\n        pass\n\n    def get_size_kb(self):\n        # TODO Return the size in kilobytes.\n        pass\n\n    def fits(self, free_kb):\n        # TODO Compare the size with the available space.\n        pass\n",
    "hint": "Let the parent constructor handle its own private code. Your subclass only needs to store the extra field.",
    "example": "guide = EBook(\"A17\", 240)\nguide.get_code()     # \"A17\"\nguide.get_size_kb()  # 240\nguide.fits(240)      # True\nguide.fits(239)      # False",
    "tests": [
      {
        "name": "Class relationship",
        "code": "assert issubclass(EBook, LibraryItem), \"An EBook should be a subclass of LibraryItem.\"\nassert EBook is not LibraryItem, \"EBook should extend the existing class.\"",
        "hint": "Put the parent class name in parentheses in the EBook class header."
      },
      {
        "name": "Parent constructor",
        "code": "assert issubclass(EBook, LibraryItem), \"Set up inheritance before using super().\"\ncalls = []\nclass InitRecorder(LibraryItem):\n    def __init__(self, code):\n        calls.append(code)\n        super().__init__(code)\n\nclass CheckedBook(EBook, InitRecorder):\n    pass\n\nCheckedBook(\"D04\", 72)\nassert calls == [\"D04\"], \"Use super().__init__(code) once with the supplied code.\"",
        "hint": "Inside EBook.__init__, call the next constructor with super(). Pass just the code. Python supplies self."
      },
      {
        "name": "Inherited code",
        "code": "a = EBook(\"M06\", 72)\nb = EBook(\"K53\", 48)\nassert a.get_code() == \"M06\", \"The first edition should keep its own code.\"\nassert b.get_code() == \"K53\", \"The second edition should have its own code.\"",
        "hint": "Let LibraryItem create its private field. A private __code created inside EBook belongs to a different class."
      },
      {
        "name": "Download size",
        "code": "a = EBook(\"R05\", 31)\nb = EBook(\"R06\", 64)\nassert a.get_size_kb() == 31, \"The first edition should keep its 31 kB size.\"\nassert b.get_size_kb() == 64, \"The second edition should store 64 kB.\"",
        "hint": "Save the size on self in the child constructor, then read the same field in get_size_kb()."
      },
      {
        "name": "Space available",
        "code": "book = EBook(\"P28\", 128)\nassert book.fits(128) is True, \"An exact fit should be accepted.\"\nassert book.fits(192) is True, \"A 128 kB file fits into 192 kB.\"\nassert book.fits(127) is False, \"A 128 kB file cannot fit into 127 kB.\"\nsmall = EBook(\"C11\", 20)\nassert small.fits(25) is True, \"A 20 kB file fits into 25 kB.\"\nassert book.fits(25) is False, \"The original 128 kB file still needs more than 25 kB.\"",
        "hint": "Compare available space with the stored size and return the Boolean result. Test the equality case."
      }
    ]
  },
  {
    "id": "polymorphism",
    "title": "Calculate late fees",
    "skill": "Overriding and polymorphism",
    "brief": "The library charges 4 cents per late day on a standard Loan. Different loans offer different discounts. Calculate one bill for a mixed list.",
    "requirements": [
      "Keep the supplied Loan class. Each days argument is a non-negative integer and fees are in cents.",
      "Override fee(days) in StudentLoan. Its first 2 late days are free, then charge 4 cents for each extra day.",
      "Override fee(days) in StaffLoan. Charge 4 cents per day up to a maximum of 30 cents per loan.",
      "total_fees(loans, days) calls each object’s fee(days) and returns their sum. Support new subclasses and return 0 for an empty list."
    ],
    "starter": "class Loan:\n    def fee(self, days):\n        return 4 * days\n\n\nclass StudentLoan(Loan):\n    def fee(self, days):\n        # TODO Allow two free days.\n        pass\n\n\nclass StaffLoan(Loan):\n    def fee(self, days):\n        # TODO Cap the fee at 30 cents.\n        pass\n\n\ndef total_fees(loans, days):\n    # TODO Ask each object for its fee.\n    pass\n",
    "hint": "Call the same method name on every object in the loop. Python selects the method for the current loan.",
    "example": "loans = [Loan(), StudentLoan(), StaffLoan()]\nloans[1].fee(3)       # 4\nloans[2].fee(10)      # 30\ntotal_fees(loans, 3)  # 28",
    "tests": [
      {
        "name": "Student grace period",
        "code": "assert issubclass(StudentLoan, Loan), \"StudentLoan should inherit from Loan.\"\nloan = StudentLoan()\nassert loan.fee(0) == 0, \"A student loan returned on time has no fee.\"\nassert loan.fee(1) == 0, \"The first late day is free.\"\nassert loan.fee(2) == 0, \"The second late day is also free.\"\nassert loan.fee(3) == 4, \"The third late day is the first chargeable day.\"\nassert loan.fee(5) == 12, \"Only three of five late days are chargeable.\"\nassert loan.fee(12) == 40, \"A student loan has two free days. Only staff loans have a cap.\"",
        "hint": "Remove the free days before multiplying by the rate. Never charge a negative amount."
      },
      {
        "name": "Staff fee cap",
        "code": "assert issubclass(StaffLoan, Loan), \"StaffLoan should inherit from Loan.\"\nloan = StaffLoan()\nassert loan.fee(0) == 0, \"An on-time return is free.\"\nassert loan.fee(1) == 4, \"Staff pay the normal rate from the first late day.\"\nassert loan.fee(7) == 28, \"Seven days at 4 cents per day is below the cap.\"\nassert loan.fee(8) == 30, \"The fee first reaches the 30-cent cap on day 8.\"\nassert loan.fee(20) == 30, \"The fee should stay at the cap for longer delays.\"",
        "hint": "Calculate the usual fee first, then compare that amount in cents with the cap."
      },
      {
        "name": "Mixed bill",
        "code": "assert Loan().fee(9) == 36, \"Keep the standard rate at 4 cents per day.\"\nloans = [StaffLoan(), Loan(), StudentLoan()]\nassert total_fees(loans, 9) == 94, \"At nine days the three fees are 30, 36 and 28 cents.\"\nassert total_fees([StudentLoan(), Loan()], 1) == 4, \"At one day a student and a standard loan cost 4 cents together.\"",
        "hint": "Add one fee for every loan using the same number of days. Each object applies its own discount."
      },
      {
        "name": "Empty bill",
        "code": "assert total_fees([], 6) == 0, \"No loans should give a total of 0 cents.\"",
        "hint": "An empty list should skip the loop and leave the starting total unchanged."
      },
      {
        "name": "New loan type",
        "code": "class GuestLoan(Loan):\n    def fee(self, days):\n        return days * 3\n\nloans = [GuestLoan(), Loan(), GuestLoan()]\nassert total_fees(loans, 4) == 40, \"Two new loans at 3 cents per day and one standard loan should total 40 cents.\"\n\nclass FlatLoan(Loan):\n    def fee(self, days):\n        return 5 if days else 0\n\nassert total_fees([FlatLoan(), GuestLoan()], 3) == 14, \"A flat 5-cent fee plus a 9-cent guest fee should total 14 cents.\"",
        "hint": "Call fee(days) on each loan instead of selecting rates with a list of known class names."
      }
    ]
  }
];
