# LearnWorlds setup (Pro Trainer plan)

How drivers get from the course to LEARN II DRIVE and how completion is recorded.

1. The driver opens the lesson link in the LearnWorlds course.
2. They sign in to LEARN II DRIVE with the email and access code you gave them, and do the Road Rage lesson.
3. **Return to course** on the last screen takes them back.
4. They pass a short quiz in LearnWorlds. LearnWorlds records the completion.

The lesson does not report to LearnWorlds by itself on this plan, so the quiz is what records completion.

## 1. Give each driver a login
Each driver needs their own login, because it keeps their photo coach private to them.

1. Make a file `drivers.csv` with one driver per line: `Full name,email@example.com`.
2. Run `node scripts/driver-accounts.mjs drivers.csv --days 90`. It prints where it saved two private files.
3. Set `DRIVE_REVIEW_ACCOUNTS` in the hosting settings to the contents of `drive-accounts.json`, then redeploy.
4. Send each driver their own code from `driver-logins.csv`. Codes look like `DRIVE-7K2M-X9QA-R4TW`; capitals and dashes don't matter.
5. Keep `drive-accounts.json` somewhere private. To add a driver later, run the script with `--existing drive-accounts.json`, so nobody's code changes.

**Admin login (the academy):** put the person in `admins.csv` the same way and run `node scripts/driver-accounts.mjs admins.csv --existing drive-accounts.json --admin`. They sign in on the same page and open **Results**. If they already have a login, this makes it an admin login and keeps their code. Anyone made an admin while signed in must sign out and in again. To end an admin's access, set their `expiresAt` to a past date instead of deleting them; a deleted admin who tried the lesson would be listed as a driver.

**Lost code:** run `node scripts/driver-accounts.mjs --reset someone@example.com --existing drive-accounts.json`. Their progress and coach stay.

After every change, set `DRIVE_REVIEW_ACCOUNTS` to the new `drive-accounts.json` and redeploy.

The app accepts up to 30 accounts, admins included. On the live Vercel site sign-in is always required, so **create the accounts before deploying**. Elsewhere, set `DRIVE_LOGIN_DISABLED=false`; otherwise everyone is an anonymous guest.

## 2. Connect the app to the school
| Setting | Value |
| --- | --- |
| `LEARNWORLDS_SCHOOL_URL` | The school address, for example `https://your-school.learnworlds.com` |
| `LEARNWORLDS_COURSE_URL` | The course page. It must be on the same school address. This turns on **Return to course** |

## 3. Add the lesson link to the course
In the course outline choose **Add activity**, then **External link** ([LearnWorlds guide](https://support.learnworlds.com/support/solutions/articles/12000003627-how-to-create-an-external-link-learning-activity)).

- Title: `Road Rage: practice with your AI coach`
- Address: `https://<your app address>/learn/road-rage`

Use a link, not an embed. The app refuses to load inside another site's page, which protects the sign-in.

## 4. Add the quiz
1. After the link, add an **Exam (Graded Assessment)** with the questions below.
2. Under **Grade & Attempts**, set the passing grade and allow unlimited attempts ([guide](https://support.learnworlds.com/support/solutions/articles/12000087197-how-to-configure-assessment-and-course-form-settings)). 80% (4 of 5) is a suggestion; the academy decides.
3. In the course completion rules choose **When the learner passes a specific exam or certificate** and pick this exam ([guide](https://support.learnworlds.com/support/solutions/articles/12000053453-how-to-set-up-course-and-learning-activity-completion-rules)). LearnWorlds lists these rules for Pro Trainer and above.

Try the whole path once with a test learner before inviting drivers. The menu names come from LearnWorlds' help pages (read December 30, 2026) and have not been checked in the academy's own school.

## 5. Quiz questions (draft, for academy approval)
Taken only from the Road Rage lesson, whose wording is also still awaiting academy approval. The correct answer is in **bold**.

**1. A driver is following dangerously close behind you. What is the safer response?**
- Brake suddenly so they back off
- Speed up to get away from them
- **Stay calm, increase the space ahead, and let them pass when it is safe**
- Gesture so they know they are too close

**2. Why is braking suddenly in front of a tailgater risky?**
- **They may not be able to stop in time and could hit you from behind**
- It wears out your brakes
- It makes the drive take longer
- It is only risky at night

**3. What does extra space ahead of you give you?**
- Room to race the other driver
- **Time to brake gently if traffic slows**
- A reason to stop watching your mirrors
- A way to block the other driver

**4. What can happen if you speed up to get away from a tailgater?**
- They always give up
- You have more time to react
- **They may speed up too, and you have less time to react**
- Your stopping distance gets shorter

**5. You moved over, but the driver stays behind you and flashes their lights. What should you do?**
- Pull over and stop to sort it out
- Flash your lights and honk back
- **Keep driving calmly, don't respond, and get help when it is safe**
- Slow down suddenly
