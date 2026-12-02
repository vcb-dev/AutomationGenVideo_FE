import {
  INCIDENT_RESOLUTION_OPTIONS,
  buildIncidentResolutionPayload,
  incidentResolutionRequiresNote,
  validateIncidentResolution,
} from '../incident-resolution';

describe('incident-resolution — Xử lý & đóng sự cố thiết bị', () => {
  it('có đủ 3 mức chuyển trạng thái sự cố bằng tiếng Việt', () => {
    expect(INCIDENT_RESOLUTION_OPTIONS).toEqual([
      { value: 'UNDER_REVIEW', label: 'Đang xem xét' },
      { value: 'RESOLVED', label: 'Đã xử lý' },
      { value: 'WRITTEN_OFF', label: 'Cho qua' },
    ]);
  });

  it('chỉ cho phép để trống ghi chú khi chuyển sang Đang xem xét; đóng sự cố bắt buộc ghi cách xử lý', () => {
    expect(incidentResolutionRequiresNote('UNDER_REVIEW')).toBe(false);
    expect(incidentResolutionRequiresNote('RESOLVED')).toBe(true);
    expect(incidentResolutionRequiresNote('WRITTEN_OFF')).toBe(true);

    expect(validateIncidentResolution('UNDER_REVIEW', '   ')).toBeNull();
    expect(validateIncidentResolution('RESOLVED', '   ')).toMatch(/cách xử lý/);
    expect(validateIncidentResolution('WRITTEN_OFF', '')).toMatch(/cách xử lý/);
    expect(validateIncidentResolution('RESOLVED', 'Đã thay ngàm mới tại hãng')).toBeNull();
  });

  it('chuẩn hoá payload cắt khoảng trắng và lược bỏ note rỗng', () => {
    expect(buildIncidentResolutionPayload('UNDER_REVIEW', '   ')).toEqual({
      status: 'UNDER_REVIEW',
    });
    expect(buildIncidentResolutionPayload('RESOLVED', '  Đã thu hồi đủ cáp sạc  ')).toEqual({
      status: 'RESOLVED',
      note: 'Đã thu hồi đủ cáp sạc',
    });
  });
});
