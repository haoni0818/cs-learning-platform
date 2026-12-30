# UI naming

One name per concept, on every surface: school desktop, school mobile,
public desktop and public mobile. When a new entry point is added, register
it here first and use the canonical name in navigation, headings, buttons,
aria labels and the document title.

Rules:

- Only display copy follows this table. Internal keys, hash routes (except
  the aliases below), `localStorage` keys, API fields, stored data and
  question text keep their existing names.
- Ordinary English in a sentence is not an entry name: "Papers 1–4",
  "the labels on the paper" and "Copy my progress" (an action on data) stay
  as they are. Entry names keep their capitalisation in sentences that
  point at the entry ("Open Mistakes", "Added to Mistakes").
- Document titles are `<Canonical name> · CS Learning`. The school route
  table lives in `web/school-ui/route-titles.js`; every hash route must be
  registered there (`tests/test_ui_naming.py` enforces this). The empty
  hash (sign-in / home) keeps `CS Learning · Cambridge 9618`.
- The current navigation item carries `aria-current="page"`; inactive items
  have no `aria-current` attribute.

## Student entries

| Concept | Canonical name | Deprecated names | Surfaces | Hash route |
| --- | --- | --- | --- | --- |
| Today's plan | Today | — | school, public | school `#today`, public `#today` |
| Assigned work | Homework | Tasks (route key only) | school, public | school `#tasks`, public `#homework` / `#weekly` |
| Past-paper practice | Past papers | Papers (as an entry name) | school, public | school `#papers`, `#papers/<id>`; public `#past-papers`, `#past-papers/<id>` |
| Mistake review | Mistakes | Mistake book | school, public | school `#recall`, public `#mistakes` |
| Flashcards | Flashcards | Cards (tab key only) | school, public | `#flashcards` |
| Class discussions | Community | Feed, Class feed | school; public teacher view | school `#community` |
| Progress overview | Progress | My progress | school, public | school `#progress` |
| Study record | History | Study history | school | `#records` |
| Submitted answers and feedback | My answers | My feedback | school | `#answers` |
| Topic map | Topic map | Map (route key only) | school | `#map` |
| Part-level review | Part review | — | school | `#parts` |
| Paper index by chapter | Paper index | Library (route key only) | school | `#library` |
| Lesson paths | Lesson paths | — | school | `#chapter1`, `#chapter2` |
| Paper drills | Paper drills | — | school | `#chapter1-papers`, `#chapter2-papers` (optional `/<unit>`) |
| Quick mistake warm-up | Quick review | — | school | `#quick-review` |
| Daily challenge | Daily three | Daily (route key only) | school | `#daily`, history `#daily-history` |
| Timed sitting | Timed practice | Timed paper | school | `#timed` |
| Teacher follow-up check | Teacher follow-up | Quick check (route key only) | school | `#quick-check` |
| Resources | Resources | Materials (route key only) | school | `#materials` |
| Card studio | Studio | Creator (route key only) | school, public | school `#creator`, public `#studio` |
| Achievements | Achievements | Badges (view key only) | school | `#achievements` |
| Own community posts | My posts | Impact (route key only) | school | `#impact` |
| Class relay | Class relay | Relay (compact tab only) | school | `#relay` |
| Exam check | Exam check | Checkpoint (route key only) | school | `#checkpoint` |
| Saved items | Saved | — | school community tab, public | public `#saved` |
| Practice tab | Practice | — | public | `#practice` |
| Lab activities | CS Lab | Lab (route key only) | public | `#lab…` |
| Class park | Class park | — | school link, public | public `#class-park` |
| Revision sheet | Notes | — | public | `/notes.html` |
| Home (school) | My learning | — | school top nav | — (opens Today) |
| Weekly homework list | Weekly assignments | — | public | `#weekly`, `#weekly/<grade>/<week>` |
| Topic review | Topic review | Class board (old title only) | public | `#review`, `#topic` |
| Warm-up practice | Quick practice | — | public | `#skill/<n>`, `#warmup…` |

## Teacher entries (school)

| Concept | Canonical name | Deprecated names | Hash route |
| --- | --- | --- | --- |
| Marking queue | Marking | — | `#marking` |
| Question bank | Question bank | Bank (route key only) | `#bank` |
| Class list and progress | Class progress | G11 (nav label shows the class) | `#class` |
| Class practice | Class practice | — | `#chapter-class` |
| Class insights | Class insights | Insights (route key only) | `#insights` |
| Verification queue | Verification | — | `#verification` |
| Aggregate board | Aggregate | — | `#aggregate` |
| Transfer checks | New questions | Transfer (route key only) | `#transfer` |
| Daily review | Daily three | Daily review (route key only) | `#daily-review` |
| Community moderation | Moderation | — | `#community` (teacher) |

## Hash aliases (school)

Canonical school hashes did not change, so issued links keep working. These
aliases redirect (replace, preserving any question suffix) to the school
route for the same concept:

| Alias | Redirects to | Why |
| --- | --- | --- |
| `#feed` | `#community` | Deprecated name |
| `#mistakes` | `#recall` | Public-surface name |
| `#past-papers`, `#past-papers/<id>` | `#papers`, `#papers/<id>` | Public-surface name |
| `#homework` | `#tasks` | Public-surface name |

`#view=…` (private preview account selector) and `#invite=…` are not page
routes and are never rewritten.
