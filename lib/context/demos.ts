import type { Statement, Note, Snapshot } from "./model";
import { bind, reconcile } from "./reason";
type Row = [string, string, string, string, Statement["kind"]?, string?];
export const demos: { name: string; rows: Row[] }[] = [
  {
    name: "Music reversal · Hinglish",
    rows: [
      [
        "Logo thoda bada kar do.",
        "logo_size",
        "increase",
        "Increase the logo size.",
      ],
      [
        "Background music bahut loud hai, kam karo.",
        "music_volume",
        "decrease",
        "Reduce the music volume.",
      ],
      [
        "Actually music theek hai, change mat karna.",
        "music_volume",
        "original",
        "Keep the music unchanged.",
        "keep",
      ],
      [
        "Approved, bas end card brand green kar dena.",
        "end_card_colour",
        "green",
        "Change the end card to brand green.",
      ],
    ],
  },
  {
    name: "Offer price · 499 to 599",
    rows: [
      ["Price 499 rakho.", "price", "499", "Set the price to 499."],
      ["Price 599 karna, 499 nahi.", "price", "599", "Set the price to 599."],
    ],
  },
  {
    name: "Approval with pending edits",
    rows: [
      ["Logo chhota karna.", "logo_size", "decrease", "Reduce the logo size."],
      [
        "Approved, bas logo wala change karna.",
        "approval",
        "approved",
        "Approval depends on the logo change.",
        "approve",
      ],
    ],
  },
  {
    name: "Two stakeholders disagree",
    rows: [
      [
        "Background blue rakho.",
        "background_colour",
        "blue",
        "Use a blue background.",
        "edit",
        "Client A",
      ],
      [
        "Background red rakho.",
        "background_colour",
        "red",
        "Use a red background.",
        "edit",
        "Client B",
      ],
    ],
  },
  {
    name: "Creative approved · posting blocked",
    rows: [
      [
        "Creative approved hai.",
        "approval",
        "approved",
        "Creative approved.",
        "approve",
      ],
      ["Abhi post mat karna.", "posting", "block", "Do not post yet.", "block"],
    ],
  },
];
// Fixture identities remain fixed across reorder and removal.
const fixtureIds = ["demo_first", "demo_second", "demo_third", "demo_fourth"];
export function demoNotes(d: (typeof demos)[number]): Note[] {
  return d.rows.map(([text, , , , , speaker], i) => ({
    id: fixtureIds[i],
    revision: 0,
    receipt: "",
    bytes: 0,
    seconds: 0,
    speaker: speaker || "Client",
    segments: [{ id: "seg_1", text, edited: false }],
  }));
}
export function demoAnalysis(d: (typeof demos)[number], s: Snapshot) {
  let index = 0;
  const atoms = s.notes.flatMap((n, i) => {
    const [quote, subject, action, instruction, kind = "edit"] =
      d.rows[fixtureIds.indexOf(n.id)];
    const base: Statement = {
      quote,
      subject,
      action,
      instruction,
      kind,
      segmentId: "seg_1",
      category: subject === "music_volume" ? "audio" : "visual",
      asset: "current",
      version: "current",
      scope:
        kind === "approve" && !quote.includes("Creative")
          ? "overall"
          : "creative",
      explicitCorrection: /Actually|nahi/.test(quote),
    };
    return [
      bind(n, base, i + 1, index++),
      ...(quote.startsWith("Approved, bas end")
        ? [
            bind(
              n,
              {
                ...base,
                kind: "approve",
                subject: "approval",
                action: "approved",
                instruction: "Approval subject to edits.",
              },
              i + 1,
              index++,
            ),
          ]
        : []),
    ];
  });
  return reconcile(s, atoms, []);
}
