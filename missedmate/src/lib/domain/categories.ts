export const CATEGORIES: Record<string, { label: string; questions: string[] }> = {
  plumber: { label: "Plumber", questions: ["Is there an active leak or no water or heating?", "Where in the property is the problem?"] },
  electrician: { label: "Electrician", questions: ["Is anything sparking, smoking or without power?", "Is it a repair, a new install or a safety certificate?"] },
  builder: { label: "Builder", questions: ["What kind of work is it (extension, renovation, repair)?", "Roughly when would you like it done?"] },
  roofer: { label: "Roofer", questions: ["Is water getting in at the moment?", "What type of roof and property is it?"] },
  mechanic: { label: "Mechanic", questions: ["What is the make, model and year of the vehicle?", "Can the vehicle be driven?"] },
  cleaner: { label: "Cleaning company", questions: ["Is it a one-off or a regular clean?", "What size is the property?"] },
  other: { label: "Other trade", questions: ["What job do you need doing?", "When would you like it done?"] },
};
export const categoryLabel = (id: string) => CATEGORIES[id]?.label ?? "Trade business";
