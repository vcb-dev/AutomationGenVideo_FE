export interface LineAvailabilityState {
  modelId: string;
  checking: boolean;
  availability: { enough: boolean } | null;
}

/** Chỉ gửi được khi mọi dòng đã chọn model đều đã kiểm xong và đủ máy. */
export function allLinesHaveEnough(lines: LineAvailabilityState[]): boolean {
  const filled = lines.filter((l) => l.modelId);
  return filled.length > 0 && filled.every((l) => !l.checking && l.availability?.enough === true);
}
