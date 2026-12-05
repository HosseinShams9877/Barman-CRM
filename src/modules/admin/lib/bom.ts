export function formulaUnits(materialUnit: string): string[] {
  if (materialUnit === "کیلو" || materialUnit === "کیلوگرم") return [materialUnit, "گرم"];
  if (materialUnit === "گرم") return [materialUnit, "کیلوگرم"];
  return [materialUnit];
}

export function formulaInputQuantity(value: string): number {
  const trimmed = value.trim();
  return /^\d+(?:\.\d{1,6})?$/.test(trimmed) ? Number(trimmed) : NaN;
}

export function quantityInMaterialUnit(quantity: number, inputUnit: string, materialUnit: string): number {
  const converted = inputUnit === materialUnit ? quantity : inputUnit === "گرم" ? quantity / 1000 : quantity * 1000;
  return Math.round(converted * 1_000_000) / 1_000_000;
}
