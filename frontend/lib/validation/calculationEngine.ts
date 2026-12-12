import Decimal from "decimal.js";
export function validateEmissionInput(input: {
  consumption: number | string;
  unit: string;
  facility: string;
  reportingPeriod: string;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  try {
    const amount=new Decimal(input.consumption);
    if (!amount.isFinite() || amount.lte(0) || amount.gt('999999999999') || amount.decimalPlaces()>8) errors.consumption='Enter a positive decimal with up to 12 integer digits and 8 decimal places.';
  } catch { errors.consumption='Please enter a valid positive consumption amount.'; }

  if (!input.unit || input.unit.trim().length === 0) {
    errors.unit = "Measurement unit is required.";
  }

  if (!input.facility || input.facility.trim().length === 0) {
    errors.facility = "Facility / Location name is required.";
  }

  if (!input.reportingPeriod || input.reportingPeriod.trim().length === 0) {
    errors.reportingPeriod = "Reporting period is required.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
