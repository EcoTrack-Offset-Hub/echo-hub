import { CalculationResult, EmissionCalculationInput, EmissionRecord } from "@/types";
import { apiClient } from "./client";

export interface EmissionsResponseData {
  records: EmissionRecord[];
  total: number;
  summary: {
    totalEmissions: string;
    totalUnit: string;
    trend: string;
    scopes: {
      scope1: { value: string; pct: number };
      scope2: { value: string; pct: number };
      scope3: { value: string; pct: number };
    };
  };
}

export interface EmissionCreateResult {
  record: EmissionRecord;
  calculation: CalculationResult;
  totalRecords: number;
}

export interface EmissionsHistory { range:string; series:{ period:string; month:string; shortMonth:string; emissions:number; emissionsExact:string; hasData:boolean; recordCount:number }[]; hasEnoughData:boolean; emptyMessage:string }
export const emissionsApi = {
  async getHistory(filters:Record<string,string>, signal?:AbortSignal):Promise<EmissionsHistory> { return apiClient(`/api/emissions/history?${new URLSearchParams(filters)}`,{signal}); },
  /**
   * GET /api/emissions
   * Retrieves emissions records and summary KPIs
   */
  async getEmissions(filters?: {
    fromMonth?:string;
    toMonth?:string;
    facility?:string;
    record?: string;
    month?: string;
    quality?: string;
    scope?: string;
    category?: string;
    search?: string;
    companyId?: string;
  }): Promise<EmissionsResponseData> {
    const params = new URLSearchParams();
    for (const key of ["fromMonth","toMonth","facility"] as const) if(filters?.[key]) params.set(key,filters[key]);
    if(filters?.record)params.set("record",filters.record);
    if(filters?.month)params.set("month",filters.month);
    if(filters?.quality)params.set("quality",filters.quality);
    if (filters?.scope && filters.scope !== "All Scopes") params.set("scope", filters.scope);
    if (filters?.category && filters.category !== "All Categories") params.set("category", filters.category);
    if (filters?.search) params.set("search", filters.search);
    if (filters?.companyId) params.set("companyId", filters.companyId);

    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient<EmissionsResponseData>(`/api/emissions${query}`);
  },

  /**
   * Alias for backward compatibility
   */
  async getRecords(): Promise<EmissionRecord[]> {
    const data = await this.getEmissions();
    return data.records;
  },

  /**
   * POST /api/emissions/calculate
   * Server calculates transparent GHG Protocol carbon conversion
   * Note: The backend is the single source of truth for carbon calculations.
   */
  async calculate(input: EmissionCalculationInput): Promise<CalculationResult> {
    return apiClient<CalculationResult>("/api/emissions/calculate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  /**
   * POST /api/emissions
   * Saves emission activity into the backend database ledger
   */
  async createRecord(
    inputOrCalculation: EmissionCalculationInput | CalculationResult,
    companyId?: string
  ): Promise<EmissionCreateResult> {
    return apiClient<EmissionCreateResult>("/api/emissions", {
      method: "POST",
      body: JSON.stringify(companyId ? { ...inputOrCalculation, companyId } : inputOrCalculation),
    });
  },

  /**
   * PUT /api/emissions/:id
   * Recalculates and updates an existing emission record in the database
   */
  async updateRecord(
    id: string,
    input: EmissionCalculationInput | CalculationResult
  ): Promise<{ record: EmissionRecord; calculation: CalculationResult }> {
    return apiClient<{ record: EmissionRecord; calculation: CalculationResult }>(`/api/emissions/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  /**
   * DELETE /api/emissions/:id
   * Deletes an emissions record permanently from the database
   */
  async deleteRecord(id: string): Promise<{ success: boolean; message: string }> {
    return apiClient<{ success: boolean; message: string }>(`/api/emissions/${id}`, {
      method: "DELETE",
    });
  },

  /**
   * Backward-compatible addRecord helper
   */
  async addRecord(calc: CalculationResult): Promise<EmissionRecord> {
    const result = await this.createRecord(calc);
    return result.record;
  },
};

// Also export as emissionsService for compatibility
export const emissionsService = emissionsApi;
