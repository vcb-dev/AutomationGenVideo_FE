import { allLinesHaveEnough, LineAvailabilityState, rangeProblem } from '../submit-readiness';

const line = (over: Partial<LineAvailabilityState> = {}): LineAvailabilityState => ({
  modelId: 'm1',
  checking: false,
  availability: { enough: true },
  ...over,
});

describe('allLinesHaveEnough', () => {
  it('true when every chosen line has enough units', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: 'm2' })])).toBe(true);
  });

  it('false when one line is short', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: 'm2', availability: { enough: false } })])).toBe(false);
  });

  it('false while a line is still being checked', () => {
    expect(allLinesHaveEnough([line({ checking: true })])).toBe(false);
  });

  it('false when availability has not been fetched', () => {
    expect(allLinesHaveEnough([line({ availability: null })])).toBe(false);
  });

  it('ignores empty lines but needs at least one chosen line', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: '', availability: null })])).toBe(true);
    expect(allLinesHaveEnough([line({ modelId: '', availability: null })])).toBe(false);
  });
});

describe('rangeProblem', () => {
  const NOW = new Date('2026-11-30T03:00:00Z');
  it('nothing to say until both times are picked', () => {
    expect(rangeProblem('', '2026-12-01T10:00', NOW)).toBeNull();
  });
  it('return before pickup', () => {
    expect(rangeProblem('2026-12-02T10:00', '2026-12-01T10:00', NOW)).toMatch(/sau thời điểm nhận/);
  });
  it('a range that already ended', () => {
    expect(rangeProblem('2026-10-01T08:00', '2026-10-02T08:00', NOW)).toMatch(/đã qua/);
  });
  it('a future range is fine', () => {
    expect(rangeProblem('2026-12-01T08:00', '2026-12-02T08:00', NOW)).toBeNull();
  });
});
