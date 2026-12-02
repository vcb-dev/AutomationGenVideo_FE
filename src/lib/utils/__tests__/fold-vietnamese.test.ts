import { foldVietnamese, matchesFoldedSearch } from '../fold-vietnamese';

describe('foldVietnamese / matchesFoldedSearch — tìm không dấu', () => {
  it('bỏ dấu, đ → d và hạ chữ thường', () => {
    expect(foldVietnamese('Đổi Phiếu Máy Quay')).toBe('doi phieu may quay');
  });

  it('gõ không dấu vẫn khớp trường có dấu, và ngược lại', () => {
    expect(matchesFoldedSearch('doi phieu', ['REQ-1', 'Quay đổi phiếu'])).toBe(true);
    expect(matchesFoldedSearch('đổi phiếu', ['doi phieu studio'])).toBe(true);
    expect(matchesFoldedSearch('sony', ['Canon', null, undefined])).toBe(false);
  });

  it('gõ thừa dấu cách giữa các chữ vẫn khớp', () => {
    expect(matchesFoldedSearch('Đà  Nẵng', ['Quay phóng sự Đà Nẵng'])).toBe(true);
  });

  it('chuỗi tìm rỗng khớp mọi dòng', () => {
    expect(matchesFoldedSearch('   ', ['x'])).toBe(true);
  });
});
