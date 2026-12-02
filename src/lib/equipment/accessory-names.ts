/** Tách ô nhập phụ kiện (phẩy, chấm phẩy hoặc xuống dòng) thành danh sách tên sạch. */
export function splitAccessoryNames(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
