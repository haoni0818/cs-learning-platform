"""Parallel checks for the three Assembly language skills, in original item order."""

VARIANTS = (
    # Addressing modes
    (
        (
            (
                "The accumulator (ACC) holds 6 and address 12 holds 4. LDM #n loads the literal n into ACC. What does ACC hold after LDM #12?",
                "12", "4", "6",
                "Does the number after # name a memory location?",
                "LDM loads the number 12 directly into ACC. The value at address 12 is irrelevant.",
            ),
            (
                {
                    "4": "Reading address 12 would give 4. An immediate load skips that memory read.",
                    "6": "That was the old value of ACC. The load replaces it.",
                },
                "LDM #n loads n and LDD a reads address a. Which instruction loads the number 7 even if the data at address 7 changes?",
                "LDM #7", "LDD 7",
                "The immediate operand #7 supplies a constant. A direct load would depend on the data in memory.",
            ),
        ),
        (
            (
                "Address 36 holds 5 and address 5 holds 9. LDD a copies the contents of address a into the accumulator. What does LDD 36 load?",
                "5", "9", "36",
                "How many memory lookups does a direct load need for its data?",
                "The direct load reads address 36 once. Its contents, 5, go into the accumulator.",
            ),
            (
                {
                    "9": "Getting 9 would require a second lookup at address 5. LDD makes only the first lookup.",
                    "36": "36 identifies the location. The load copies the value stored there.",
                },
                "LDD a reads the contents of address a. If address 24 holds 8, what does LDD 24 put in the accumulator?",
                "8", "24",
                "The operand 24 selects the location. The data in that location is 8.",
            ),
        ),
        (
            (
                "LDX a reads from address a + IX. The index register IX holds 4 and address 54 holds 7. Which address does LDX 50 read?",
                "54", "7", "50",
                "Find the location before looking up its contents.",
                "The effective address is 50 + 4 = 54. The processor reads 7 from that address.",
            ),
            (
                {
                    "7": "7 is the data loaded. The question asks where that data was stored.",
                    "50": "50 is the base address. The offset in IX moves the read beyond that base.",
                },
                "LDX a reads address a + IX. With the index register IX set to 1, which address does LDX 31 read?",
                "32", "31",
                "An offset of 1 moves the read one location beyond the base address of 31.",
            ),
        ),
        (
            (
                "A list starts at address 80. The index register IX holds the offset of a chosen entry. LDD a reads address a, LDX a reads address a + IX and LDM #n loads n. Which load works for every entry?",
                "LDX 80", "LDM #80", "LDD 80",
                "Which instruction can read a different location when only IX changes?",
                "LDX 80 adds IX to the list base before reading. Each offset selects its own entry.",
            ),
            (
                {
                    "LDM #80": "This loads the number 80 without reading any list entry.",
                    "LDD 80": "This reads the first entry every time, even when a later entry is selected.",
                },
                "LDX a reads address a + IX. If the index register IX holds 2, which instruction reads address 32?",
                "LDX 30", "LDX 32",
                "The operand is the base. Adding 2 to 30 gives the target address of 32.",
            ),
        ),
    ),
    # Tracing registers
    (
        (
            (
                "LDR #n sets the index register IX to n. INC IX adds 1 to IX. LDX a loads the accumulator from address a + IX. Addresses 40, 42 and 43 hold 7, 5 and 9 respectively. What is loaded?\n"
                "LDR #2\nINC IX\nLDX 40",
                "9", "5", "7",
                "Trace the two changes to IX before looking up the data.",
                "IX goes from 2 to 3. LDX reads address 40 + 3 = 43, which holds 9.",
            ),
            (
                {
                    "5": "Address 42 would be selected before INC IX. The load runs after the increment.",
                    "7": "Address 40 holds 7. Reading that base address would require IX to be zero.",
                },
                "The index register IX starts at 1. INC IX adds 1, then LDX 70 reads address 70 + IX. Which address is read?",
                "72", "71",
                "IX has reached 2 by the time the processor forms the address, so the read is at 72.",
            ),
        ),
        (
            (
                "The accumulator (ACC) holds 9. CMP #n tests whether ACC equals n and leaves ACC unchanged. What value is available in ACC immediately after CMP #2?",
                "9", "2", "7",
                "Which instruction, if any, writes a new value to ACC?",
                "The comparison fails because 9 differs from 2. ACC still holds 9.",
            ),
            (
                {
                    "2": "2 is the value used for comparison. CMP does not load it into ACC.",
                    "7": "Subtracting 2 from 9 gives 7. CMP does not write that difference into ACC.",
                },
                "The accumulator holds 4. CMP #4 checks for equality without changing the accumulator. What does it hold after the successful comparison?",
                "4", "0",
                "The comparison succeeds and leaves the original value, 4, available for the next instruction.",
            ),
        ),
        (
            (
                "The accumulator (ACC) holds 8 and address 36 holds 1. STO a copies ACC to address a. SUB #n subtracts n from ACC. What is at address 36 after both lines?\n"
                "STO 36\nSUB #3",
                "8", "5", "1",
                "Which line writes to memory, and when does it run?",
                "The store copies 8 to address 36. SUB then changes ACC to 5, leaving the saved copy at 8.",
            ),
            (
                {
                    "5": "5 is the final value in ACC. Saving it would require another store after the subtraction.",
                    "1": "The first instruction overwrites the original 1 in memory.",
                },
                "The accumulator holds 6. SUB #2 subtracts 2 from it, then STO 15 saves its value at address 15. What value is saved?",
                "4", "6",
                "The subtraction comes first. The store therefore copies 6 - 2 = 4.",
            ),
        ),
        (
            (
                "The accumulator (ACC) holds 1 and address 24 holds 3. ADD a adds the value at address a to ACC. STO a copies ACC to address a. What is the final ACC?\n"
                "ADD 24\nSTO 24\nADD 24",
                "8", "7", "4",
                "Update your record of address 24 before the last addition.",
                "The first ADD gives 4. STO puts 4 in memory too, so the last ADD gives 4 + 4 = 8.",
            ),
            (
                {
                    "7": "Adding the original 3 twice gives 7. The store changes the second value read from memory.",
                    "4": "4 is the value just after the store. The last line adds the saved value to it.",
                },
                "The accumulator holds 3. STO 60 copies it to address 60. ADD 60 adds the value at that address to the accumulator. What is the result?",
                "6", "3",
                "The store leaves 3 in both places. The addition combines them to give 6.",
            ),
        ),
    ),
    # Branches and updates
    (
        (
            (
                "The accumulator holds 7. CMP #n tests equality with n. JPE jumps if equal, JMP always jumps and END stops execution. Which labels are reached?\n"
                "CMP #7\nJPE OPEN\nJMP LOCK\nOPEN: END\nLOCK: END",
                "OPEN only", "LOCK only", "OPEN then LOCK",
                "After the comparison, decide whether the processor reaches the JMP line.",
                "The values match. JPE transfers control to OPEN, where END stops the program.",
            ),
            (
                {
                    "LOCK only": "JMP LOCK runs only if JPE falls through. The comparison here succeeds.",
                    "OPEN then LOCK": "The END at OPEN stops execution before the next label can run.",
                },
                "The accumulator holds 3. CMP #5 compares it with 5. JPE jumps if equal and JMP always jumps. Which label is reached first?\nCMP #5\nJPE READY\nJMP WAIT",
                "WAIT", "READY",
                "The values differ. Execution continues past JPE to the unconditional jump to WAIT.",
            ),
        ),
        (
            (
                "A box holds up to 6 items. CMP #6 checks if the count in the accumulator equals 6. JPE jumps if equal and JMP always jumps. Which line after CMP #6 jumps to FULL only for a full box?",
                "JPE FULL", "JMP FULL", "CMP #6",
                "Try the instruction with a full container and with a partly filled one.",
                "JPE FULL uses the equality result. It jumps for a count of 6 and falls through for any other count.",
            ),
            (
                {
                    "JMP FULL": "This would jump even for a count of 5, when the test fails.",
                    "CMP #6": "Repeating the comparison tests the count again without jumping anywhere.",
                },
                "JPE jumps if equal and JMP always jumps. Which instruction reaches NEXT whether or not the previous comparison succeeded?",
                "JMP NEXT", "JPE NEXT",
                "JMP goes to NEXT for either comparison result. JPE would require equality.",
            ),
        ),
        (
            (
                "A counter is stored at address 64. LDD a loads the accumulator from address a, ADD #n adds n to it and STO a writes it to address a. Which line saves the increased count?\n"
                "LDD 64\nADD #2\n...",
                "STO 64", "STO 2", "LDD 64",
                "Where must the next read find the updated count?",
                "The increase is in the accumulator. STO 64 copies it back to the counter at address 64.",
            ),
            (
                {
                    "STO 2": "This writes to address 2. The 2 in ADD #2 is the size of the increase.",
                    "LDD 64": "Reloading the old count from memory would discard the increase.",
                },
                "A new total of 9 is in the accumulator. STO a writes the accumulator to address a. Which line updates the total at address 27?",
                "STO 27", "STO 9",
                "The operand gives the destination address, 27. The value 9 comes from the accumulator.",
            ),
        ),
        (
            (
                "The accumulator starts at 6. SUB #2 subtracts 2. CMP #0 tests for zero without changing the value. JPE jumps if equal, JMP always jumps and END stops. How many times does SUB run?\n"
                "TICK: SUB #2\nCMP #0\nJPE EXIT\nJMP TICK\nEXIT: END",
                "3", "2", "4",
                "List the accumulator value after each subtraction and stop at the first successful test.",
                "The subtractions give 4, 2 and 0. The third test succeeds and sends execution to EXIT.",
            ),
            (
                {
                    "2": "There are two jumps back. The first subtraction runs before either jump.",
                    "4": "Reaching zero sends control straight to EXIT. No further subtraction runs.",
                },
                "A loop starts with 2 in the accumulator. Each pass subtracts 1, then jumps back only if the value is non-zero. How many jumps back occur?",
                "1", "2",
                "The loop jumps back at 1. At 0 it exits, so there is only one jump back.",
            ),
        ),
    ),
)

