import type { ScenarioDefinition } from "./schema";

const scene = "/images/learn-ii-drive-road-rage.webp";
const calmRoad = "/images/learn-ii-drive-welcome.webp";

/**
 * Road Rage lesson. The four decisions come from the client's escalation reference.
 * Consequence and replay wording is DRAFT educational content awaiting academy approval:
 * it describes general defensive-driving principles and deliberately makes no legal claims.
 */
export const roadRage: ScenarioDefinition = {
  id: "road-rage",
  version: 1,
  reviewStatus: "draft",
  title: "Road Rage",
  subtitle: "The Decision That Changes Everything",
  tagline: "One moment. One decision. A lifetime of consequences.",
  introduction:
    "Another driver is following far too closely and your frustration is rising. In this lesson you will watch the situation unfold, decide how you would react, see where that decision could lead, and practice the response that keeps everyone safe.",
  objectives: [
    "Recognize the early signs of an escalating road-rage situation.",
    "Understand how reacting to an aggressive driver increases risk for everyone.",
    "Use space, speed and calm choices to de-escalate instead of retaliate.",
  ],
  estimatedMinutes: 8,
  briefing: {
    happening: "You are driving on a multi-lane highway. A vehicle behind you is following dangerously close.",
    trigger: "The other driver keeps closing the gap, leaving no room to stop safely if traffic slows.",
    feeling: "You feel pressured and frustrated, and you are tempted to react.",
  },
  media: {
    kind: "storyboard",
    poster: scene,
    alt: "View from the driver's seat on a highway. In the rearview mirror, a dark SUV is following very closely.",
    beats: [
      { id: "cruise", caption: "You're driving at a steady speed on a multi-lane highway. Traffic ahead is light.", focus: { x: 40, y: 45, zoom: 1.05 }, emphasis: "calm" },
      { id: "mirror", caption: "A dark SUV appears in your rearview mirror — and it's closing in fast.", focus: { x: 80, y: 28, zoom: 1.7 }, emphasis: "tension" },
      { id: "tailgate", caption: "Now it's dangerously close. If you had to stop suddenly, it couldn't.", focus: { x: 82, y: 28, zoom: 2.4 }, emphasis: "danger" },
      { id: "pressure", caption: "Your grip tightens on the wheel. You feel the pressure building.", focus: { x: 25, y: 85, zoom: 1.6 }, emphasis: "tension" },
      { id: "decide", caption: "This is the moment that matters. What would you do next?", focus: { x: 50, y: 50, zoom: 1 }, emphasis: "danger" },
    ],
  },
  checkpoint: {
    prompt: "What would you do next?",
    helper: "Choose the response closest to what you would really do. There is no penalty — every choice is a chance to learn.",
  },
  choices: [
    {
      id: "brake",
      label: "Brake suddenly to teach the driver a lesson.",
      detail: "Tap the brakes hard so they back off.",
      outcome: "risky",
      consequence: {
        headline: "Brake-checking can cause the crash you're trying to avoid.",
        summary: "A tailgater has almost no time to react. Braking suddenly to make a point removes what little margin is left and turns frustration into a collision risk.",
        consequences: [
          "The driver behind may not be able to stop in time and could hit you from behind.",
          "The other driver may read it as a challenge and become more aggressive.",
        ],
        risks: [
          "Injury to you, your passengers and the other driver.",
          "Vehicles behind both of you may be forced to brake or swerve.",
        ],
        escalation: "A brake-check often triggers retaliation — honking, swerving or following you — and a tense moment becomes a confrontation.",
        saferResponse: "Stay calm, keep a steady speed, increase the space ahead of you, and let the driver pass when it is safe.",
        sequence: [
          { id: "brake", caption: "You brake hard. The SUV behind you has almost no room to stop.", focus: { x: 82, y: 28, zoom: 2.2 }, emphasis: "danger" },
          { id: "maybe", caption: "Maybe they stop in time. Maybe they don't.", focus: { x: 80, y: 30, zoom: 2.4 }, emphasis: "danger" },
          { id: "angrier", caption: "Even if they do, they're angrier now, and still right behind you.", focus: { x: 82, y: 28, zoom: 1.8 }, emphasis: "tension" },
        ],
      },
    },
    {
      id: "accelerate",
      label: "Accelerate beyond the speed limit.",
      detail: "Speed up to get away from them.",
      outcome: "risky",
      consequence: {
        headline: "Speeding away hands control to the other driver.",
        summary: "Driving faster doesn't remove the tailgater — it often makes them follow faster, and it reduces the time you have to react to everything ahead.",
        consequences: [
          "Your stopping distance grows while your reaction time shrinks.",
          "The other driver may speed up to stay close, raising the danger for both of you.",
        ],
        risks: [
          "Higher speed makes any crash more severe.",
          "Less time to respond to slowing traffic, merging vehicles or hazards ahead.",
        ],
        escalation: "Speeding can turn into an informal race — exactly the kind of escalation that leads to serious crashes.",
        saferResponse: "Hold a safe, legal speed, open up space ahead of you, and move aside to let the driver pass when you safely can.",
        sequence: [
          { id: "speed", caption: "You speed up. The SUV speeds up with you.", focus: { x: 60, y: 40, zoom: 1.4 }, emphasis: "tension" },
          { id: "slowing", caption: "Traffic ahead starts to slow, and at this speed you have less time to react.", focus: { x: 35, y: 50, zoom: 1.5 }, emphasis: "danger" },
          { id: "race", caption: "Now two drivers are racing, and you're the one in front.", focus: { x: 80, y: 28, zoom: 1.7 }, emphasis: "danger" },
        ],
      },
    },
    {
      id: "give-space",
      label: "Remain calm, increase space ahead, and let the driver pass when safe.",
      detail: "Breathe, ease off, and move aside when it's safe.",
      outcome: "safer",
      consequence: {
        headline: "This is the response that de-escalates.",
        summary: "You stayed in control of the only things you can control: your emotions, your speed and the space around your vehicle.",
        consequences: [
          "Extra space ahead gives you time to brake gently if traffic slows, protecting you from the driver behind.",
          "Letting them pass removes the conflict instead of feeding it.",
        ],
        risks: [
          "The remaining risk is small: keep watching your mirrors until the other driver is gone.",
          "Change lanes only when it is safe — signal and check your blind spot first.",
        ],
        escalation: "By not reacting, you give the situation nothing to escalate. Most aggressive drivers simply move on.",
        saferResponse: "Keep doing exactly this: stay calm, create space, and let the other driver go.",
      },
    },
    {
      id: "gesture",
      label: "Make an angry gesture toward the driver.",
      detail: "Let them know how you feel.",
      outcome: "risky",
      consequence: {
        headline: "A gesture invites a confrontation.",
        summary: "It may feel satisfying for a second, but an angry gesture tells the other driver you want to engage — and you can't control how they respond.",
        consequences: [
          "The other driver may retaliate by following you, swerving or trying to confront you.",
          "Your attention shifts from the road to the conflict.",
        ],
        risks: [
          "Distraction while your hands and eyes are off the driving task.",
          "A road-rage confrontation can put you and others in physical danger.",
        ],
        escalation: "Gestures are one of the most common sparks that turn tailgating into a full road-rage incident.",
        saferResponse: "Keep your hands on the wheel and your focus on the road. Create space and let the other driver pass when safe.",
        sequence: [
          { id: "gesture", caption: "You turn and gesture. Your hand and your eyes leave the driving task.", focus: { x: 25, y: 85, zoom: 1.7 }, emphasis: "tension" },
          { id: "beside", caption: "The other driver sees it and pulls up beside you.", focus: { x: 82, y: 30, zoom: 1.8 }, emphasis: "danger" },
          { id: "confront", caption: "A tailgater has become a confrontation, and you don't control what happens next.", focus: { x: 75, y: 40, zoom: 1.4 }, emphasis: "danger" },
        ],
      },
    },
  ],
  saferReplay: {
    title: "The safer response",
    introduction: "Watch the same moment again — this time handled calmly. Notice what the driver controls and what they let go.",
    media: {
      kind: "storyboard",
      poster: scene,
      alt: "The same highway view. The driver eases off, opens space ahead, and later continues calmly on an open road.",
      beats: [
        { id: "notice", caption: "You notice the SUV closing in. You take a slow, deliberate breath.", focus: { x: 80, y: 28, zoom: 1.6 }, emphasis: "tension" },
        { id: "space", caption: "You ease off slightly and let the gap ahead of you grow. More space means more time.", focus: { x: 45, y: 50, zoom: 1.3 }, emphasis: "calm" },
        { id: "yield", caption: "When it's safe, you signal, check your blind spot and move over to let them pass.", focus: { x: 70, y: 55, zoom: 1.15 }, emphasis: "calm" },
        { id: "arrive", caption: "The other driver moves on. No confrontation. You continue your drive safely.", image: calmRoad, focus: { x: 70, y: 60, zoom: 1.1 }, emphasis: "safe" },
      ],
    },
    keyDifference: "Instead of reacting to the other driver, you managed your own space, speed and emotions — and the conflict ended before it began.",
    behaviors: [
      "Stay calm and don't take it personally.",
      "Increase the space ahead of you.",
      "Let the other driver pass when it's safe.",
      "Avoid eye contact, gestures and retaliation.",
    ],
  },
  challenge: {
    situation: "You moved over to let the SUV pass. It moves over too, stays right behind you and flashes its headlights.",
    prompt: "What do you do now?",
    choices: [
      {
        id: "pull-over",
        label: "Pull over and stop so you can sort it out.",
        detail: "Face the driver and end it.",
        outcome: "risky",
        consequence: {
          headline: "Stopping hands the other driver a confrontation.",
          summary: "If a driver keeps following you, stopping puts you face to face with someone who is already angry, and you can't control what they do next.",
          consequences: [
            "The other driver can stop right behind you and approach your vehicle.",
            "You have given up the one thing that protected you: a moving car and the choice to keep going.",
          ],
          risks: [
            "A physical confrontation with someone who is already angry.",
            "Stopping on or beside a road adds a hazard for passing traffic.",
          ],
          escalation: "A conversation you didn't want becomes a conflict you can't walk away from.",
          saferResponse: "Don't stop or confront. Keep driving calmly, don't react, and get help from emergency services when it is safe to do so.",
        },
      },
      {
        id: "flash-back",
        label: "Flash your lights and honk back so they know you won't be pushed.",
        detail: "Show them you won't back down.",
        outcome: "risky",
        consequence: {
          headline: "Answering back feeds the conflict.",
          summary: "Honking and flashing back tells the other driver you are willing to engage, and it takes your attention off the road.",
          consequences: [
            "The other driver may take it as a challenge and become more aggressive.",
            "Your attention goes to the argument instead of the traffic around you.",
          ],
          risks: [
            "Distraction while the situation is already tense.",
            "A road-rage incident that keeps growing for as long as both drivers respond.",
          ],
          escalation: "Each reply invites another, and a tense moment can become a chase.",
          saferResponse: "Don't engage. Keep your hands on the wheel, keep driving calmly, and get help from emergency services when it is safe to do so.",
        },
      },
      {
        id: "keep-going",
        label: "Keep driving calmly, don't respond, and get help when it's safe.",
        detail: "Stay in control and leave them nothing to react to.",
        outcome: "safer",
        consequence: {
          headline: "You gave the situation nothing to escalate.",
          summary: "You stayed in control of your own driving, did not engage, and kept the option to get help once you could do it without taking your attention off the road.",
          consequences: [
            "Without a reaction from you, there is little left for the other driver to push against.",
            "Keeping your attention on the road protects you and everyone around you.",
          ],
          risks: [
            "The other driver may keep following for a while, so keep watching your mirrors and stay calm.",
            "Only contact emergency services when you can do it safely.",
          ],
          escalation: "By not responding, you give the situation nothing to grow on.",
          saferResponse: "Keep doing exactly this: keep driving calmly, don't react, and get help from emergency services when it is safe.",
        },
      },
    ],
  },
  coachCues: {
    welcome: "Hi{name}. In a minute you'll be on a highway with someone right on your bumper. Watch it like you're the one driving, then tell me honestly what you'd do. There's no penalty here.",
    decision: "This is the moment. Pick what you'd really do, not what you think I want to hear.",
    replayAfterRisky: "Same road, same driver. This time, watch what the driver controls: their speed, the space ahead and when to move over.",
    replayAfterSafer: "This is the choice you made. Watch how it plays out, and notice the moment the pressure drops.",
    practice: "Your turn. Same moment. What would you do now?",
    practiceRetry: "Not that one. Think about what each option does to the space between you and that SUV. Try again, or ask me.",
    challenge: "Let's make it harder. You moved over, but the SUV follows you over and flashes its lights. What now?",
    challengeRetry: "That one hands the moment to the other driver. What keeps you out of the confrontation?",
    plan: "Before you finish, tell me in one sentence: next time someone tailgates you, what will you do, and why?",
  },
  takeaway:
    "You can't control another driver, but you can control your reaction. Stay calm, create space, and let them go — distance and patience de-escalate road rage.",
  coachGuidance:
    "The safer response is to stay calm, keep a safe speed, increase space ahead, avoid eye contact or gestures, and let the other driver pass when it is safe to do so. If a driver ever follows or threatens the student, they should not stop or confront them, and should seek help from emergency services when safe.",
};
