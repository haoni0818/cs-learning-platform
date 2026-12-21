"""Stable chapter 5–8 card mappings and executable checks of the worked answers."""
from collections import deque
import sqlite3
import unittest

from card_prompts import catalog
from cards_software import CARDS


NUMBER_WORDS = ("zero", "one", "two", "three", "four", "five")

ROWS = {c["id"][3:]: c for c in CARDS}
BACK = {key: c["back"] for key, c in ROWS.items()}


class CardContract(unittest.TestCase):
    def test_persistent_slots_and_topics(self):
        entries = catalog()
        expected = []
        for chapter, count in ((5, 7), (6, 5), (7, 4), (8, 14)):
            topics = [c["topic"] for c in entries if c["chapter"] == chapter]
            self.assertEqual(len(topics), count)
            for number, topic in enumerate(topics, 1):
                for slot in range(1, 5):
                    expected.append((f"as-{chapter:02d}-{number:02d}-{slot}", topic))
        self.assertEqual([(c["id"], c["topic"]) for c in CARDS], expected)
        self.assertEqual(len(ROWS), 120)

    def test_english_unique_and_compact(self):
        for c in CARDS:
            with self.subTest(card=c["id"]):
                self.assertEqual(set(c), {"id", "topic", "front", "back"})
                self.assertTrue(all(v and v.strip() == v and v.isprintable() for v in c.values()))
                self.assertRegex(c["front"], "[A-Za-z]")
                self.assertRegex(c["back"], r"[A-Za-z]{2,}")
                self.assertNotRegex(c["back"], r"[\u4e00-\u9fff]")
                self.assertNotRegex(c["front"], r"[\u4e00-\u9fff]")
                self.assertLessEqual(len(c["front"]), 140)
                self.assertLessEqual(len(c["back"]), 200)
        for field in ("front", "back"):
            self.assertEqual(len({c[field].casefold() for c in CARDS}), 120)

    def test_key_distinctions(self):
        checks = {
            "05-01-2": ("Spooling", "queues"),
            "05-03-2": ("defragmenter", "seek time"),
            "05-04-3": ("virtual machine", "bytecode"),
            "06-03-1": ("Authentication", "Authorisation"),
            "06-04-1": ("Validation", "Verification"),
            "07-02-2": ("Shareware", "trial"),
            "07-03-2": ("knowledge base", "inference engine"),
            "08-03-2": ("StationID, No", "foreign key"),
            "08-05-2": ("2NF", "partial dependency"),
            "08-05-3": ("2NF.", "transitive dependency"),
            "08-06-3": ("Product(ProductID, SupplierID, Price)", "Supplier(SupplierID, SupplierName)"),
        }
        for key, words in checks.items():
            for word in words:
                self.assertIn(word, BACK[key], key)


