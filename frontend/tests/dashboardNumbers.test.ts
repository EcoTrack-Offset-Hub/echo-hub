import { expect, it } from "vitest";
import { dashboardNumber } from "../lib/dashboardNumbers";

it("rounds dashboard readings without hiding small emissions", () => {
  expect(dashboardNumber("12.35000060000")).toBe("12.35");
  expect(dashboardNumber(7.2499988)).toBe("7.25");
  expect(dashboardNumber(19.5999994)).toBe("19.6");
  expect(dashboardNumber(0.0000031)).toBe("0.0000031");
  expect(dashboardNumber(0)).toBe("0");
});
