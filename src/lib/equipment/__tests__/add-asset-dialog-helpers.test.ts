import {
  formatCategoryName,
  suggestCode,
  findExistingModel,
  generateSerialNumber,
  resolveCachedCreated,
  intakeStatusHint,
} from '@/components/equipment/AddAssetDialog';
import { createCategory, createModel, createAsset } from '@/lib/equipment/api';
import { apiClient } from '@/lib/api-client';

jest.mock('@/lib/api-client');

describe('AddAssetDialog Helpers & API flows', () => {
  describe('generateSerialNumber', () => {
    it('sinh mã serial chuẩn định dạng SN-[PREFIX]-[SUFFIX] cho 1 máy', () => {
      const sn = generateSerialNumber('TRP', 1);
      expect(sn).toMatch(/^SN-TRP-[0-9]{4}[A-Z0-9]{4}$/);
    });

    it('sinh danh sách n mã serial phân tách bằng xuống dòng cho số lượng > 1', () => {
      const sns = generateSerialNumber('CAM', 3).split('\n');
      expect(sns).toHaveLength(3);
      expect(sns[0]).toMatch(/^SN-CAM-[0-9]{4}[A-Z0-9]{4}-01$/);
      expect(sns[1]).toMatch(/^SN-CAM-[0-9]{4}[A-Z0-9]{4}-02$/);
      expect(sns[2]).toMatch(/^SN-CAM-[0-9]{4}[A-Z0-9]{4}-03$/);
    });

    it('fallback tiền tố EQP nếu không truyền prefix', () => {
      const sn = generateSerialNumber('', 1);
      expect(sn).toMatch(/^SN-EQP-/);
    });
  });

  describe('formatCategoryName', () => {
    it('should format known category codes into friendly Vietnamese labels', () => {
      expect(formatCategoryName({ id: '1', code: 'CAM', name: 'Camera', buffer_minutes: 120 })).toBe('Máy ảnh (Camera)');
      expect(formatCategoryName({ id: '2', code: 'LEN', name: 'Lens', buffer_minutes: 120 })).toBe('Ống kính (Lens)');
      expect(formatCategoryName({ id: '3', code: 'LIG', name: 'Lighting', buffer_minutes: 60 })).toBe('Đèn Flash & Ánh sáng (Lighting)');
      expect(formatCategoryName({ id: '4', code: 'AUD', name: 'Audio', buffer_minutes: 60 })).toBe('Microphone & Âm thanh (Audio)');
      expect(formatCategoryName({ id: '5', code: 'GIM', name: 'Gimbal', buffer_minutes: 60 })).toBe('Gimbal & Chống rung');
      expect(formatCategoryName({ id: '6', code: 'TRP', name: 'Tripod', buffer_minutes: 0 })).toBe('Chân máy (Tripod)');
    });

    it('should fallback to name (code) for custom categories', () => {
      expect(formatCategoryName({ id: '7', code: 'FLY', name: 'Flycam / Drone', buffer_minutes: 60 })).toBe('Flycam / Drone (FLY)');
    });
  });

  describe('suggestCode', () => {
    it('should suggest clean uppercase prefix code from category name', () => {
      expect(suggestCode('Flycam')).toBe('FLYC');
      expect(suggestCode('Đèn Flash')).toBe('DENF');
      expect(suggestCode('Thẻ nhớ SD')).toBe('THEN');
      expect(suggestCode('Pin & Sạc')).toBe('PINS');
      expect(suggestCode('')).toBe('EQP');
    });
  });

  describe('findExistingModel', () => {
    const mockModels: any[] = [
      { id: 'm1', name: 'Sony A7 IV', category: { id: 'cat-cam' } },
      { id: 'm2', name: '1234', category: { id: 'cat-cam' } },
      { id: 'm3', name: 'Canon R6', category: { id: 'cat-cam-2' } },
    ];

    it('should find existing model case-insensitively and trimmed', () => {
      expect(findExistingModel(mockModels, 'cat-cam', '  1234  ')?.id).toBe('m2');
      expect(findExistingModel(mockModels, 'cat-cam', 'sony a7 iv')?.id).toBe('m1');
    });

    it('should respect categoryId', () => {
      expect(findExistingModel(mockModels, 'cat-other', '1234')).toBeUndefined();
    });

    it('should return undefined when name is empty or not matched', () => {
      expect(findExistingModel(mockModels, 'cat-cam', '')).toBeUndefined();
      expect(findExistingModel(mockModels, 'cat-cam', 'Nikon Z8')).toBeUndefined();
    });
  });

  describe('Complete Equipment Creation API Chain', () => {
    it('should successfully chain createCategory -> createModel -> createAsset', async () => {
      // 1. Create Category
      (apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: { id: 'cat_fly_1', code: 'FLY', name: 'Flycam / Drone', buffer_minutes: 60 },
      });
      const cat = await createCategory({ name: 'Flycam / Drone', code: 'FLY', bufferMinutes: 60 });
      expect(cat.id).toBe('cat_fly_1');

      // 2. Create Model
      (apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: { id: 'mod_dji_1', name: 'DJI Mini 4 Pro', categoryId: 'cat_fly_1' },
      });
      const model = await createModel({
        categoryId: cat.id,
        name: 'DJI Mini 4 Pro',
        manufacturer: 'DJI',
        referencePrice: 25000000,
        accessories: ['Pin', 'Sạc', 'Cánh quạt', 'Điều khiển'],
      });
      expect(model.id).toBe('mod_dji_1');

      // 3. Create Asset
      (apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: { id: 'asset_fly_001', asset_code: 'FLY-001', serial_number: 'DJI-998822' },
      });
      const asset = await createAsset({
        modelId: model.id,
        serialNumber: 'DJI-998822',
        condition: 'GOOD',
        intakeNote: 'Hàng mới 100%',
      });
      expect(asset.asset_code).toBe('FLY-001');
    });
  });

  describe('resolveCachedCreated & intakeStatusHint', () => {
    it('chỉ tái sử dụng danh mục/model đã tạo nếu tên và khoá nhận diện không đổi', () => {
      const cached = { key: 'cat-1::sony fx3', data: { id: 'mod-fx3' } };
      expect(resolveCachedCreated(cached, 'cat-1::sony fx3')).toEqual({ id: 'mod-fx3' });
      expect(resolveCachedCreated(cached, 'cat-1::sony fx30')).toBeUndefined();
      expect(resolveCachedCreated(undefined, 'cat-1::sony fx3')).toBeUndefined();
    });

    it('hiển thị đúng gợi ý trạng thái sau khi nhập kho theo tình trạng vật lý đã chọn', () => {
      expect(intakeStatusHint('GOOD')).toContain('Sẵn sàng');
      expect(intakeStatusHint('NEEDS_CHECK')).toContain('Chờ kiểm tra');
      expect(intakeStatusHint('BROKEN')).toContain('Chờ kiểm tra');
    });
  });
});