class WorkedExamples(unittest.TestCase):
    def test_round_robin_and_trace(self):
        ready = deque([("P", 5), ("Q", 4)])
        clock = 0
        while ready:
            process, need = ready.popleft()
            clock += min(need, 3)
            if need > 3:
                ready.append((process, need - 3))
            else:
                finish = "finishes " if process == "P" else ""
                self.assertIn(f"{process} {finish}at {clock} ms", BACK["05-02-3"])
        watched = []
        total = 0
        for amount in (4, 7, 2):
            watched.append(str(total))
            total += amount
        self.assertIn("{}, {} and {}".format(*watched), BACK["05-06-3"])
        self.assertIn(str(total), BACK["05-06-3"])

    def test_time_space_and_error_rates(self):
        n = next(i for i in range(1, 20) if 12 + 2*i < 5*i)
        self.assertIn(f"At {NUMBER_WORDS[n]} runs", BACK["05-05-3"])
        for seconds in (12+2*n, 5*n):
            self.assertIn(f"{seconds} s", BACK["05-05-3"])
        self.assertIn(f"saving {3*2-2} MiB", BACK["05-07-3"])
        self.assertIn(f"= {80-2*6} units. The correct quantity is 80 − 6 = {80-6}", BACK["06-01-3"])
        for errors, total in ((3, 120), (4, 20)):
            self.assertIn(f"{errors/total*100:g}%", BACK["07-04-3"])
        values = {"A": (8, 1), "B": (4, 5)}
        choice = max(values, key=lambda move: min(values[move]))
        self.assertIn(f"Choose {choice}", BACK["07-03-3"])
        self.assertIn(f"{choice} guarantees min{values[choice]} = {min(values[choice])}", BACK["07-03-3"])

    def test_validation_and_transfer(self):
        entries = [0, 1, 50, 51, 2.5]
        passed = [n for n in entries if type(n) is int and 1 <= n <= 50]
        self.assertIn(" and ".join(map(str, passed)) + " pass", BACK["06-04-3"])
        self.assertIn(f"{NUMBER_WORDS['10110000'.count('1')]} 1s", BACK["06-05-2"])
        words = ["1001", "0110", "0100"]
        check = sum(int(w, 2) for w in words) & 15
        self.assertIn(f"low four bits give {check:04b}", BACK["06-05-3"])
        old, new = "10100101", "01100101"
        self.assertEqual(sum(a != b for a, b in zip(old, new)), 2)
        self.assertEqual(old.count("1"), new.count("1"))
        self.assertIn(f"Both words still have {NUMBER_WORDS[old.count('1')]} 1s", BACK["06-05-4"])

    def test_relation_and_memberships(self):
        self.assertIn(f"degree stays at {5}", BACK["08-01-3"])
        self.assertIn(f"= {18+3-2}", BACK["08-01-3"])
        memberships = {"A": [1, 2, 3], "B": [2, 3]}
        pairs = {(playlist, song) for playlist, ids in memberships.items() for song in ids}
        self.assertIn(f"Song has {len({s for _, s in pairs})} rows", BACK["08-04-3"])
        self.assertIn(f"PlaylistSong has {len(pairs)} rows", BACK["08-04-3"])
        for p, s in pairs:
            self.assertIn(f"({p},{s})", BACK["08-04-3"])


