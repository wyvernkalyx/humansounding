// Only reviewed sources belong here. Freeze each historical sample and keep the
// date of editorial verification independent of the weekly publishing clock.
export const checked = "2026-12-18";
export const trueStandard = "https://truestandard.ai/blog/best-ai-model-for-writing";
export const freeburg = "https://arxiv.org/html/2603.27006v1";
export const analysis = "https://x.com/ArtificialAnlys/status/2123236464003588136";
export const recap = "https://alfw.ai/article/gpt-62-admits-uncertainty-96-to-24/";

// Name, em dashes, 95% interval, three individual runs. November 20, 2026.
export const claude = [
  ["Claude Sonnet 5",11.46,[10.34,12.69],[11.41,11.60,11.36]],
  ["Claude Fable 5.2",0.30,[0.16,0.56],[0.09,0.37,0.46]],
  ["Claude Opus 5.5",0.12,[0.05,0.32],[0,0,0.37]],
  ["Claude Sonnet 5.5",0,[0,0.12],[0,0,0]]
];
// Keep the API pairs in the groups the study tested. Last column is
// aggregate matches across 23 rules, not the dash count.
export const pairs = [
  [["GPT-6.2 Astra",0.53,0.93],["Gemini 4 Carbon",4.32,4.11]],
  [["GPT-6.2 Sol",1.35,1.76],["Gemini 4 Neon",4.81,4.09]],
  [["GPT-6 Luna",5.53,4.01],["Gemini 4 Hydrogen",5.07,4.77]]
];
// Freeburg, Table 1. Dash rates with and without a formatting instruction,
// then Markdown features per 1,000 words without the instruction.
export const essays = [
  ["GPT-4.1",10.62,9.10,6.27],["Claude Opus 4.6",9.09,0.19,0.96],
  ["Claude Sonnet 4",8.29,1.31,6.15],["Claude Haiku 3.5",7.51,0.18,5.36],
  ["DeepSeek V3",6.95,5.41,1.47],["GPT-4o Mini",4.16,4.23,6.03],
  ["GPT-4o",4.12,2.68,5.38],["Gemini 2.5 Pro",3.53,0,0.85],
  ["GPT-5.4",1.43,0.29,0],["Gemini 2.5 Flash",1.28,1.48,1.06],
  ["Llama 3.1 8B Instruct",0,0,1.91],["Llama 3.3 70B Instruct",0,0,0]
];
// Rounded means per answer, earlier release followed by GPT-6.2.
export const answers = [
  {name:"GPT-6.2 Astra",words:[352,210],dashes:[3.19,0.70],headings:[1.99,0.11]},
  {name:"GPT-6.2 Sol",words:[337,223],dashes:[3.01,0.51],headings:[1.85,0.25]}
];
export const guidance = {
  ai:["An em dash appeared about once every 90 words. The checker rarely found words from its stock vocabulary list.","Read each aside aloud. Give it a sentence of its own if it carries the main point."],
  "ai-openai-55":["The checker found more sentences built around a negative contrast than em dashes. Read the two halves together. Does the second half add anything?","State the claim directly and follow it with a specific example from my notes."],
  "ai-openai":["This sample includes more three-part lists per thousand words than either human set. The label identifies the chat product. We cannot assign these drafts to a particular release.","Keep only list items that add distinct information. Use the most specific example first."],
  "ai-gemini":["Words from the checker’s stock vocabulary list appeared about once per thousand words. The August records identify Flash without a release number.","Replace vague adjectives with a detail that a reader could check against my source."]
};
