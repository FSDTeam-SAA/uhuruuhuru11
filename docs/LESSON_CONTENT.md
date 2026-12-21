# Road Rage — draft lesson content for academy review

Everything below is **draft** and is shown to students with the "pending II Learn Academy review" note until `reviewStatus` in `src/features/learn-ii-drive/scenarios/road-rage.ts` is set to `approved`. It was written only from the existing approved-pending facts in that file (the four client decisions, the consequence wording and `coachGuidance`). It makes no legal claims and states no laws, fines or statistics. The coach never reads anything outside the lesson content; the lines in section 1 are spoken exactly as written.

**Please review:** wording, tone, whether each risky/safer label is right, and the "get help" wording in section 4 (it deliberately says only that help is sought when it can be done safely).

`{name}` is replaced by the student's first name when known (" Sam"), otherwise by nothing.

## 1. Coach lines (spoken at each step)
| Moment | Line |
| --- | --- |
| Welcome (introduction) | "Hi{name}. In a minute you'll be on a highway with someone right on your bumper. Watch it like you're the one driving, then tell me honestly what you'd do. There's no penalty here." |
| Decision point | "This is the moment. Pick what you'd really do, not what you think I want to hear." |
| Replay, after a risky first choice | "Same road, same driver. This time, watch what the driver controls: their speed, the space ahead and when to move over." |
| Replay, after the safer first choice | "This is the choice you made. Watch how it plays out, and notice the moment the pressure drops." |
| Practice, first question | "Your turn. Same moment. What would you do now?" |
| Practice, after a wrong answer | "Not that one. Think about what each option does to the space between you and that SUV. Try again, or ask me." |
| Harder version, first question | "Let's make it harder. You moved over, but the SUV follows you over and flashes its lights. What now?" |
| Harder version, after a wrong answer | "That one hands the moment to the other driver. What keeps you out of the confrontation?" |
| Summary, plan | "Before you finish, tell me in one sentence: next time someone tailgates you, what will you do, and why?" |

## 2. "What could happen next" (three captions per risky choice, shown over the scenario picture)
| Choice | Captions |
| --- | --- |
| Brake suddenly | 1. "You brake hard. The SUV behind you has almost no room to stop." 2. "Maybe they stop in time. Maybe they don't." 3. "Even if they do, they're angrier now, and still right behind you." |
| Accelerate | 1. "You speed up. The SUV speeds up with you." 2. "Traffic ahead starts to slow, and at this speed you have less time to react." 3. "Now two drivers are racing, and you're the one in front." |
| Angry gesture | 1. "You turn and gesture. Your hand and your eyes leave the driving task." 2. "The other driver sees it and pulls up beside you." 3. "A tailgater has become a confrontation, and you don't control what happens next." |

The safer choice has no sequence; the safer replay covers it.

## 3. Harder version
**Situation:** "You moved over to let the SUV pass. It moves over too, stays right behind you and flashes its headlights." **Question:** "What do you do now?"

| Option | Outcome | Headline | Summary |
| --- | --- | --- | --- |
| Pull over and stop so you can sort it out. | Risky | Stopping hands the other driver a confrontation. | If a driver keeps following you, stopping puts you face to face with someone who is already angry, and you can't control what they do next. |
| Flash your lights and honk back so they know you won't be pushed. | Risky | Answering back feeds the conflict. | Honking and flashing back tells the other driver you are willing to engage, and it takes your attention off the road. |
| Keep driving calmly, don't respond, and get help when it's safe. | Safer | You gave the situation nothing to escalate. | You stayed in control of your own driving, did not engage, and kept the option to get help once you could do it without taking your attention off the road. |

Full consequence, risk and escalation wording for each option is in `road-rage.ts` (`challenge.choices`).

## 4. Things the academy should confirm
1. That "don't stop or confront; get help from emergency services when it is safe" is the academy's position for a driver who keeps following the student (taken from `coachGuidance`).
2. Whether the harder version should be required, as now, only after the first question is answered safely (or when the student chose the safer response first).
3. That a one-sentence student plan on the summary step is acceptable. It is stored with the lesson attempt (like the chat transcript) and shown to the coach; it is never graded. The retention period for it is part of the open transcript-retention decision.
