import { describe, expect, it } from "vitest";
import {
  collapseDuplicates,
  containment,
  DocumentSearchError,
  EMBED_MODEL,
  RELEVANCE_FLOOR,
  searchDocuments,
  shingles,
} from "./document-search.js";

/** A chunk with only the fields the pure helpers read. */
function chunk(id: string, text: string, score = 0.8) {
  return { chunkIndex: 0, id, score, source: `${id}.pdf`, text };
}

describe("EMBED_MODEL", () => {
  /**
   * The one value that must not drift. A different embedding model puts the
   * question in a different vector space from the corpus, and the failure is
   * silent: queries return confident nonsense rather than an error.
   */
  it("matches the model the corpus was ingested with", () => {
    expect(EMBED_MODEL).toBe("@cf/baai/bge-base-en-v1.5");
  });
});

describe("shingles", () => {
  it("produces overlapping four-word windows", () => {
    expect([...shingles("one two three four five")]).toEqual([
      "one two three four",
      "two three four five",
    ]);
  });

  it("splits on whitespace rather than on the letter s", () => {
    // Guards a real bug: a mangled regex once split on "s", which produced
    // plausible-looking but meaningless shingles and broke deduplication
    // without failing anything.
    expect([...shingles("sets pass moss less")]).toEqual(["sets pass moss less"]);
  });

  it("ignores punctuation and case", () => {
    expect(shingles("One, TWO! three; four")).toEqual(shingles("one two three four"));
  });

  it("returns nothing for text shorter than one window", () => {
    expect(shingles("one two three").size).toBe(0);
    expect(shingles("").size).toBe(0);
  });
});

describe("containment", () => {
  it("reports the fraction of the smaller set found in the larger", () => {
    const small = new Set(["a", "b"]);
    const large = new Set(["a", "b", "c", "d"]);
    expect(containment(small, large)).toBe(1);
  });

  it("is symmetric", () => {
    const a = new Set(["a", "b", "c"]);
    const b = new Set(["b", "c", "d", "e"]);
    expect(containment(a, b)).toBe(containment(b, a));
  });

  it("is zero when either side is empty", () => {
    expect(containment(new Set(), new Set(["a"]))).toBe(0);
    expect(containment(new Set(["a"]), new Set())).toBe(0);
  });

  /**
   * The reason containment is used instead of Jaccard. These two strings share
   * most of their content but are offset, exactly like the same guidance page
   * chunked at different boundaries in two different papers.
   */
  it("scores offset near-duplicates higher than Jaccard would", () => {
    const words = Array.from({ length: 40 }, (_, i) => `word${i}`);
    const first = shingles(words.slice(0, 30).join(" "));
    const second = shingles(words.slice(10, 40).join(" "));

    const shared = [...first].filter((s) => second.has(s)).length;
    const jaccard = shared / (first.size + second.size - shared);

    expect(containment(first, second)).toBeGreaterThan(jaccard);
  });
});

describe("collapseDuplicates", () => {
  const guidance =
    "A marks accuracy marks can only be awarded if the relevant method marks have been earned " +
    "B marks are unconditional accuracy marks independent of M marks marks should not be subdivided";

  it("keeps the first of several near-identical passages", () => {
    const words = guidance.split(" ");
    const { kept, dropped } = collapseDuplicates(
      [
        chunk("a", guidance),
        chunk("b", words.slice(3).join(" ")),
        chunk("c", words.slice(5).join(" ")),
      ],
      5,
    );

    expect(kept).toHaveLength(1);
    expect(kept[0].id).toBe("a");
    expect(dropped).toBe(2);
  });

  it("keeps genuinely different passages", () => {
    const { kept, dropped } = collapseDuplicates(
      [
        chunk("a", "the derivative of a product uses the product rule and needs both factors"),
        chunk("b", "prime factorisation by trial division finds every prime below the square root"),
      ],
      5,
    );

    expect(kept.map((k) => k.id)).toEqual(["a", "b"]);
    expect(dropped).toBe(0);
  });

  it("does not collapse adjacent chunks that merely overlap a little", () => {
    // The chunker emits overlapping chunks by design, so neighbours from one
    // document share some text. They must survive.
    const words = Array.from({ length: 200 }, (_, i) => `token${i}`);
    const { kept } = collapseDuplicates(
      [
        chunk("first", words.slice(0, 100).join(" ")),
        chunk("second", words.slice(90, 190).join(" ")),
      ],
      5,
    );

    expect(kept).toHaveLength(2);
  });

  it("counts only duplicates that would have been shown", () => {
    // Two distinct passages fill a limit of 2, so the duplicate behind them was
    // never going to be returned and must not be reported as collapsed.
    const { kept, dropped } = collapseDuplicates(
      [
        chunk("a", "alpha beta gamma delta epsilon zeta eta theta iota kappa"),
        chunk("b", "one two three four five six seven eight nine ten eleven"),
        chunk("c", "alpha beta gamma delta epsilon zeta eta theta iota kappa"),
      ],
      2,
    );

    expect(kept.slice(0, 2).map((k) => k.id)).toEqual(["a", "b"]);
    expect(dropped).toBe(0);
  });

  it("handles an empty match list", () => {
    expect(collapseDuplicates([], 5)).toEqual({ dropped: 0, kept: [] });
  });
});

describe("RELEVANCE_FLOOR", () => {
  /**
   * Measured on this corpus rather than chosen: off-topic questions top out
   * around 0.4874 and relevant hits start around 0.72, so the floor has to sit
   * between those two observations.
   */
  it("sits between the measured off-topic ceiling and the relevant floor", () => {
    expect(RELEVANCE_FLOOR).toBeGreaterThan(0.4874);
    expect(RELEVANCE_FLOOR).toBeLessThan(0.72);
  });
});

describe("searchDocuments", () => {
  it("rejects an empty question before touching the network", async () => {
    await expect(searchDocuments({ question: "   ", topK: 5 })).rejects.toThrow(
      DocumentSearchError,
    );
  });
});
