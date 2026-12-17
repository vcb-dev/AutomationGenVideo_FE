/** Trần cột giá Decimal(14,2) ở BE. */
export const PRICE_MAX = 999_999_999_999;

/** Lỗi danh sách serial lúc nhập kho; null là hợp lệ. Một serial cho nhiều máy là serial gốc, BE tự thêm đuôi -01, -02. */
export function intakeSerialProblem(serials: string[], quantity: number): string | null {
  const seen = new Set<string>();
  const duplicated = serials.find((s) => {
    const key = s.toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
  if (duplicated) return `Serial ${duplicated} bị trùng trong danh sách`;
  if (serials.length > 1 && serials.length !== quantity) {
    return `Có ${serials.length} serial nhưng số lượng là ${quantity}`;
  }
  return null;
}
