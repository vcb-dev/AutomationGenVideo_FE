import { allLinesHaveEnough, LineAvailabilityState } from '../submit-readiness';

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
