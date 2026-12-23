import { describe, expect, it } from "vitest";
import { sameSearch, sameUrlQuery, tableSpelling } from "./same-query";

const byBrowser = (search: string) => new URLSearchParams(search).toString();

describe("sameSearch", () => {
  it("sees through the spelling of an address", () => {
    const search = "?$search=Item+1%2B2&tab&$sort=-name&total>=5";
    expect(sameSearch(search, `?${byBrowser(search)}`)).toBe(true);
    expect(sameSearch("?a=1&b=2", "?b=2&a=1")).toBe(true);
    expect(sameSearch("", "?")).toBe(true);
  });

  it("tells other content", () => {
    expect(sameSearch("?$search=a+b", "?$search=a%2Bb")).toBe(false);
    expect(sameSearch("?a=1", "?a=1&a=1")).toBe(false);
  });
});

describe("sameUrlQuery", () => {
  const query = "status='a b'&total>=5&$search=Item 123&$snapshot";

  it("sees through `URLSearchParams` and percent-encoding", () => {
    expect(sameUrlQuery(byBrowser(query), query)).toBe(true);
    expect(sameUrlQuery(encodeURI(query), query)).toBe(true);
  });

  it("knows a plus from a space", () => {
    expect(sameUrlQuery("$search=a+b&$snapshot", "$search=a b&$snapshot")).toBe(false);
    expect(sameUrlQuery("%24search=a%2Bb&%24snapshot=", "$search=a+b&$snapshot")).toBe(true);
  });

  it("does not take a group apart", () => {
    expect(sameUrlQuery("(a=1&b=2)^c=3", "c=3^(a=1&b=2)")).toBe(false);
  });
});

it("tableSpelling: a `+` of `URLSearchParams` is a space, one of the table a plus", () => {
  expect(tableSpelling("%24search=Item+1%2B2")).toBe("%24search=Item%201%2B2");
  expect(tableSpelling("$search=a+b")).toBe("$search=a+b");
  expect(tableSpelling("name=a+b")).toBe("name=a+b");
});
