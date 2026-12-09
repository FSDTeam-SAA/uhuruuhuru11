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
      { id: "cruise", caption: "You're driving at a steady speed on a multi-lane highway. Traffic ahead is light.", durationMs: 4500, focus: { x: 40, y: 45, zoom: 1.05 }, emphasis: "calm" },
      { id: "mirror", caption: "A dark SUV appears in your rearview mirror — and it's closing in fast.", durationMs: 4500, focus: { x: 80, y: 28, zoom: 1.7 }, emphasis: "tension" },
      { id: "tailgate", caption: "Now it's dangerously close. If you had to stop suddenly, it couldn't.", durationMs: 4500, focus: { x: 82, y: 28, zoom: 2.4 }, emphasis: "danger" },
      { id: "pressure", caption: "Your grip tightens on the wheel. You feel the pressure building.", durationMs: 4500, focus: { x: 25, y: 85, zoom: 1.6 }, emphasis: "tension" },
      { id: "decide", caption: "This is the moment that matters. What would you do next?", durationMs: 3500, focus: { x: 50, y: 50, zoom: 1 }, emphasis: "danger" },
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
        { id: "notice", caption: "You notice the SUV closing in. You take a slow, deliberate breath.", durationMs: 4500, focus: { x: 80, y: 28, zoom: 1.6 }, emphasis: "tension" },
        { id: "space", caption: "You ease off slightly and let the gap ahead of you grow. More space means more time.", durationMs: 4500, focus: { x: 45, y: 50, zoom: 1.3 }, emphasis: "calm" },
        { id: "yield", caption: "When it's safe, you signal, check your blind spot and move over to let them pass.", durationMs: 5000, focus: { x: 70, y: 55, zoom: 1.15 }, emphasis: "calm" },
        { id: "arrive", caption: "The other driver moves on. No confrontation. You continue your drive safely.", durationMs: 5000, image: calmRoad, focus: { x: 70, y: 60, zoom: 1.1 }, emphasis: "safe" },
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
  takeaway:
    "You can't control another driver, but you can control your reaction. Stay calm, create space, and let them go — distance and patience de-escalate road rage.",
  coachGuidance:
    "The safer response is to stay calm, keep a safe speed, increase space ahead, avoid eye contact or gestures, and let the other driver pass when it is safe to do so. If a driver ever follows or threatens the student, they should not stop or confront them, and should seek help from emergency services when safe.",
};
