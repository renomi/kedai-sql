# Kedai SQL

The words this project uses for its own parts. The database words that readers can look up are on the Glossary page of the guide itself.

## The guide

| Term | Meaning | Avoid |
| --- | --- | --- |
| **Guide** | Kedai SQL as a whole: the episodes and the pages around them. | course, tutorial, app |
| **Reader** | The person who learns from the **Guide**. | user, student, learner |

## Episodes

| Term | Meaning | Avoid |
| --- | --- | --- |
| **Episode** | One lesson, built around a single question and a problem in the coffee shop. | chapter, lesson, page |
| **Part** | A group of **Episodes** that share a stretch of the story, such as "Busy days". | act, section, module |
| **Message** | What a colleague writes to the **Reader** in the story. | chat, ticket |
| **Example** | SQL in an **Episode** that the **Reader** can edit and run. | lab, demo |
| **Comparison** | A weaker and a better way to write the same thing, side by side. | before and after, bad and good |
| **Walkthrough** | A query that is built up in **Steps**, each with the rows Postgres returns at that point. The **Reader** moves through it but can't edit it. | pipeline, animation, slideshow |
| **Step** | One state of a **Walkthrough**: the query so far, its result, and a sentence about what changed. | stage, frame, slide |
| **Snippet** | TypeScript shown in an **Episode**. The **Reader** can't run it. | example, code sample |
| **Widget** | A picture in an **Episode** that the **Reader** can play with, such as the map of the tables. | diagram, interactive, demo |
| **Recording** | What Postgres returned while the **Guide** was built. The **Reader** sees it until they run the query themselves. | cached result, mock |

## Practice

| Term | Meaning | Avoid |
| --- | --- | --- |
| **Question** | A multiple-choice question about something the **Episode** has explained. | quiz, check |
| **Drill** | A task where the **Reader** writes the SQL. It is graded by what the query returns. | exercise, challenge |
| **Hidden dataset** | The second set of rows a **Drill** is graded on, made to catch answers that only look right. | test data, second seed |
| **Stamp** | The mark on an **Episode** whose **Questions** are all answered and whose **Drills** are all solved. It is never taken back. | badge, completion |
| **Review** | A solved **Drill** or a missed **Question** that comes back after some days. | repetition, flashcard |
| **Progress** | The **Stamps**, answers, solved **Drills** and **Reviews** of one **Reader** on one device. | state, save |
| **Year receipt** | A query on the **Reader**'s own **Progress**, printed like the receipts of the shop. **Stamps** are what you pay for, and beans are the price. | certificate, diploma, summary |
| **Draft** | SQL the **Reader** has typed into the playground, or into a **Drill** they haven't solved yet. It is not part of their **Progress**. | |
| **Backup** | A file with the **Progress** and the **Drafts** of a **Reader**. They download it on the practice page, and can restore it there on any device. | snapshot, save file |

## Languages

| Term | Meaning | Avoid |
| --- | --- | --- |
| **Passage** | A piece of text that is translated as one unit, such as a paragraph, a hint or a title. | string, message |
| **Fallback** | The English **Passage** shown where the Indonesian one is missing or out of date. | |
