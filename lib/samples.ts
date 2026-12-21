import type { Result, Transcript } from "./schema";
import { verify } from "./evidence";
function sample(
  name: string,
  lines: string[],
  instructions: [string, Result["tasks"][number]["category"], number][],
  summary: string,
  suggestedReply: string,
  correction = "",
  conditional = false,
  blocked = false,
) {
  const transcript: Transcript = {
    language: "Hinglish",
    durationSeconds: 0,
    segments: lines.map((text, i) => ({
      id: "seg_" + (i + 1),
      text,
      startMs: null,
      endMs: null,
    })),
  };
  const cite = (i: number) => [
    { segmentId: transcript.segments[i].id, quote: lines[i] },
  ];
  const brief = verify(
    {
      summary,
      suggestedReply,
      tasks: instructions.map(([instruction, category, i]) => ({
        instruction,
        category,
        evidence: cite(i),
      })),
      approvalStatus: conditional
        ? "conditional_approval"
        : "changes_requested",
      approvalEvidence: cite(0),
      publishingPermission: blocked ? "explicitly_blocked" : "not_stated",
      publishingEvidence: blocked ? cite(lines.length - 1) : [],
      clarifications: [],
      corrections: correction
        ? [{ description: correction, evidence: [...cite(0), ...cite(1)] }]
        : [],
    },
    transcript.segments,
  );
  return { name, transcript, brief };
}
export const samples = [
  sample(
    "Hinglish creative revisions",
    [
      "Logo thoda bada karo aur background music kam kar do.",
      "Actually music theek hai, rehne do.",
      "Caption mein offer date 15th kar dena.",
      "End card green chahiye.",
    ],
    [
      ["Increase the logo size.", "branding", 0],
      ["Update the offer date in the caption to the 15th.", "caption", 2],
      ["Change the end card colour to green.", "colour", 3],
    ],
    "Update the logo, caption and end card. Keep the music unchanged.",
    "Sure! We’ll increase the logo size, update the offer date to the 15th and change the end card to green. We’ll keep the music unchanged.",
    "The client withdrew the request to lower the music volume. Keep the current music.",
  ),
  sample(
    "Conditional approval",
    ["Everything is approved, bas logo thoda chhota kar do."],
    [["Reduce the logo size slightly.", "branding", 0]],
    "Approval depends on a smaller logo.",
    "Thanks! We’ll make the logo a little smaller.",
    "",
    true,
  ),
  sample(
    "Correction and publishing restriction",
    [
      "Offer price 499 nahi hai, 599 karna hai.",
      "Aur date 12th nahi 15th hai.",
      "Abhi post mat karna.",
    ],
    [
      ["Change the offer price from 499 to 599.", "text", 0],
      ["Change the offer date from the 12th to the 15th.", "text", 1],
    ],
    "Correct the price and date. Publishing is on hold.",
    "Thanks! We’ll update the price to 599 and the date to the 15th. We’ll hold off on posting.",
    "599 replaces 499 and the 15th replaces the 12th.",
    false,
    true,
  ),
];
