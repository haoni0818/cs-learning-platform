# My progress

Open **My learning → Progress** or **More → My progress** on a phone. The page recommends one task. Open a Chapter 1 topic to see which skills needed a correction and when to revisit them. The optional practice link is available for a recorded mistake between scheduled reviews.

## Daily three history

Choose **History** on a computer or **More → Study history** on a phone. The three most recent practice dates in the past week appear first. Select **Last 28 days** to browse all practice dates in that window. A day starts at midnight in Shanghai. You can also select a date under **Today** or open history from the end of a daily session.

- **First try** means the very first answer to that step was correct. **Corrected** includes a pass after a question changed. Passing the replacement counts once, even if it took several versions.
- **In progress** means a step can still be finished today. Earlier incomplete steps stay **Unfinished**. A day with only misses remains visible. Those misses alone earn no check-in or XP.
- Each entry reconstructs the question you tried from its saved version. Open **Earlier versions** for more than eight versions of a step. A solution, reminder and review link stay hidden while the same question is active in a saved daily challenge or an unanswered teacher check.
- The mistake book shows the current review date for that skill. If the service cannot verify the date within its lookup of 512 recent missed versions on relevant topics, it leaves the schedule unavailable. The older questions remain readable.

Viewing history never changes a grade, review date, streak or XP. The school endpoint reads only the signed-in learner’s records. It returns no submitted answer text. The standalone guest edition keeps its separate seven-day recap in the current browser.

## How to read the page

| Evidence | How it is counted | What it tells you |
| --- | --- | --- |
| Foundation skills | Each of the 24 Chapter 1 skills counts once. A successful first answer is a first try. A later pass is a correction, even after several attempts. | Which steps needed help and which still need a correct answer. |
| Mixed challenge | Six new checks after all six sets. They bring the path to 30 completed questions without adding six duplicate foundation skills. | How far the learner has progressed through the challenge. |
| Mistake book | The next review date comes from the current daily or chapter mistake. Optional practice uses separate questions and leaves the review date, check-in and marks unchanged. | Which correction is ready to revisit. |
| Flashcards | Latest self-rating per built-in Chapter 1 card. Shared posts are outside this count. | Which cards the learner wants to revisit. |
| Past papers | One current submission per numbered question. A teacher review supersedes the AI estimate on that answer, including a score of zero. A newer unmarked answer suspends the current count. | How many different questions have a teacher mark, a permitted AI estimate or no current mark. |
| Exam skill checks | Only mapped evidence qualifies. A mixed question needs a validated breakdown for its relevant parts. A later check needs a new question family on a first attempt. | Whether the learner could repeat a pass after a gap. The label shows who marked the evidence. |

A practice pass does not award exam marks. Reviewed historical evidence can guide a revisit without awarding a new exam check. Regrading or withdrawing the relevant AI permission changes the readout. A paper submitted on Monday and sent for marking on Tuesday belongs to Monday for skill checks. The submission log retains Tuesday as the marking request date. School dates use Shanghai time.

## Local check

Use the standard home preview with its four sample exercises and default sample history. Open [My progress](http://127.0.0.1:18050/#progress). The synthetic Number systems set has one first try and three corrections. **Binary to hex** is due, **Denary to binary** has a future review and **Storage units** has three successful reviews.

1. Open **Review one question**. Check the skill and return to its row. After a correct review the due date should move on.
2. Open **Practise again** on a different skill. The screen should identify extra practice. Its results leave the schedule untouched.
3. Choose **See solutions**. The end-of-set summary groups the four skills by first try and correction. Return to the same topic.
4. With an authorised local bank and a synthetic profile, compare a question before and after a teacher correction. Check that a new pending answer cannot display a previous score as current. Do not use real student records for this check.

The student interface requests `GET /v1/transfer?activity=true`. The existing exam report, chapter receipts, built-in flashcard ratings and review dates use the same read-only database snapshot. The current session selects the tenant and learner. The additional projection contains no names, answer text, submission IDs, prompts, marking comments or card IDs. The basic transfer request and staff report keep their existing response shapes. Schema 27 and the existing role grants are sufficient.

[Duolingo's practice hub](https://blog.duolingo.com/guide-to-duolingo-practice-hub/) informed the direct route from a specific mistake to a short review.

## Independent checks

After a learner corrects a Chapter 1 skill, open the class roster and select **Chapter 1 → Teaching plan → Choose students**. Review the names and send one fresh, short question per selected student. Only the issuing teacher can withdraw an unanswered check. A learner can have one open check at a time, even across topics. A group send fails as a whole if anyone is no longer eligible or a fresh question is unavailable.

Students can answer from **Today**, **Tasks** or **Progress**. A valid submission is final. The worked example then becomes available. Progress retains the latest result on the corresponding skill. The teacher sees waiting, correct and missed counts separately from the original first tries and corrections. Names remain inside the individual view or recipient picker. A missed check can be followed by another variant after instruction. A passed check removes that reason to follow up.

Selection checks recorded practice, earlier checks including withdrawals and currently scheduled reviews for this skill. Unrecorded practice and later changes to review dates can still lead to a repeated question. These checks do not change paper marks, XP, attendance or the spaced review schedule.

## From Daily three to the mistake book

A replacement question can test a different skill. The results page lists the actual skills missed on each step, even when the final attempt was correct. Select a skill and choose **Try one more** for unscored practice or **Open mistake book** to locate its schedule. Two errors in the same skill share a schedule. A Chapter 1 error on the same day takes precedence over a daily error in that skill. The next review is due the following day in Shanghai.

New reviews use the short-question generator. An open teacher check on the same skill is excluded from scheduled and voluntary review prompts. If an already open review conflicts with a new teacher question, reopen the schedule to get a new prompt. Earlier receipts still reconstruct their original versions.
