// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PeriodStats, parsePeriodCounts } from "./period-stats";

afterEach(cleanup);

describe("period stats", () => {
  it("shows today, this month, this year and all time, with the scope of the counts", () => {
    render(<PeriodStats title="New customers" counts={{ today: 3, thisMonth: 1204, thisYear: 9876, allTime: 15000 }} scope="active only" />);
    const strip = screen.getByRole("region", { name: "New customers, active only" });
    const read = (label: string) => within(strip).getByText(label).nextElementSibling?.textContent;
    expect(read("Today")).toBe("3");
    expect(read("This month")).toBe("1,204");
    expect(read("This year")).toBe("9,876");
    expect(read("All time")).toBe("15,000");
    expect(within(strip).getByText("active only")).toBeTruthy();
  });

  it("shows dashes rather than zeros when the counts could not be loaded", () => {
    render(<PeriodStats title="New customers" counts={null} scope="All customers" />);
    expect(screen.getAllByText("—")).toHaveLength(4);
  });

  it("reads the API payload strictly", () => {
    expect(parsePeriodCounts({ today: 1, thisMonth: 2, thisYear: 3, allTime: 4 })).toEqual({ today: 1, thisMonth: 2, thisYear: 3, allTime: 4 });
    expect(parsePeriodCounts({ today: 1, thisMonth: "2", thisYear: 3, allTime: 4 })).toBeNull();
    expect(parsePeriodCounts({ today: 1 })).toBeNull();
    expect(parsePeriodCounts(null)).toBeNull();
  });
});
