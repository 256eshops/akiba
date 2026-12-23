export const sections = [
  {
    key: "scholar",
    title: "Scholar",
    sub: "Study resources",
    matches: ["education", "software-development"],
  },
  { key: "shamba", title: "Shamba", sub: "Farming courses", matches: [] },
  {
    key: "books",
    title: "Books",
    sub: "Read & publish",
    matches: [
      "fiction-books",
      "writing-and-publishing",
      "comics-and-graphic-novels",
    ],
  },
  {
    key: "beats",
    title: "Beats",
    sub: "Music & audio",
    matches: ["audio", "recorded-music", "music-and-sound-design"],
  },
  {
    key: "shots",
    title: "Shots",
    sub: "Photography",
    matches: ["photography", "films"],
  },
  {
    key: "build",
    title: "Build",
    sub: "House plans",
    matches: ["3d", "design"],
  },
];

export const examples = [
  {
    id: "nansana",
    category: "build/house-plans",
    kind: "digital",
    title: "Nansana 3-Bedroom House Plan",
    creator: "Arch. Kintu R.",
    description:
      "A single-storey home with three bedrooms, an open living space and a sheltered front porch. Compare the drawing packages below.",
    options: [
      ["Basic", "Floor plan PDF", 80000],
      ["Standard", "PDF, bill of quantities & license", 250000],
      ["Premium", "All files, CAD & 30 min consultation", 650000],
    ],
  },
  {
    id: "afro-fusion",
    category: "beats/drum-kits",
    kind: "digital",
    title: "Afro Fusion Drum Kit Vol. 1",
    creator: "Kato Beats",
    description:
      "Layer crisp shakers, deep kicks and syncopated percussion. Listen to the demo loop and choose a license.",
    options: [
      ["Personal", "WAV samples & loops", 10000],
      ["Commercial", "Samples, loops & release license", 50000],
    ],
  },
  {
    id: "tomatoes",
    category: "shamba/crop-farming",
    kind: "course",
    title: "Profitable Tomato Farming",
    creator: "Grace Namuli",
    description:
      "Learn how to prepare a seedbed, transplant seedlings and plan a harvest on a small plot. Includes an example seasonal budget.",
    options: [["Course", "Video lessons & field guide", 35000]],
  },
  {
    id: "study-guide",
    category: "scholar/study-guides",
    kind: "ebook",
    title: "UACE Biology Study Guide",
    creator: "Sarah Achieng",
    description:
      "A focused revision guide for A-level biology, covering cell structure, genetics and ecology with worked questions and diagrams.",
    options: [["Study guide", "Illustrated PDF", 15000]],
  },
  {
    id: "savanna",
    category: "shots/stock-photos",
    kind: "digital",
    title: "Golden Hour in the Savanna",
    creator: "Joel Okello",
    description:
      "A wildlife photography collection from the savanna at sunset. Choose a license for personal prints or editorial publication.",
    options: [
      ["Personal", "High-resolution JPEGs", 20000],
      ["Editorial", "Publication license", 60000],
    ],
  },
  {
    id: "roots",
    category: "books/short-stories",
    kind: "ebook",
    title: "Roots – Stories of Home",
    creator: "Amina Nansubuga",
    description:
      "A collection of short stories about family, belonging and the journeys that bring us back home.",
    options: [["Digital edition", "EPUB & PDF", 18000]],
  },
].map((item, index) => ({ ...item, art: index, sample: true }));

export function sectionFor(category) {
  const key = category?.split("/")[0];
  return sections.find(
    (section) => section.key === key || section.matches.includes(key),
  );
}
export const ugx = (amount) => "UGX " + amount.toLocaleString("en-US");
