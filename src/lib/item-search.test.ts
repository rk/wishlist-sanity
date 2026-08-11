import { assertEquals } from "@std/assert";
import {
  buildItemSearchMatcher,
  itemMatchesQuery,
  parseItemQuery,
} from "./item-search.ts";

const sampleItem = {
  title: "Ceramic tea mug",
  description: "A lovely handmade gift",
  notes: "Kitchen wishlist",
  price: 30,
};

Deno.test("parseItemQuery returns empty structure for blank query", () => {
  assertEquals(parseItemQuery("   "), {
    textQuery: "",
    excludeTerms: [],
    tiers: [],
  });
});

Deno.test("parseItemQuery extracts tier tokens and NOT clauses", () => {
  assertEquals(parseItemQuery("tier:$$ tea things NOT mug NOT ceramic"), {
    textQuery: "tea things",
    excludeTerms: ["mug", "ceramic"],
    tiers: ["$$"],
  });
});

Deno.test("parseItemQuery supports multiple tier filters", () => {
  assertEquals(parseItemQuery("tier:$$ tier:$$$"), {
    textQuery: "",
    excludeTerms: [],
    tiers: ["$$", "$$$"],
  });
});

Deno.test("parseItemQuery supports unpriced tier", () => {
  assertEquals(parseItemQuery("tier:unpriced"), {
    textQuery: "",
    excludeTerms: [],
    tiers: ["unpriced"],
  });
});

Deno.test("buildItemSearchMatcher matches all items for empty query", () => {
  const match = buildItemSearchMatcher("   ");
  assertEquals(match("Anything"), true);
});

Deno.test("buildItemSearchMatcher matches substring and fuzzy titles", () => {
  const match = buildItemSearchMatcher("mug");
  assertEquals(match("Ceramic mug"), true);
  assertEquals(match("Coffee Mug Set"), true);

  const fuzzy = buildItemSearchMatcher("cmg");
  assertEquals(fuzzy("Ceramic mug"), true);
  assertEquals(fuzzy("Silver teapot"), false);
});

Deno.test("buildItemSearchMatcher handles unicode code points", () => {
  const match = buildItemSearchMatcher("🎁");
  assertEquals(match("Gift 🎁 wrap"), true);
});

Deno.test("buildItemSearchMatcher applies NOT on title text", () => {
  const match = buildItemSearchMatcher("tea NOT mug");
  assertEquals(match("Loose leaf tea"), true);
  assertEquals(match("Ceramic tea mug"), false);
});

Deno.test("itemMatchesQuery searches title, description, and notes", () => {
  assertEquals(itemMatchesQuery(sampleItem, "handmade"), true);
  assertEquals(itemMatchesQuery(sampleItem, "kitchen"), true);
  assertEquals(itemMatchesQuery({ title: "Teapot", description: null, notes: null, price: null }, "kitchen"), false);
});

Deno.test("itemMatchesQuery filters by price tier", () => {
  assertEquals(itemMatchesQuery(sampleItem, "tier:$$"), true);
  assertEquals(itemMatchesQuery(sampleItem, "tier:$$$"), false);
  assertEquals(itemMatchesQuery(sampleItem, "tier:$$ tier:$$$"), true);
});

Deno.test("itemMatchesQuery supports unpriced tier filter", () => {
  const unpriced = {
    title: "Mystery gift",
    description: null,
    notes: null,
    price: null,
  };
  assertEquals(itemMatchesQuery(unpriced, "tier:unpriced"), true);
  assertEquals(itemMatchesQuery(sampleItem, "tier:unpriced"), false);
});

Deno.test("itemMatchesQuery combines tier, text, and NOT filters", () => {
  assertEquals(itemMatchesQuery(sampleItem, "tier:$$ tea NOT mug"), false);
  assertEquals(itemMatchesQuery(sampleItem, "tier:$$ kitchen NOT teapot"), true);
});

Deno.test("itemMatchesQuery fuzzy-matches each word in text queries", () => {
  assertEquals(itemMatchesQuery(sampleItem, "tea"), true);
  assertEquals(itemMatchesQuery(sampleItem, "ceramic mug"), true);
  assertEquals(itemMatchesQuery(sampleItem, "tea basket"), false);
});

Deno.test("itemMatchesQuery supports OR between alternatives", () => {
  const diceItem = {
    title: "Metal Spinner Dice Set - Shop",
    description: null,
    notes: null,
    price: 10,
  };
  const rpgItem = {
    title: "DriveThruRPG $25 Gift Certificate/Account Deposit",
    description: null,
    notes: null,
    price: 25,
  };
  const mugItem = {
    title: "Ceramic tea mug",
    description: null,
    notes: null,
    price: 30,
  };

  assertEquals(itemMatchesQuery(diceItem, "dice OR rpg"), true);
  assertEquals(itemMatchesQuery(rpgItem, "dice or rpg"), true);
  assertEquals(itemMatchesQuery({ title: "Bear Dice - Unique Revolver Dice Set", description: null, notes: null, price: null }, "dice|rpg"), true);
  assertEquals(itemMatchesQuery(mugItem, "dice OR rpg"), false);
});

Deno.test("itemMatchesQuery ignores instructional noise from promote-style prompts", () => {
  const diceItem = {
    title: "Metal Spinner Dice Set - Shop",
    description: null,
    notes: null,
    price: 10,
  };
  const rpgItem = {
    title: "DriveThruRPG $25 Gift Certificate/Account Deposit",
    description: null,
    notes: null,
    price: 25,
  };
  const mugItem = {
    title: "Ceramic tea mug",
    description: null,
    notes: null,
    price: 30,
  };

  const query = "Promote all dice or RPG things to -5";
  assertEquals(itemMatchesQuery(diceItem, query), true);
  assertEquals(itemMatchesQuery(rpgItem, query), true);
  assertEquals(itemMatchesQuery(mugItem, query), false);
});

Deno.test("itemMatchesQuery does not fuzzy-match dice across unrelated titles", () => {
  const rpgItem = {
    title: "DriveThruRPG $25 Gift Certificate/Account Deposit",
    description: null,
    notes: null,
    price: 25,
  };
  assertEquals(itemMatchesQuery(rpgItem, "dice"), false);
  assertEquals(itemMatchesQuery(rpgItem, "rpg"), true);
});
