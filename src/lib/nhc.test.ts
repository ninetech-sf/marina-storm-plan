import { expect, it } from "vitest";
import { activeStorms } from "./nhc";

const storm = { id: "al062023", name: "Gert", classification: "TS", publicAdvisory: { url: "https://www.nhc.noaa.gov/text/x.shtml" } };

it("reads name, kind and advisory", () => {
  expect(activeStorms({ activeStorms: [storm] })).toEqual([{ id: "al062023", name: "Gert", kind: "TS", advisory: "https://www.nhc.noaa.gov/text/x.shtml" }]);
});

it.each([
  ["no storms", { activeStorms: [] }], ["another shape", { storms: 1 }], ["nothing", null],
  ["a storm without a name", { activeStorms: [{ id: "x" }] }],
])("answers an empty list for %s", (_, feed) => expect(activeStorms(feed)).toEqual([]));

it("drops links that do not go to the hurricane center", () => {
  for (const url of ["javascript:alert(1)", "https://evil.example/nhc.noaa.gov", 5]) {
    expect(activeStorms({ activeStorms: [{ ...storm, publicAdvisory: { url } }] })[0].advisory).toBeNull();
  }
});