HINTS = (
    (
        "An immediate load replaces the old accumulator value in one step.",
        "Draw an arrow from the address in the instruction to its contents.",
        "The base marks the start. Count forward by the offset in the index register.",
        "Imagine selecting the first entry and then the next without changing the program.",
    ),
    (
        "Use separate columns for the index, the calculated address and the value stored there.",
        "A later jump can use a comparison result without a new number being stored.",
        "Keep a separate column for the saved copy and update it only on a store.",
        "Just after the store, the accumulator and the memory cell hold identical values.",
    ),
    (
        "Follow the path one instruction at a time and stop at the first END.",
        "The required line must use the result of the test to decide where execution continues.",
        "Distinguish the size of the increase from the location of the counter.",
        "The first pass starts without a jump back. Count each visit to the subtraction line.",
    ),
)

ROUNDS = (
    (
        (
            # Addressing modes
            (
                (
                    (
                        "At reset, the accumulator must hold 4 lives. Address 4 holds 1. LDM #n loads the number n and LDD a reads address a. Which line sets the starting value?",
                        "LDM #4", "LDD 4", "LDM #1",
                        "Is the starting value a fixed number or a reading from memory?",
                        "The starting count is a constant. LDM #4 puts 4 into the accumulator directly.",
                    ),
                    (
                        {
                            "LDD 4": "The direct load reads the 1 stored at address 4.",
                            "LDM #1": "This sets the count to 1. The reset needs the specified number of lives.",
                        },
                        "A reset uses LDM #0. LDM #n loads the literal n. If address 0 holds 6, what does the accumulator receive?",
                        "0", "6",
                        "The instruction itself supplies zero, regardless of the data at address 0.",
                    ),
                ),
                (
                    (
                        "A sensor writes its latest reading to address 28. The reading is now 3. LDD a reads address a and LDM #n loads n. Which line always gets the latest reading?",
                        "LDD 28", "LDM #3", "LDD 3",
                        "Which part stays fixed when the temperature changes?",
                        "LDD 28 reads the sensor's location each time, even after the reading changes.",
                    ),
                    (
                        {
                            "LDM #3": "This loads 3 even if the sensor has since reported a different value.",
                            "LDD 3": "This reads address 3. The sensor writes its data to address 28.",
                        },
                        "LDD a loads the contents of address a. Address 14 changes from 2 to 5 before LDD 14 runs. Which value is loaded?",
                        "5", "2",
                        "The direct load reads the value present when it runs, after the change.",
                    ),
                ),
                (
                    (
                        "A map starts at address 21. LDX a reads address a + IX. The index register IX holds 2. The selected square contains 6. Which address does LDX 21 use?",
                        "23", "6", "22",
                        "The base address corresponds to offset zero.",
                        "Moving two locations from 21 gives address 23. The 6 is the data read there.",
                    ),
                    (
                        {
                            "6": "6 describes the square's contents. The processor needs its location first.",
                            "22": "Address 22 is one location past the base. IX requests a move of two locations.",
                        },
                        "LDX a reads address a + IX. A list starts at 45 and the index register IX holds 0. Which address does LDX 45 read?",
                        "45", "46",
                        "An offset of zero selects the base itself.",
                    ),
                ),
                (
                    (
                        "A tune starts at address 30. The index register IX holds a note's offset, currently 1. LDX a reads address a + IX and LDD a reads address a. Which line follows the tune as IX changes?",
                        "LDX 30", "LDD 31", "LDX 31",
                        "Try the same line for the first note and for the next one.",
                        "LDX 30 uses the start of the tune as its base. It reads address 31 now and moves with IX.",
                    ),
                    (
                        {
                            "LDD 31": "This finds the current note but stays at address 31 when IX changes.",
                            "LDX 31": "The current offset is already in IX. Adding it to 31 would read address 32.",
                        },
                        "A table starts at 90. IX holds the offset. LDX a reads address a + IX and LDD a reads address a. Which line uses the offset?",
                        "LDX 90", "LDD 90",
                        "Only the indexed load adds the current offset to the base.",
                    ),
                ),
            ),
            # Tracing registers
            (
                (
                    (
                        "A row of lights uses addresses 16, 17 and 18, holding 2, 8 and 5 in order. LDR #n sets the index register IX to n. INC IX adds 1 to IX. LDX a reads address a + IX. Which value is loaded?\n"
                        "LDR #0\nINC IX\nLDX 16",
                        "8", "2", "17",
                        "Write down both the selected address and the value stored there.",
                        "IX advances from 0 to 1. The selected light is at address 17, which holds 8.",
                    ),
                    (
                        {
                            "2": "Address 16 would give 2 before the increment. The load runs afterwards.",
                            "17": "17 is the calculated address. LDX loads its contents.",
                        },
                        "IX starts at 0. INC IX adds 1. LDX 40 then reads address 40 + IX. Address 40 holds 5 and 41 holds 7. Which value is loaded?",
                        "7", "5",
                        "After the increment IX is 1, so the processor reads the 7 at address 41.",
                    ),
                ),
                (
                    (
                        "A ticket machine holds a fare of 8 in the accumulator. CMP #n tests equality with n without changing the fare. What remains in the accumulator when CMP #5 fails?",
                        "8", "5", "3",
                        "Does a failed comparison replace the fare?",
                        "The equality test fails. The fare remains 8 for the next instruction.",
                    ),
                    (
                        {
                            "5": "5 is the number the machine compares with the fare. No load takes place.",
                            "3": "3 is the difference. The comparison does not save that difference in the accumulator.",
                        },
                        "The accumulator holds 6. CMP #1 checks for equality without writing to the accumulator. STO 20 then saves the accumulator at address 20. What is saved?",
                        "6", "1",
                        "The value being tested stays in the accumulator, so the store saves 6.",
                    ),
                ),
                (
                    (
                        "The accumulator (ACC) holds 7 tickets. STO a copies ACC to address a. SUB #n subtracts n from ACC. Which pair shows the saved count at address 52 and the final ACC, in that order?\n"
                        "STO 52\nSUB #2",
                        "7 and 5", "5 and 5", "5 and 7",
                        "Label one column 'saved count' and the other 'current count'.",
                        "The saved count is 7. Selling two tickets reduces only the current count in ACC to 5.",
                    ),
                    (
                        {
                            "5 and 5": "A second store after the sale would be needed to update the saved count to 5.",
                            "5 and 7": "These values are in reverse order. The subtraction acts on ACC, leaving the saved count alone.",
                        },
                        "STO 25 copies the accumulator value 9 to address 25. SUB #1 then reduces the accumulator by 1. What is still at address 25?",
                        "9", "8",
                        "Address 25 keeps the earlier copy. The reduction affects the accumulator alone.",
                    ),
                ),
                (
                    (
                        "The accumulator (ACC) starts at 3 and address 18 holds 2. ADD a adds the contents of address a to ACC. STO a copies ACC to address a. Which two values do the ADD lines read from memory, in order?\n"
                        "ADD 18\nSTO 18\nADD 18",
                        "2 then 5", "2 then 2", "5 then 10",
                        "Record the value read just before each addition.",
                        "The first read gives 2. The store replaces it with 3 + 2 = 5, so the second read gives 5.",
                    ),
                    (
                        {
                            "2 then 2": "Both reads use the same address, but the store changes its contents between them.",
                            "5 then 10": "These are the two results in ACC. Each ADD reads its input before producing that result.",
                        },
                        "The accumulator holds 2. Address 31 holds 4. ADD 31 adds its contents to the accumulator, then STO 31 copies the sum back. What will the next read of address 31 give?",
                        "6", "4",
                        "The store replaces the original 4 with the sum of 2 and 4.",
                    ),
                ),
            ),
            # Branches and updates
            (
                (
                    (
                        "A scanner holds code 2 in the accumulator. CMP #n tests equality with n. JPE jumps if equal, JMP always jumps and END stops. Which label ends the scan?\n"
                        "CMP #3\nJPE PASS\nJMP RETRY\nPASS: END\nRETRY: END",
                        "RETRY", "PASS", "Neither label",
                        "If the conditional jump fails, follow the very next line.",
                        "2 differs from 3. The processor continues to JMP RETRY and stops at RETRY.",
                    ),
                    (
                        {
                            "PASS": "The jump to PASS requires a code of 3. The scanner holds 2.",
                            "Neither label": "A failed comparison does not stop the scan. The following JMP still runs.",
                        },
                        "The accumulator holds 8. CMP #8 tests equality with 8. JPE jumps if equal and JMP always jumps. Which label is reached first?\nCMP #8\nJPE GO\nJMP HOLD",
                        "GO", "HOLD",
                        "Equality takes the jump to GO, skipping JMP HOLD.",
                    ),
                ),
                (
                    (
                        "A game compares its score with 9 using CMP #9. JPE jumps on equality and JMP always jumps. Which line after the comparison sends a score of 9 to WIN and lets other scores continue?",
                        "JPE WIN", "JMP WIN", "JPE PLAY",
                        "Check both the condition for jumping and the destination.",
                        "JPE WIN transfers control to WIN on an equal score. Other scores fall through.",
                    ),
                    (
                        {
                            "JMP WIN": "This would also send a score of 8 to WIN.",
                            "JPE PLAY": "The condition is right but the destination is PLAY. A score of 9 must reach WIN.",
                        },
                        "After a comparison, JPE jumps on equality and JMP always jumps. Which line skips to BONUS only for equal values?",
                        "JPE BONUS", "JMP BONUS",
                        "The conditional jump uses the comparison result to decide whether to go to BONUS.",
                    ),
                ),
                (
                    (
                        "Address 42 holds the stock count. LDD a reads address a into the accumulator. SUB #1 removes one from the accumulator. STO a saves it at address a. Which line records a sale in stock?\n"
                        "LDD 42\nSUB #1\n...",
                        "STO 42", "STO 41", "LDD 42",
                        "Does selling an item change the location of the stock count?",
                        "The count decreases but its address stays fixed. STO 42 saves the reduced count there.",
                    ),
                    (
                        {
                            "STO 41": "This changes the destination by one. The reduction has already been applied to the count.",
                            "LDD 42": "This reloads the original count and discards the reduction.",
                        },
                        "A game keeps lives at address 19. The accumulator now holds one fewer life. STO a writes to a and LDD a reads from a. Which line saves the change?",
                        "STO 19", "LDD 19",
                        "The store sends the reduced value from the accumulator back to the lives counter.",
                    ),
                ),
                (
                    (
                        "The accumulator holds a lift's floor, initially 1. ADD #1 adds one. CMP #4 tests for 4 without changing the floor. JPE jumps if equal, JMP always jumps and END stops. How many times does ADD run?\n"
                        "RISE: ADD #1\nCMP #4\nJPE ARRIVE\nJMP RISE\nARRIVE: END",
                        "3", "4", "2",
                        "Count movements of the lift, starting with its first move.",
                        "The lift reaches floors 2, 3 and 4. The third addition reaches the target and the loop ends.",
                    ),
                    (
                        {
                            "4": "The starting floor needs no addition. Each ADD moves the lift up one floor.",
                            "2": "The two jumps back follow the first two moves. A final move still runs before the lift stops.",
                        },
                        "A counter starts at 3. Each pass adds 1 and then exits if the counter equals 5. How many additions run?",
                        "2", "3",
                        "The additions produce 4 and 5. The loop exits as soon as the second addition reaches 5.",
                    ),
                ),
            ),
        ),
        (
            (
                "Look for the instruction that carries the starting count in its operand.",
                "Imagine the sensor reporting a new reading before the program runs again.",
                "Mark the start of the map and move forward by the index.",
                "The operand should describe the whole tune's starting point.",
            ),
            (
                "Follow each change to the index before selecting a light.",
                "Separate the outcome of the test from the number held for later use.",
                "The store makes a copy at the instant it runs.",
                "Check whether the intermediate total replaces the earlier data.",
            ),
            (
                "Compare the code in the scanner with the value in the test.",
                "A lower score must still be able to run the next instruction.",
                "Track the direction of data flow between the accumulator and memory.",
                "The last addition is counted even though the loop does not jump back afterwards.",
            ),
        ),
    ),
    (
        (
            # Addressing modes
            (
                (
                    (
                        "A delay routine runs LDM #6 twice. LDM #n loads the number n into the accumulator. Address 6 changes from 2 to 9 between runs. Which values do the two loads produce?",
                        "6 then 6", "2 then 9", "6 then 9",
                        "What actually changes between the two runs?",
                        "Both runs load the same literal 6. Neither instruction reads address 6.",
                    ),
                    (
                        {
                            "2 then 9": "These are the contents of address 6. Loading them would require a memory read.",
                            "6 then 9": "The second instruction still has the same immediate operand. Changing memory cannot change that operand.",
                        },
                        "LDM #n loads the literal n. An alarm needs a fixed delay of 3 regardless of memory. LDD a reads address a. Which line sets the delay?",
                        "LDM #3", "LDD 3",
                        "The immediate load supplies the specified delay every time.",
                    ),
                ),
                (
                    (
                        "A display uses LDD 32 to read a score. LDD a loads the contents of address a. Address 32 now holds 11 and address 11 holds 4. Which score reaches the accumulator?",
                        "11", "4", "32",
                        "For a direct load, where does the lookup stop?",
                        "Address 32 contains 11. That value is the score the display receives.",
                    ),
                    (
                        {
                            "4": "Reading address 11 would follow the score as a pointer. The direct load finishes after the first read.",
                            "32": "32 is the address of the score. The display receives the contents of that address.",
                        },
                        "LDD a loads from address a. Address 27 holds 6 and address 6 holds 2. Which value does LDD 27 load?",
                        "6", "2",
                        "The direct load takes 6 from address 27 and stops there.",
                    ),
                ),
                (
                    (
                        "A player uses LDX 60 to read a sound sample. LDX a reads address a + IX. The sample is at address 63 and holds 8. What must the index register IX contain?",
                        "3", "8", "63",
                        "How far is the sample from the base of the recording?",
                        "The offset must take the address from 60 to 63. Adding 3 selects the sample.",
                    ),
                    (
                        {
                            "8": "8 is the sample value. Using it as an offset would select address 68.",
                            "63": "63 is the complete address. The processor still adds the base to the contents of IX.",
                        },
                        "LDX a reads address a + IX. To read address 72 with LDX 70, which offset belongs in the index register IX?",
                        "2", "72",
                        "The base already supplies 70. The index needs to supply only the remaining 2.",
                    ),
                ),
                (
                    (
                        "Two lists start at 10 and 40. The index register IX holds an offset. LDX a reads address a + IX and LDD a reads address a. Which instruction works for every offset in the second list?",
                        "LDX 40", "LDX 10", "LDD 40",
                        "Choose the list first, then decide how to select an entry within it.",
                        "LDX 40 uses the second list's base and applies the offset held in IX.",
                    ),
                    (
                        {
                            "LDX 10": "This applies the correct offset to the first list.",
                            "LDD 40": "This always reads the first location of the second list, regardless of the offset.",
                        },
                        "LDX a reads address a + IX. A colour table starts at 20 and IX holds the offset. Which line reads from this table for every valid offset?",
                        "LDX 20", "LDX 21",
                        "The first entry has offset zero. Its address must be the base in the instruction.",
                    ),
                ),
            ),
            # Tracing registers
            (
                (
                    (
                        "LDR #n sets the index register IX to n. INC IX adds 1. LDX a reads address a + IX. A printer must read address 52. Which missing instruction sets IX correctly?\n"
                        "...\nINC IX\nLDX 50",
                        "LDR #1", "LDR #2", "LDR #0",
                        "Work backwards from the required index at the moment of the load.",
                        "The printer needs IX to be 2 for the read. Starting at 1 leaves room for the increment.",
                    ),
                    (
                        {
                            "LDR #2": "INC IX would raise the index to 3 and select address 53.",
                            "LDR #0": "The index would reach only 1, so the read would use address 51.",
                        },
                        "LDR #3 sets IX to 3 and INC IX adds 1. LDX 10 reads address 10 + IX. Which address is read after those two updates?",
                        "14", "13",
                        "IX reaches 4 before the load. The address is 10 + 4 = 14.",
                    ),
                ),
                (
                    (
                        "A lock holds 5 in the accumulator. CMP #n tests equality with n and leaves the accumulator unchanged. The lock runs CMP #5 and then CMP #0. Which value is still in the accumulator?",
                        "5", "0", "1",
                        "A successful test and a failed test both follow the same rule for the accumulator.",
                        "The first test succeeds and the second fails. Both compare the same stored value of 5.",
                    ),
                    (
                        {
                            "0": "The last instruction compares with zero. It does not load zero.",
                            "1": "The first test succeeds, but CMP does not replace the stored value with a true indicator.",
                        },
                        "CMP #n compares without changing the accumulator. It holds 7 before CMP #7. A second comparison immediately follows. Which value will the second comparison test?",
                        "7", "0",
                        "The first comparison leaves 7 in place for the second test.",
                    ),
                ),
                (
                    (
                        "The accumulator holds a water level of 9 litres. STO a copies the accumulator to address a. SUB #4 reduces it by 4. To which address does this code save the original amount?\n"
                        "STO 70\nSUB #4\nSTO 71",
                        "70", "71", "9",
                        "Which store runs before any water is removed?",
                        "Address 70 receives the original 9. Address 71 receives the reduced quantity of 5.",
                    ),
                    (
                        {
                            "71": "The store to 71 runs after the reduction, so it saves the amount left.",
                            "9": "9 is the amount copied. The destination address comes from the store instruction.",
                        },
                        "The accumulator holds 5. STO a copies it to address a. SUB #2 reduces it by 2. What ends up at address 61?\nSTO 60\nSUB #2\nSTO 61",
                        "3", "5",
                        "Address 60 gets the original value. Address 61 receives the reduced value of 3.",
                    ),
                ),
                (
                    (
                        "A game starts with 2 in the accumulator and 1 at address 35. ADD a adds the contents of address a to the accumulator. STO a copies the accumulator to address a. What are the final accumulator and memory values, in that order?\n"
                        "ADD 35\nSTO 35\nADD 35",
                        "6 and 3", "4 and 3", "6 and 6",
                        "Separate the effect of the last addition from the effect of a store.",
                        "The first sum is 3 and the store saves it. The last addition gives 6 in the accumulator while memory keeps 3.",
                    ),
                    (
                        {
                            "4 and 3": "A final value of 4 uses the original 1 again. The store has replaced it with 3.",
                            "6 and 6": "The last ADD updates the accumulator only. There is no final store to update memory.",
                        },
                        "The accumulator holds 2 and address 21 holds 3. ADD 21 adds the contents of that address. STO 21 stores the accumulator there. Which value remains at address 21?\nADD 21\nSTO 21\nADD 21",
                        "5", "10",
                        "The single store saves the first sum, 5. The second addition only changes the accumulator.",
                    ),
                ),
            ),
            # Branches and updates
            (
                (
                    (
                        "A meter holds 0 in the accumulator. CMP #0 tests for zero. JPE jumps if equal, JMP always jumps and END stops execution. Which line runs immediately after JPE EMPTY?\n"
                        "CMP #0\nJPE EMPTY\nJMP READ\nEMPTY: END\nREAD: END",
                        "EMPTY: END", "JMP READ", "READ: END",
                        "Follow the comparison result before following the printed line order.",
                        "The zero test succeeds. The next instruction executed is the END at EMPTY.",
                    ),
                    (
                        {
                            "JMP READ": "This is next on the page, but a taken jump skips it.",
                            "READ: END": "Reaching READ would require executing JMP READ. The conditional jump has already changed the path.",
                        },
                        "The accumulator holds 1. CMP #0 tests for zero and JPE jumps if equal. After CMP #0 and JPE EMPTY, does the processor jump or continue with the next line?",
                        "Continue", "Jump",
                        "The accumulator is non-zero. The test fails and control falls through.",
                    ),
                ),
                (
                    (
                        "An alarm must sound only for code 2. CMP #2 compares the code in the accumulator with 2. JPE jumps if equal and JMP always jumps. Which missing line sends only code 2 to RING?\n"
                        "CMP #2\n...\nJMP QUIET",
                        "JPE RING", "JMP RING", "JPE QUIET",
                        "Trace a valid code and a different code through the gap.",
                        "JPE RING jumps to the alarm when the comparison succeeds. Other codes reach JMP QUIET.",
                    ),
                    (
                        {
                            "JMP RING": "An unconditional jump would sound the alarm for every code.",
                            "JPE QUIET": "The accepted code would go to QUIET. Every other code also goes there on the following line.",
                        },
                        "JPE jumps on equality. A comparison has just succeeded. Which line sends control to the label SEND?",
                        "JPE SEND", "JPE WAIT",
                        "Both jumps would be taken. The operand names the destination, so it must be SEND.",
                    ),
                ),
                (
                    (
                        "A race keeps a lap count at address 26 and a time at address 27. LDD a loads the accumulator from a. ADD #1 increases it by one. STO a saves it at a. Which line updates only the lap count?\n"
                        "LDD 26\nADD #1\n...",
                        "STO 26", "STO 27", "LDD 26",
                        "Identify which saved value needs to change at the end of the lap.",
                        "The new count is in the accumulator. STO 26 replaces the lap count and leaves the time alone.",
                    ),
                    (
                        {
                            "STO 27": "This overwrites the time with the new count, leaving the lap count unchanged.",
                            "LDD 26": "This reloads the previous count from memory, losing the increase.",
                        },
                        "A new high score is in the accumulator. The score belongs at address 81 and the time at address 82. STO a saves the accumulator at address a. Which instruction updates the score?",
                        "STO 81", "STO 82",
                        "Address 81 is reserved for the score. Writing to 82 would overwrite the time.",
                    ),
                ),
                (
                    (
                        "The accumulator tracks a tank's level, initially 5. SUB #1 removes one. CMP #2 tests for 2 without changing it. JPE jumps if equal, JMP always jumps and END stops. How many times does JMP DRAIN run?\n"
                        "DRAIN: SUB #1\nCMP #2\nJPE STOP\nJMP DRAIN\nSTOP: END",
                        "2", "3", "4",
                        "Count only passes that reach the unconditional jump.",
                        "At 4 and 3 units the program jumps back. At 2 units it exits instead, giving two jumps back.",
                    ),
                    (
                        {
                            "3": "There are three subtractions. The final one leads to STOP before the jump back.",
                            "4": "The loop stops with a reserve of 2. It never drains the tank to zero.",
                        },
                        "A loop starts at 1. Each pass adds 1, then exits at 4 or jumps back otherwise. How often does it jump back?",
                        "2", "3",
                        "Values 2 and 3 send control back. Reaching 4 exits the loop.",
                    ),
                ),
            ),
        ),
        (
            (
                "Distinguish the number written in the instruction from the contents of memory.",
                "Use the address specified by the operand exactly once.",
                "Find the gap between the start of the recording and the target address.",
                "Test your instruction when the offset points beyond the first entry.",
            ),
            (
                "Trace each candidate through the increment before adding the base address.",
                "Look for a line that actually writes a new number into the register.",
                "Draw a separate box for each saved reading and note the order of the copies.",
                "Track which number the second addition reads from the updated memory cell.",
            ),
            (
                "A taken jump changes the next instruction immediately.",
                "The unconditional jump must still be reachable when the test fails.",
                "Use the first line to locate the memory cell being updated.",
                "The final pass takes the conditional exit before returning to the start.",
            ),
        ),
    ),
)