class SQLCards(unittest.TestCase):
    """Run the SQL printed on every SQL card against local, in-memory examples."""

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("PRAGMA foreign_keys=ON")

    def answer(self, number):
        statement, sep, explanation = BACK["08-" + number].partition("; ")
        self.assertTrue(sep and explanation, number)
        return self.db.execute(statement).fetchall()

    def test_create_constraints(self):
        self.db.execute("CREATE TABLE Hall(H INTEGER PRIMARY KEY)")
        for i in range(1, 5):
            self.answer(f"09-{i}")
        self.db.executescript("""
            INSERT INTO Room VALUES (4);
            INSERT INTO Bin VALUES ('0007',0);
            INSERT INTO Hall VALUES (1),(2);
            INSERT INTO Seat VALUES (1,8),(2,8);
            INSERT INTO Batch VALUES (1);
        """)
        for bad in ("Room VALUES (4)", "Bin VALUES ('0007',1)", "Bin VALUES (NULL,1)",
                    "Bin VALUES ('0008',-1)", "Bin VALUES ('0008',NULL)",
                    "Seat VALUES (1,8)", "Seat VALUES (3,8)", "Seat VALUES (1,NULL)",
                    "Batch VALUES (0)", "Batch VALUES (NULL)"):
            with self.subTest(bad=bad), self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("INSERT INTO " + bad)
        self.assertEqual(self.db.execute("SELECT Code FROM Bin").fetchone(), ("0007",))

    def test_alter_preserves_existing_rows(self):
        self.db.executescript("""
            CREATE TABLE Machine(ID INTEGER);
            CREATE TABLE Parcel(ID INTEGER);
            CREATE TABLE Quiz(ID INTEGER);
            CREATE TABLE Depot(ID INTEGER PRIMARY KEY);
            CREATE TABLE Box(ID INTEGER);
            INSERT INTO Machine VALUES (7);
            INSERT INTO Parcel VALUES (5);
            INSERT INTO Quiz VALUES (1),(2);
            INSERT INTO Box VALUES (3);
        """)
        for i in range(1, 5):
            self.answer(f"10-{i}")
        self.assertEqual(self.db.execute("SELECT ID, NextService FROM Machine").fetchall(), [(7, None)])
        self.db.execute("UPDATE Parcel SET ZoneCode='007'")
        self.assertEqual(self.db.execute("SELECT ZoneCode FROM Parcel").fetchone(), ("007",))
        self.assertEqual(self.db.execute("SELECT Tries FROM Quiz").fetchall(), [(0,), (0,)])
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE Quiz SET Tries=NULL")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE Box SET DepotID=1")

    def test_modify_rows(self):
        self.db.executescript("""
            CREATE TABLE Stock(Code TEXT PRIMARY KEY, Qty INTEGER);
            INSERT INTO Stock VALUES ('P1',0),('P2',2);
        """)
        self.answer("11-1")
        def stock():
            return dict(self.db.execute("SELECT Code, Qty FROM Stock"))
        self.assertEqual(stock(), {"P1": 0, "P2": 2, "P3": 12})
        self.answer("11-2")
        self.assertEqual(stock(), {"P1": 0, "P2": 2, "P3": 17})
        self.answer("11-4")
        self.assertEqual(stock(), {"P1": 0, "P2": 0, "P3": 17})
        self.db.executescript("""
            DELETE FROM Stock;
            INSERT INTO Stock VALUES ('P1',0),('P2',2),('P3',0),('P4',1);
        """)
        self.answer("11-3")
        self.assertEqual(stock(), {"P2": 2, "P4": 1})

    def test_filters_and_aggregates(self):
        self.db.executescript("""
            CREATE TABLE Device(Model TEXT);
            INSERT INTO Device VALUES (NULL),('M');
            CREATE TABLE Part(Code TEXT, Qty INTEGER);
            INSERT INTO Part VALUES ('ABX',5),('ACX',9),('AB',7),('ABA',4);
            CREATE TABLE Sale(Zone TEXT, Price REAL);
            INSERT INTO Sale VALUES ('E',10),('W',50),('E',14),('E',NULL);
            CREATE TABLE Loan(LoanID INTEGER, ReturnedOn DATE);
            INSERT INTO Loan VALUES (1,NULL),(2,'2026-05-09');
        """)
        self.assertEqual(self.answer("12-1"), [(2,)])
        self.assertEqual(self.answer("12-2"), [("AB",), ("ABX",)])
        self.assertEqual(self.answer("12-3"), [(12,)])
        self.assertEqual(self.answer("12-4"), [(1,)])

    def test_matching_rows(self):
        self.db.executescript("""
            CREATE TABLE Album(ID INTEGER PRIMARY KEY, Title TEXT);
            CREATE TABLE Track(ID INTEGER PRIMARY KEY, AlbumID INTEGER, Name TEXT);
            INSERT INTO Album VALUES (1,'Dawn'),(2,'Night'),(3,'Day');
            INSERT INTO Track VALUES (9,1,'Song1'),(6,1,'Song2'),(4,3,'Song3'),(8,NULL,'Solo');
        """)
        self.assertCountEqual(self.answer("13-1"), [(9,"Dawn"), (6,"Dawn"), (4,"Day")])
        self.assertCountEqual(self.answer("13-2"), [("Song1",), ("Song2",)])
        self.assertEqual(self.answer("13-3"), [(3,)])
        self.db.execute("DELETE FROM Track")
        pairs = [(1+i%3, i+8) for i in range(8)]
        self.db.executemany("INSERT INTO Track(AlbumID,ID) VALUES (?,?)", pairs)
        self.assertCountEqual(self.answer("13-4"), pairs)

    def test_group_filters(self):
        self.db.executescript("""
            CREATE TABLE Ticket(EventID TEXT, Qty INTEGER, Paid INTEGER);
            INSERT INTO Ticket VALUES ('A',3,1),('B',4,1),('A',2,1);
        """)
        self.assertCountEqual(self.answer("14-1"), [("A",5), ("B",4)])
        self.assertEqual(self.answer("14-3"), [("A",)])
        self.db.executescript("""
            INSERT INTO Ticket VALUES ('B',6,1),('B',7,0),('A',4,0);
        """)
        self.assertEqual(self.answer("14-2"), [("B",10)])
        self.assertCountEqual(self.answer("14-4"), [("A",3,9), ("B",3,17)])
        self.assertIn("3 purchases", BACK["08-14-4"])
        self.assertIn("9 tickets", BACK["08-14-4"])
