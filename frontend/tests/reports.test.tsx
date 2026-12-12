import React from "react";
import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ReportsPage from "../app/(dashboard)/reports/page";

vi.mock("@/components/layout/Header", () => ({ Header: () => null }));
vi.mock("@/lib/auth/AuthSessionProvider", () => ({
  useAuthSession: () => ({ user: { role: "COMPANY_USER" }, companies: [] }),
}));
vi.mock("@/lib/api/reports", () => ({
  reportsApi: {
    getEmissionsReport: async () => ({
      companyId: "company-a",
      period: { label: "All recorded periods" },
      totalCo2e: 116.4100006,
      recordCount: 87,
      breakdown: [{ category: "Purchased Electricity", co2e: 50.9516406 }],
    }),
  },
}));

it("formats both report totals and category measurements like the dashboard", async () => {
  render(<ReportsPage />);
  expect(await screen.findByText("116.41 tCO₂e")).toBeVisible();
  expect(screen.getByText("50.95 tCO₂e")).toBeVisible();
});
