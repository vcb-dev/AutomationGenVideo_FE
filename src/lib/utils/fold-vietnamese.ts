/** Bỏ dấu tiếng Việt và hạ chữ thường để so khớp: gõ "may quay" vẫn ra "Máy quay". */
export function foldVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Có ít nhất một trường chứa chuỗi tìm (không phân biệt dấu, hoa thường); chuỗi rỗng khớp mọi thứ. */
export function matchesFoldedSearch(query: string, fields: (string | null | undefined)[]): boolean {
  const q = foldVietnamese(query.trim());
  if (!q) return true;
  return fields.some((field) => !!field && foldVietnamese(field).includes(q));
}
