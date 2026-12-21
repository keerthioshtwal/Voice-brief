import type { Provider } from "../lib/provider";
import type { Statement } from "../lib/context/model";
// Deliberately narrow scripted provider. Never reads labels.
export const mock: Provider = async (_, input) => {
  const { atoms, segments } = JSON.parse(input);
  if (atoms) return '{"links":[]}';
  const quote = segments[0].text as string;
  const statements: Statement[] = [];
  function add(kind: Statement["kind"], subject: string, action: string) {
    statements.push({
      kind,
      subject,
      action,
      segmentId: "s",
      quote,
      instruction: subject + " " + action,
      category: "other",
      scope: "overall",
      asset: "current",
      version: "current",
      explicitCorrection: /actually|correction|नहीं|सुधार/i.test(quote),
    });
  }
  if (/logo|लोगो/i.test(quote)) add("edit", "logo_size", "increase");
  if (/music|संगीत|volume/i.test(quote)) {
    const keep = /original|same|unchanged|not change|मत|मूल|जैसा/i.test(quote);
    add(keep ? "keep" : "edit", "music_volume", keep ? "original" : "reduce");
  }
  const price = quote.match(/499|599/);
  if (price) add("edit", "offer_price", price[0]);
  if (/15/.test(quote)) add("edit", "offer_date", "15");
  if (/approved|मंजूर/i.test(quote)) add("approve", "approval", "approved");
  if (/post|publish|पोस्ट|प्रकाशित/i.test(quote))
    add(/now|अब|ab post/i.test(quote) ? "allow" : "block", "posting", "post");
  return JSON.stringify({ statements });
};
