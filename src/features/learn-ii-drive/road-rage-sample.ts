// The first decision is supplied in the client's escalation reference.
export const roadRageSample = {
  id: "road-rage-sample-v1",
  image: "/images/learn-ii-drive-road-rage.webp",
  imageAlt: "A vehicle is following closely in the rearview mirror, with open space ahead.",
  tagline: "One moment. One decision. A lifetime of consequences.",
  title: "Road Rage",
  subtitle: "The Decision That Changes Everything",
  scene: "The pressure begins",
  situation:
    "The driver behind you is getting dangerously close. You can feel yourself getting frustrated.",
  prompt: "What would you do next?",
  decisions: [
    {
      id: "brake",
      label: "Brake suddenly to teach the driver a lesson.",
    },
    {
      id: "accelerate",
      label: "Accelerate beyond the speed limit.",
    },
    {
      id: "give-space",
      label: "Remain calm, increase space ahead, and let the driver pass when safe.",
    },
    {
      id: "gesture",
      label: "Make an angry gesture toward the driver.",
    },
  ],
  safeDecision: "give-space",
  takeaway:
    "Stay calm, create more room ahead, and let the other driver pass when it is safe. Extra space gives you more time to respond, and avoiding confrontation helps de-escalate the situation.",
} as const;

export type RoadRageDecision = (typeof roadRageSample.decisions)[number]["id"];
