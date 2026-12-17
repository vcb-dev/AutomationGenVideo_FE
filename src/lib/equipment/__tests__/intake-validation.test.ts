import { intakeSerialProblem } from '../intake-validation';

describe('intakeSerialProblem', () => {
  it('serial khớp số lượng hoặc chỉ một serial gốc thì hợp lệ', () => {
    expect(intakeSerialProblem(['A1', 'A2'], 2)).toBeNull();
    expect(intakeSerialProblem(['GOC'], 5)).toBeNull();
    expect(intakeSerialProblem([], 3)).toBeNull();
  });

  it('nhiều serial mà khác số lượng thì báo, không để BE tạo dư máy', () => {
    expect(intakeSerialProblem(['A1', 'A2', 'A3', 'A4'], 2)).toBe('Có 4 serial nhưng số lượng là 2');
  });

  it('serial trùng trong lô (không phân biệt hoa thường) thì báo', () => {
    expect(intakeSerialProblem(['A1', 'a1', 'A3'], 3)).toBe('Serial a1 bị trùng trong danh sách');
  });
});
