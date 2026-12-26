/** The nine blocks of the business model canvas, in the order they are best filled. */
export const bmcBlockIds = [
  "customerSegments",
  "valuePropositions",
  "channels",
  "customerRelationships",
  "revenueStreams",
  "keyResources",
  "keyActivities",
  "keyPartners",
  "costStructure",
] as const;

export type BmcBlockId = (typeof bmcBlockIds)[number];

/** The four sides of the canvas; each has its own colour on screen and in print. */
export type BmcZone = "customers" | "value" | "operations" | "money";

export const BMC_BLOCKS: {
  id: BmcBlockId;
  zone: BmcZone;
  /** Passed through `tr()` where shown. */
  question: string;
  /** Place on the wide canvas (ten columns, two rows, then money below). */
  place: string;
}[] = [
  {
    id: "customerSegments",
    zone: "customers",
    question: "لمن تبيع؟ من سيدفع لك فعلاً؟",
    place: "lg:col-span-2 lg:col-start-9 lg:row-span-2 lg:row-start-1",
  },
  {
    id: "valuePropositions",
    zone: "value",
    question: "أي مشكلة تحلّها لهم، ولماذا يختارونك أنت؟",
    place: "lg:col-span-2 lg:col-start-5 lg:row-span-2 lg:row-start-1",
  },
  {
    id: "channels",
    zone: "customers",
    question: "أين يجدونك وكيف يصلهم المنتج؟",
    place: "lg:col-span-2 lg:col-start-7 lg:row-start-2",
  },
  {
    id: "customerRelationships",
    zone: "customers",
    question: "كيف تكسب الزبون وتحافظ عليه؟",
    place: "lg:col-span-2 lg:col-start-7 lg:row-start-1",
  },
  {
    id: "revenueStreams",
    zone: "money",
    question: "كيف تدخل الأموال: بيع، اشتراك، عمولة؟",
    place: "lg:col-span-5 lg:col-start-6 lg:row-start-3",
  },
  {
    id: "keyResources",
    zone: "operations",
    question: "ما الذي لا يعمل المشروع بدونه؟",
    place: "lg:col-span-2 lg:col-start-3 lg:row-start-2",
  },
  {
    id: "keyActivities",
    zone: "operations",
    question: "ما الذي يجب أن تتقنه كل يوم؟",
    place: "lg:col-span-2 lg:col-start-3 lg:row-start-1",
  },
  {
    id: "keyPartners",
    zone: "operations",
    question: "من يوفّر لك ما لا تنتجه بنفسك؟",
    place: "lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1",
  },
  {
    id: "costStructure",
    zone: "money",
    question: "ما أكبر المصاريف كل شهر؟",
    place: "lg:col-span-5 lg:col-start-1 lg:row-start-3",
  },
];
