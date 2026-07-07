// Presentation data for the size-conversion-table landing pages.
//
// The numeric conversion data itself lives entirely in the shared
// `@sneat/extension-sizeus-contract` package (ALL_CONVERSION_TABLES) — that is the
// single source of truth. This file holds only *presentation* concerns
// (slug, headline, intro copy, SEO title/description) keyed by the
// contract's `sizeTypeID`, so a page is generated per shipped table and a
// future table only needs a new entry here to appear on the site.
import type { ISizeTypeConversionTable } from "@sneat/extension-sizeus-contract";

export interface ChartPresentation {
  /** Route slug -> renders at /en/<slug> */
  slug: string;
  /** Page H1 */
  h1: string;
  /** Short intro paragraph shown above the table */
  intro: string;
  /** <title> for SEO */
  title: string;
  /** <meta description> for SEO, and used as the hub card blurb */
  description: string;
  /** Short label used on the hub page card / home page links */
  hubLabel: string;
}

// Keyed by `ISizeTypeConversionTable.sizeTypeID`. Only tables listed here
// get a page — if a future contract release adds a table whose sizeTypeID
// has no entry, it is skipped (not a 500) until a presentation entry is
// added.
export const CHART_PRESENTATION: Readonly<Record<string, ChartPresentation>> = {
  "footwear-adult": {
    slug: "shoe-size-conversion-chart",
    h1: "Shoe size conversion chart (EU / UK / US)",
    intro:
      "Convert adult shoe sizes between the EU, UK and US size systems. All three systems track each other reasonably well across this range, so the values below are a reliable quick reference.",
    title: "Shoe Size Conversion Chart: EU to UK to US | SizeChart",
    description:
      "Convert adult shoe sizes between EU, UK and US with this quick reference chart. Indicative only — always check the brand's own sizing.",
    hubLabel: "Shoe sizes (adult)",
  },
  "footwear-kids": {
    slug: "kids-shoe-size-conversion-chart",
    h1: "Kids' shoe size conversion chart (EU / UK / US)",
    intro:
      "Convert kids' shoe sizes between the EU, UK and US size systems. EU and UK track each other closely across the whole kids' range — US sizing is different: it splits across toddler, little-kid and big-kid scales that don't map cleanly onto EU/UK, so treat the US column as a rough starting point only.",
    title: "Kids' Shoe Size Conversion Chart: EU to UK to US | SizeChart",
    description:
      "Convert kids' shoe sizes between EU and UK with this quick reference chart. US kids sizes are shown too, but are approximate — always check the brand's own sizing.",
    hubLabel: "Shoe sizes (kids)",
  },
};

// A size system "column" is unreliable if every pair connecting it to any
// other system in the table is flagged `reliable: false` — i.e. there is no
// reliable path from this system to any other system in the table. That
// column's values are still shown (per the contract's "data kept for
// reference" convention) but must be visibly caveated rather than presented
// as equivalent to the reliable columns.
export function unreliableSystems(table: ISizeTypeConversionTable): Set<string> {
  const unreliable = new Set<string>();
  for (const system of table.systems) {
    const relatedPairs = table.pairs.filter(
      (p) => p.from === system || p.to === system,
    );
    const hasReliablePair = relatedPairs.some((p) => p.reliable);
    if (relatedPairs.length > 0 && !hasReliablePair) {
      unreliable.add(system);
    }
  }
  return unreliable;
}
