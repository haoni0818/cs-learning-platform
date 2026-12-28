'use strict';

// Independent practice. Preserve the six existing IDs, local drafts and course order.
// The Python runner receives only the published checks and the learner’s current code.
window.OOPTasks = window.OOPTasks.concat([
  {
    "id": "insertpasses",
    "group": "Algorithms and files",
    "title": "Rank a set of scores",
    "skill": "Insertion sort",
    "brief": "Teams submit integer scores in arrival order. A result is a pair (score, label). Sort from lowest to highest and keep tied teams in arrival order.",
    "requirements": [
      "Work on a copy of entries. Insert one pair at a time into the sorted section on the left, starting at index 1.",
      "Return a list of snapshots. Each snapshot must show the entire list just after one insertion, even when nothing moved.",
      "Keep each snapshot independent. Zero or one entry needs no passes."
    ],
    "starter": "def rank_passes(entries):\n    work = entries[:]\n    passes = []\n    for i in range(1, len(work)):\n        # Insert work[i] into the sorted prefix.\n        # Keep a copy of the whole list after this pass.\n        pass\n    return passes\n",
    "hint": "Save the incoming pair before shifting. Compare scores only. Stop when the score on the left is equal to or smaller than the incoming one.",
    "example": "rank_passes([(5, 'A'), (2, 'B'), (2, 'C')])\n# [\n#   [(2, 'B'), (5, 'A'), (2, 'C')],\n#   [(2, 'B'), (2, 'C'), (5, 'A')]\n# ]",
    "follow": [
      "Why can an already sorted list still need extra memory here?",
      "For n entries, the trace stores n − 1 lists of length n. The snapshots use O(n²) space even if no entry moves. An in-place insertion sort without the trace needs only O(1) extra space."
    ],
    "tests": [
      {
        "name": "One insertion",
        "code": "assert rank_passes([(8, 'P'), (3, 'Q')]) == [[(3, 'Q'), (8, 'P')]], \"Return a list containing the full first pass.\"",
        "hint": "Move the larger score one space right before you place the smaller pair."
      },
      {
        "name": "Every pass",
        "code": "rows = [(7, 'D'), (4, 'E'), (1, 'F')]\nassert rank_passes(rows) == [[(4, 'E'), (7, 'D'), (1, 'F')], [(1, 'F'), (4, 'E'), (7, 'D')]], \"An earlier snapshot changed or was skipped.\"",
        "hint": "Append a copy of the current list after the inner loop."
      },
      {
        "name": "Tie order",
        "code": "assert rank_passes([(4, 'Z'), (4, 'A'), (2, 'K')]) == [[(4, 'Z'), (4, 'A'), (2, 'K')], [(2, 'K'), (4, 'Z'), (4, 'A')]], \"The entry labelled Z arrived first.\"",
        "hint": "Comparing whole pairs may use the label as a second key. Compare only the score."
      },
      {
        "name": "Original list",
        "code": "rows = [(0, 'B'), (-2, 'X')]\nassert rank_passes(rows) == [[(-2, 'X'), (0, 'B')]]\nassert rows == [(0, 'B'), (-2, 'X')], \"The caller needs the original arrival order.\"",
        "hint": "Copy the list before moving any pair. A score may be negative."
      },
      {
        "name": "No passes",
        "code": "assert rank_passes([]) == []\nassert rank_passes([(1, 'A')]) == []",
        "hint": "A single entry is already the initial sorted section."
      }
    ]
  },
  {
    "id": "recursefind",
    "group": "Algorithms and files",
    "title": "Trace a recursive search",
    "skill": "Binary search and recursion",
    "brief": "Complete Search.locate for a list of distinct integers in ascending order. The low and high indices are both inclusive. Only the supplied interval may be searched.",
    "requirements": [
      "Return the index in the original list, or −1 if the target is missing. Check for an empty interval before indexing.",
      "Use (low + high) // 2 for the middle index. Keep the original list unchanged.",
      "On a mismatch return the result of self.locate on the remaining half. The checker records the bounds of each call, including the empty interval."
    ],
    "starter": "class Search:\n    def locate(self, values, target, low, high):\n        # Check the stopping cases.\n        # Call self.locate on a smaller range.\n        pass\n",
    "hint": "Write down the one index you have just ruled out. The next call must exclude it. Pass the result back to the caller.",
    "example": "s = Search()\ns.locate([3, 8, 11, 14], 11, 0, 3)  # 2\n# Bounds (0, 3) then (2, 3)\ns.locate([3, 8, 11, 14], 3, 1, 3)   # -1",
    "follow": [
      "What stays on the call stack while the next half is searched?",
      "Each unfinished call keeps its local bounds and a return point. On success or an empty range, the result travels back through these calls. Halving the range gives O(log n) stack space in the worst case."
    ],
    "tests": [
      {
        "name": "Empty interval",
        "code": "s = Search()\nassert s.locate([], 8, 0, -1) == -1\nassert s.locate([7, 9], 9, 1, 0) == -1",
        "hint": "Check whether low is greater than high before reading any element."
      },
      {
        "name": "One item left",
        "code": "s = Search()\nassert s.locate([4, 7, 9], 7, 1, 1) == 1\nassert s.locate([4, 7, 9], 4, 1, 1) == -1",
        "hint": "When low equals high there is still one candidate."
      },
      {
        "name": "Keep the interval",
        "code": "s = Search()\ndata = [-3, 0, 1, 8, 9]\nassert s.locate(data, -3, 1, 4) == -1\nassert s.locate(data, 9, 1, 4) == 4\nassert data == [-3, 0, 1, 8, 9]",
        "hint": "Keep indices relative to the original list. Do not search the excluded prefix."
      },
      {
        "name": "Right then left",
        "code": "class Trace(Search):\n    def locate(self, values, target, low, high):\n        self.calls.append((low, high))\n        return super().locate(values, target, low, high)\ns = Trace()\ns.calls = []\nassert s.locate([2, 5, 8, 10, 13, 17], 10, 0, 5) == 3\nassert s.calls == [(0, 5), (3, 5), (3, 3)], \"Check the inclusive bounds passed to self.locate.\"",
        "hint": "Use self.locate so each call is recorded. Exclude the middle index from both possible next ranges."
      },
      {
        "name": "Unsuccessful search",
        "code": "class Trace(Search):\n    def locate(self, values, target, low, high):\n        self.calls.append((low, high))\n        return super().locate(values, target, low, high)\ns = Trace()\ns.calls = []\nassert s.locate([2, 5, 8, 10, 13, 17], 4, 0, 5) == -1\nassert s.calls == [(0, 5), (0, 1), (1, 1), (1, 0)], \"Check the inclusive bounds passed to self.locate.\"",
        "hint": "Use self.locate so each call is recorded. Exclude the middle index from both possible next ranges."
      }
    ]
  },
  {
    "id": "unlink",
    "group": "Algorithms and files",
    "title": "Recycle a linked node",
    "skill": "Linked lists and free space",
    "brief": "Two parallel arrays represent a linked list and a separate chain of free nodes. data[i] holds a label and links[i] holds the next index. head and free point to the first nodes of their chains. A pointer of −1 ends a chain.",
    "requirements": [
      "Follow the active chain from head. Remove only the first node whose label equals target. Inputs are valid, disjoint chains.",
      "Update links in place. Move the removed node to the front of the free chain and keep all labels in data unchanged.",
      "Return (head, free) after the operation. If no active node matches, change nothing."
    ],
    "starter": "def remove_first(data, links, head, free, target):\n    # Keep the previous index while following links.\n    # Reconnect the list before reusing a node.\n    pass\n",
    "example": "data = ['B', 'C', 'A', 'D']\nlinks = [1, -1, 0, -1]\n# Active 2 → 0 → 1. Free 3.\nremove_first(data, links, 2, 3, 'B')\n# Returns (2, 0)\n# links is now [3, -1, 1, -1]",
    "hint": "Save the successor of the matching node. Either head or the previous node must now point to that successor. Only then reuse the removed node’s link.",
    "follow": [
      "How does a pointer to a record differ from copying that record?",
      "A pointer identifies the location of the original record. Two links to that location reach the same node. A separate copy holds its own fields. These Python indices simulate pointers."
    ],
    "tests": [
      {
        "name": "Remove the head",
        "code": "data = ['P', 'Q', 'R']\nlinks = [-1, 0, -1]\nassert remove_first(data, links, 1, 2, 'Q') == (0, 1)\nassert links == [-1, 2, -1]\nassert data == ['P', 'Q', 'R']",
        "hint": "The head has no predecessor. Its old successor becomes the new head."
      },
      {
        "name": "Middle node",
        "code": "data = ['B', 'D', 'A', 'C', 'E']\nlinks = [3, 4, 0, -1, -1]\nassert remove_first(data, links, 2, 1, 'B') == (2, 0)\nassert links == [1, 4, 3, -1, -1], \"Keep the free chain 0 to 1 to 4.\"",
        "hint": "Visit nodes by their links, even when the next node has a lower index."
      },
      {
        "name": "Tail and no free nodes",
        "code": "links = [1, -1, 0]\nassert remove_first(['B', 'C', 'A'], links, 2, -1, 'C') == (2, 1)\nassert links == [-1, -1, 0]",
        "hint": "The predecessor becomes the tail. The removed node starts a previously empty free chain."
      },
      {
        "name": "First match in chain order",
        "code": "links = [-1, 0, 1]\nassert remove_first(['A', 'A', 'C'], links, 2, -1, 'A') == (2, 1)\nassert links == [-1, -1, 0]",
        "hint": "A scan of the array from index 0 would find the wrong copy."
      },
      {
        "name": "Inactive and missing targets",
        "code": "links = [1, -1]\nassert remove_first(['P', 'Q'], links, -1, 0, 'P') == (-1, 0)\nassert links == [1, -1]\nassert remove_first(['P', 'Q'], links, 0, -1, 'Z') == (0, -1)\nassert links == [1, -1]",
        "hint": "Stop at −1. Labels still present in free nodes do not count."
      }
    ]
  },
  {
    "id": "treeinsert",
    "group": "Algorithms and files",
    "title": "Add a search-tree leaf",
    "skill": "Binary search trees",
    "brief": "A binary search tree uses three parallel lists. keys[i] is an integer. left[i] and right[i] give child indices, with −1 for a missing child. A non-empty tree has its root at index 0.",
    "requirements": [
      "Insert value by following child indices. Smaller keys belong on the left, larger keys on the right.",
      "Append one leaf to the three lists and link its parent to it. Return the new index. An empty tree needs a root.",
      "If the key already exists, return −1 and leave all three lists unchanged. The input is a valid tree."
    ],
    "starter": "def insert(keys, left, right, value):\n    # Handle the empty tree.\n    # Follow one branch at a time.\n    # Append a leaf only when a child is missing.\n    pass\n",
    "example": "keys = [8, 5, 12]\nleft = [1, -1, -1]\nright = [2, -1, -1]\ninsert(keys, left, right, 7)  # 3\n# keys  = [8, 5, 12, 7]\n# left  = [1, -1, -1, -1]\n# right = [2, 3, -1, -1]",
    "hint": "Before appending, the length of keys is the index reserved for the next leaf. Keep the parent index until you have set its correct child.",
    "follow": [
      "Can a search in this tree take as long as a linear scan?",
      "Yes. Inserting increasing keys into an empty tree can give every node only a right child. A search may visit all n nodes. A balanced tree keeps the worst-case path length logarithmic."
    ],
    "tests": [
      {
        "name": "First root",
        "code": "keys = []\nleft = []\nright = []\nassert insert(keys, left, right, 0) == 0\nassert keys == [0] and left == [-1] and right == [-1]",
        "hint": "Index 0 holds the root. A value of 0 is a valid key."
      },
      {
        "name": "Both directions",
        "code": "keys = [6]\nleft = [-1]\nright = [-1]\nassert insert(keys, left, right, 9) == 1\nassert insert(keys, left, right, -1) == 2\nassert keys == [6, 9, -1]\nassert left == [2, -1, -1] and right == [1, -1, -1]",
        "hint": "Treat −1 as a missing index only when reading a child link. It is a valid value in keys."
      },
      {
        "name": "Inside a subtree",
        "code": "keys = [8, 10, 4]\nleft = [2, -1, -1]\nright = [1, -1, -1]\nassert insert(keys, left, right, 9) == 3\nassert keys == [8, 10, 4, 9]\nassert left == [2, 3, -1, -1] and right == [1, -1, -1, -1]",
        "hint": "At the root follow the right link. At the next node compare the value again."
      },
      {
        "name": "Repeated key",
        "code": "keys = [6, 3, 5]\nleft = [1, -1, -1]\nright = [-1, 2, -1]\nassert insert(keys, left, right, 5) == -1\nassert keys == [6, 3, 5] and left == [1, -1, -1] and right == [-1, 2, -1]",
        "hint": "Check for equality at every node before appending anything."
      },
      {
        "name": "Long branch",
        "code": "keys = [1, 2, 3, 4]\nleft = [-1, -1, -1, -1]\nright = [1, 2, 3, -1]\nassert insert(keys, left, right, 8) == 4\nassert right == [1, 2, 3, 4, -1]\nassert left == [-1, -1, -1, -1, -1]",
        "hint": "Keep following child links until a missing link is reached."
      }
    ]
  },
  {
    "id": "collision",
    "group": "Algorithms and files",
    "title": "Find a free record slot",
    "skill": "Hashing and linear probing",
    "brief": "A file has a fixed number of slots. Its index is modelled by a non-empty Python list. Each slot contains a non-negative integer key or None if free. No keys have been deleted.",
    "requirements": [
      "Start at key % len(slots). If a different key occupies the slot, try the next index, wrapping from the last slot to index 0.",
      "Put the key in the first free slot. If the key is already present, return its index without adding another copy.",
      "Return the index used, or −1 when all slots were examined and the new key cannot fit. Modify the original list in place."
    ],
    "starter": "def reserve(slots, key):\n    # Compute the starting address.\n    # Inspect at most len(slots) positions.\n    pass\n",
    "hint": "Use a bounded loop. Test for None explicitly because 0 is a legitimate key. The remainder operator keeps an index inside the list.",
    "example": "slots = [None, None, None, 3]\nreserve(slots, 7)  # 0\n# 7 % 4 is 3. Slot 3 is occupied.\n# slots = [7, None, None, 3]",
    "follow": [
      "Which two steps must a random-access file use to retrieve key 7 in this example?",
      "Apply the original hash function to obtain slot 3, then compare stored keys while following the same probing sequence. Slot 3 holds key 3, so inspect slot 0 next. The hash locates the first candidate. The stored key confirms the match."
    ],
    "tests": [
      {
        "name": "Free home address",
        "code": "slots = [None, None, None, None, None]\nassert reserve(slots, 12) == 2\nassert slots == [None, None, 12, None, None]",
        "hint": "The number of slots sets the divisor. The remainder is a zero-based index."
      },
      {
        "name": "Zero key",
        "code": "slots = [0, None, None]\nassert reserve(slots, 3) == 1\nassert slots == [0, 3, None]",
        "hint": "A truth test cannot distinguish 0 from an unused slot."
      },
      {
        "name": "Wrap around",
        "code": "slots = [5, None, None, 3, 8]\nassert reserve(slots, 13) == 1\nassert slots == [5, 13, None, 3, 8]",
        "hint": "The probe order is 3, 4, 0, 1."
      },
      {
        "name": "Duplicate after collision",
        "code": "slots = [4, 8, None, None]\nassert reserve(slots, 8) == 1\nassert slots == [4, 8, None, None]",
        "hint": "Before moving on, compare the stored key with the requested key."
      },
      {
        "name": "Full table",
        "code": "slots = [0, 1, 2]\nassert reserve(slots, 4) == -1\nassert reserve(slots, 2) == 2\nassert slots == [0, 1, 2]",
        "hint": "Count inspected slots. A full table can still contain the key you are seeking."
      }
    ]
  },
  {
    "id": "readrecords",
    "group": "Algorithms and files",
    "title": "Recover valid readings",
    "skill": "Text records and exceptions",
    "brief": "A sensor writes one reading per line. The checker supplies two open text streams in memory. source.readline() returns the next string, or an empty string at the end. A blank line contains a newline character.",
    "requirements": [
      "Read until the empty string. Convert each line with int() and use exception handling to skip a ValueError.",
      "Keep values from 0 to 100 inclusive. For each valid value call target.write() once with its decimal string followed by a newline.",
      "Return (written, skipped) as two counts. Count blank, invalid and out-of-range lines as skipped. Leave both streams open."
    ],
    "starter": "def copy_readings(source, target):\n    written = 0\n    skipped = 0\n    # Read each line once, including a final line\n    # that might have no newline.\n    pass\n",
    "hint": "Test the unmodified line for the end of the file. After a bad conversion, the next iteration must read a fresh line.",
    "example": "# Input lines\n# \"004\\n\", \"bad\\n\", \"\\n\", \"101\\n\", \"9\"\ncopy_readings(source, target)  # (2, 3)\n# Output text is \"4\\n9\\n\"",
    "follow": [
      "What changes if an existing destination is opened in append mode instead of write mode?",
      "Append keeps the earlier records and adds each new reading at the end of the file. Opening an existing text file in write mode truncates it before the first record is written."
    ],
    "tests": [
      {
        "name": "Empty input",
        "code": "class Source:\n    def __init__(self, lines):\n        self.lines = lines + [\"\"]\n    def readline(self):\n        assert self.lines, \"Do not read beyond the end of the stream.\"\n        return self.lines.pop(0)\nclass Target:\n    def __init__(self):\n        self.rows = []\n    def write(self, line):\n        self.rows.append(line)\n        return len(line)\nsource = Source([])\ntarget = Target()\nassert copy_readings(source, target) == (0, 0), \"Check the counts of written and skipped records.\"\nassert target.rows == [], \"Write each accepted reading with its newline.\"\nassert source.lines == [], \"Read to the end of the stream.\"",
        "hint": "The empty string ends the loop and is never a rejected record."
      },
      {
        "name": "Both limits",
        "code": "class Source:\n    def __init__(self, lines):\n        self.lines = lines + [\"\"]\n    def readline(self):\n        assert self.lines, \"Do not read beyond the end of the stream.\"\n        return self.lines.pop(0)\nclass Target:\n    def __init__(self):\n        self.rows = []\n    def write(self, line):\n        self.rows.append(line)\n        return len(line)\nsource = Source([\"0\\n\",\"100\\n\",\"-1\\n\",\"101\\n\"])\ntarget = Target()\nassert copy_readings(source, target) == (2, 2), \"Check the counts of written and skipped records.\"\nassert target.rows == [\"0\\n\",\"100\\n\"], \"Write each accepted reading with its newline.\"\nassert source.lines == [], \"Read to the end of the stream.\"",
        "hint": "Keep 0 and 100. Both endpoints are valid."
      },
      {
        "name": "Bad conversion",
        "code": "class Source:\n    def __init__(self, lines):\n        self.lines = lines + [\"\"]\n    def readline(self):\n        assert self.lines, \"Do not read beyond the end of the stream.\"\n        return self.lines.pop(0)\nclass Target:\n    def __init__(self):\n        self.rows = []\n    def write(self, line):\n        self.rows.append(line)\n        return len(line)\nsource = Source([\"bad\\n\",\"4.2\\n\",\"6\\n\",\"7\"])\ntarget = Target()\nassert copy_readings(source, target) == (2, 2), \"Check the counts of written and skipped records.\"\nassert target.rows == [\"6\\n\",\"7\\n\"], \"Write each accepted reading with its newline.\"\nassert source.lines == [], \"Read to the end of the stream.\"",
        "hint": "int() raises ValueError on the first two lines. Continue reading the same stream."
      },
      {
        "name": "Blank line",
        "code": "class Source:\n    def __init__(self, lines):\n        self.lines = lines + [\"\"]\n    def readline(self):\n        assert self.lines, \"Do not read beyond the end of the stream.\"\n        return self.lines.pop(0)\nclass Target:\n    def __init__(self):\n        self.rows = []\n    def write(self, line):\n        self.rows.append(line)\n        return len(line)\nsource = Source([\"\\n\",\"  \\n\",\"01\\n\",\"+2\"])\ntarget = Target()\nassert copy_readings(source, target) == (2, 2), \"Check the counts of written and skipped records.\"\nassert target.rows == [\"1\\n\",\"2\\n\"], \"Write each accepted reading with its newline.\"\nassert source.lines == [], \"Read to the end of the stream.\"",
        "hint": "An empty string and a line containing only whitespace have different meanings here."
      },
      {
        "name": "Order and duplicates",
        "code": "class Source:\n    def __init__(self, lines):\n        self.lines = lines + [\"\"]\n    def readline(self):\n        assert self.lines, \"Do not read beyond the end of the stream.\"\n        return self.lines.pop(0)\nclass Target:\n    def __init__(self):\n        self.rows = []\n    def write(self, line):\n        self.rows.append(line)\n        return len(line)\nsource = Source([\"9\\n\",\"9\\n\",\"x\\n\",\" 005 \\n\",\"0\"])\ntarget = Target()\nassert copy_readings(source, target) == (4, 1), \"Check the counts of written and skipped records.\"\nassert target.rows == [\"9\\n\",\"9\\n\",\"5\\n\",\"0\\n\"], \"Write each accepted reading with its newline.\"\nassert source.lines == [], \"Read to the end of the stream.\"",
        "hint": "Keep the input order, including repeats. Write the converted number and one newline."
      }
    ]
  }
]);
