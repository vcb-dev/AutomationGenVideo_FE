'use client';

import type { ReactNode } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  ShieldCheck,
  RotateCcw,
  Check,
  X,
  UserCheck,
  Image as ImageIcon,
  PlusCircle,
} from 'lucide-react';

const TOC: { id: string; label: string }[] = [
  { id: 'tong-quan-mems', label: '1. Danh mục các trang trong Quản lý Thiết bị Media' },
  { id: 'trang-tong-quan', label: '2. Trang Bảng điều khiển & Chỉ số kho' },
  { id: 'trang-kho-thiet-bi', label: '3. Trang Danh sách kho & Thêm máy mới' },
  { id: 'buoc-1-tao-phieu', label: '4. Bước 1: Tạo phiếu mượn & Quét QR điện thoại' },
  { id: 'buoc-2-duyet-phieu', label: '5. Bước 2: Phê duyệt phiếu mượn' },
  { id: 'buoc-3-gan-serial', label: '6. Bước 3: Chuẩn bị & Gán số Serial máy' },
  { id: 'buoc-4-ban-giao', label: '7. Bước 4: Bàn giao & Chụp ảnh hiện trạng' },
  { id: 'buoc-5-hoan-tra', label: '8. Bước 5: Nhận trả & Kiểm tra sau trả' },
  { id: 'trang-nhat-ky', label: '9. Trang Nhật ký mượn, Xử lý sự cố & Mượn lại nhanh' },
  { id: 'kich-ban-thuc-te', label: '10. 💡 Kịch bản thực chiến (Cầm tay chỉ việc)' },
  { id: 'quy-tac-bao-quan', label: '11. 4 Quy tắc vàng bảo quản thiết bị Media' },
  { id: 'faq', label: '12. Câu hỏi thường gặp & Khắc phục sự cố' },
];

const STATUS_COLOR_CLASS: Record<string, string> = {
  slate: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
  blue: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  amber: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  green: 'bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20',
  red: 'bg-red-500/10 text-red-500 border-red-500/20',
};

function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${STATUS_COLOR_CLASS[color]}`}>
      {label}
    </span>
  );
}

function UIButton({ children, color = 'blue' }: { children: ReactNode; color?: 'blue' | 'green' | 'amber' | 'slate' | 'red' | 'purple' }) {
  const styles = {
    blue: 'bg-blue-600 text-white hover:bg-blue-700 border-blue-500 shadow-sm shadow-blue-500/20',
    green: 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-500 shadow-sm shadow-emerald-500/20',
    amber: 'bg-amber-600 text-white hover:bg-amber-700 border-amber-500 shadow-sm shadow-amber-500/20',
    slate: 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700',
    red: 'bg-red-600 text-white hover:bg-red-700 border-red-500',
    purple: 'bg-purple-600 text-white hover:bg-purple-700 border-purple-500',
  }[color];

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-default ${styles}`}>
      {children}
    </span>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-muted text-foreground border border-border">
      {children}
    </span>
  );
}

function ActionBox({ step, title, children }: { step: string; title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-xs">{step}</span>
        <h4 className="font-bold text-sm text-foreground">{title}</h4>
      </div>
      <div className="text-sm text-foreground/90 leading-relaxed pl-1">{children}</div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <h2 className="text-xl font-bold border-b border-border pb-2 text-foreground flex items-center gap-2">
        {title}
      </h2>
      <div className="space-y-4 text-sm leading-relaxed text-foreground/90">{children}</div>
    </section>
  );
}

export default function ThietBiMediaGuidePage() {
  return (
    <div className="-m-6 min-h-[calc(100vh-64px)] bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-6 md:px-8 py-8 flex gap-10">
        <aside className="hidden lg:block w-72 shrink-0">
          <div className="sticky top-6 space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-3 px-2">Cẩm nang toàn diện</p>
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block px-2 py-1.5 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors leading-snug"
              >
                {item.label}
              </a>
            ))}
          </div>
        </aside>

        <main className="flex-1 min-w-0 max-w-3xl space-y-12 pb-24">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 border border-blue-500/20">
              <Camera size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Cẩm nang Toàn diện: Quản lý Thiết bị Media</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Hướng dẫn chi tiết toàn bộ chức năng quản lý kho máy quay, ống kính, micro thu âm và quy trình mượn – trả chuẩn hoá.
              </p>
            </div>
          </div>

          <Section id="tong-quan-mems" title="1. Danh mục các trang trong Quản lý Thiết bị Media">
            <p>
              Phân hệ Quản lý Thiết bị Media gồm <strong>8 trang nghiệp vụ</strong>. Nhân viên dùng các trang 1–3 và
              Lịch sử &amp; Phiếu của tôi; các trang Duyệt, Chuẩn bị, Bàn giao, Nhận trả, Kiểm tra chỉ dành cho Leader/Manager
              team Media và Admin (quản lý kho).
            </p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-xs md:text-sm">
                <thead className="bg-muted text-muted-foreground uppercase text-[11px]">
                  <tr>
                    <th className="text-left px-3 py-2">Trang</th>
                    <th className="text-left px-3 py-2">Đường dẫn</th>
                    <th className="text-left px-3 py-2">Chức năng chính</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">1. Bảng điều khiển</td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/overview</td>
                    <td className="px-3 py-2 text-muted-foreground">Thống kê chỉ số máy sẵn sàng, đang mượn, bảo trì/hỏng và chờ kiểm tra theo danh mục.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">2. Danh sách kho</td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment</td>
                    <td className="px-3 py-2 text-muted-foreground">Tra cứu toàn bộ thiết bị, thêm máy mới, quản lý danh mục, model và vị trí tủ kho.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">3. Tạo phiếu mượn</td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/new-request</td>
                    <td className="px-3 py-2 text-muted-foreground">Đăng ký mượn theo khung giờ (hỗ trợ chọn nhanh ca quay & quét QR 1 lần trên điện thoại).</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">4. Duyệt phiếu <span className="font-normal text-amber-600">(chỉ quản lý kho)</span></td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/approvals</td>
                    <td className="px-3 py-2 text-muted-foreground">Leader Media / Admin xem xét chi tiết buổi quay, duyệt hoặc từ chối kèm lý do.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">5. Chuẩn bị & Gán serial <span className="font-normal text-amber-600">(chỉ quản lý kho)</span></td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/prepare</td>
                    <td className="px-3 py-2 text-muted-foreground">Chọn máy vật lý cụ thể (mã tài sản, số serial) gán vào phiếu đã duyệt.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">6. Bàn giao thiết bị <span className="font-normal text-amber-600">(chỉ quản lý kho)</span></td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/handover</td>
                    <td className="px-3 py-2 text-muted-foreground">Gán serial nhanh, đối chiếu phụ kiện, lưu ảnh hiện trạng và in biên bản bàn giao.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">7. Nhận trả thiết bị <span className="font-normal text-amber-600">(chỉ quản lý kho)</span></td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/returns</td>
                    <td className="px-3 py-2 text-muted-foreground">Đối chiếu ảnh lúc giao với lúc trả, kiểm đếm phụ kiện và ghi chú hiện trạng từng máy.</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-bold text-foreground">8. Kiểm tra thiết bị <span className="font-normal text-amber-600">(chỉ quản lý kho)</span></td>
                    <td className="px-3 py-2 font-mono text-blue-500">/dashboard/equipment/inspection</td>
                    <td className="px-3 py-2 text-muted-foreground">Kết luận cho máy mới nhập chưa đạt hoặc máy trả về có vấn đề (đưa về kệ / bảo trì / hỏng).</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="trang-tong-quan" title="2. Trang Bảng điều khiển & Chỉ số kho">
            <p>Truy cập tại <Tag>/dashboard/equipment/overview</Tag> — bấm vào từng thẻ để lọc đúng nhóm thiết bị tương ứng:</p>
            <div className="grid sm:grid-cols-4 gap-3 text-xs md:text-sm">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <p className="font-bold text-emerald-500">Sẵn sàng</p>
                <p className="text-xs text-muted-foreground mt-1">Thiết bị đang rảnh trong tủ kho, sẵn sàng xuất mượn ngay.</p>
              </div>
              <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                <p className="font-bold text-blue-500">Đang được mượn</p>
                <p className="text-xs text-muted-foreground mt-1">Thiết bị đã lập biên bản bàn giao cho đoàn quay.</p>
              </div>
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <p className="font-bold text-amber-500">Bảo trì hoặc hỏng</p>
                <p className="text-xs text-muted-foreground mt-1">Thiết bị đang vệ sinh cảm biến, gửi hãng sửa chữa hoặc hỏng.</p>
              </div>
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                <p className="font-bold text-red-500">Chờ kiểm tra</p>
                <p className="text-xs text-muted-foreground mt-1">Máy mới nhập hoặc vừa trả về có vấn đề, chờ kết luận ở bàn kiểm tra.</p>
              </div>
            </div>
          </Section>

          <Section id="trang-kho-thiet-bi" title="3. Trang Danh sách kho & Thêm máy mới">
            <ActionBox step="Dành cho Thủ kho / Quản trị" title="Thao tác nhập thiết bị vào kho">
              <ol className="list-decimal pl-5 space-y-1.5 text-xs md:text-sm">
                <li>Bấm nút <UIButton color="blue"><PlusCircle size={12} /> + Thêm thiết bị</UIButton> ở góc phải màn hình.</li>
                <li><strong>Chọn Danh mục & Model:</strong> Chọn dòng máy có sẵn hoặc tạo danh mục/model mới ngay trong hộp thoại.</li>
                <li><strong>Số lượng & Số Serial:</strong> Nhập số serial in trên thân máy hoặc bấm <strong>⚡ Tự tạo mã serial</strong> khi nhập nhiều chiếc cùng lúc.</li>
                <li><strong>Phụ kiện chuẩn & Phụ kiện không bắt buộc:</strong> Khai rõ phụ kiện bắt buộc (thiếu khi trả sẽ mở sự cố) và phụ kiện tuỳ chọn (như túi đựng, dây đeo).</li>
                <li><strong>Ảnh hồ sơ thiết bị:</strong> Tải ảnh thực tế lên làm ảnh đại diện (hệ thống tự động chuyển ảnh iPhone <code>.HEIC</code> sang <code>.JPG</code> chuẩn).</li>
              </ol>
            </ActionBox>
          </Section>

          <Section id="buoc-1-tao-phieu" title="4. Bước 1: Tạo phiếu mượn & Quét QR điện thoại">
            <p>Vào trang <Tag>/dashboard/equipment/new-request</Tag> — Người mượn thực hiện:</p>
            <div className="border border-border rounded-xl p-4 bg-card space-y-3 text-xs md:text-sm">
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                  <p className="font-bold text-foreground">1. Chọn nhanh ca quay 1 chạm:</p>
                  <p className="text-muted-foreground text-xs mt-0.5">Bấm các chip <strong>Ca sáng</strong>, <strong>Ca chiều</strong>, <strong>Từ giờ đến 18:00</strong> hoặc <strong>Cả ngày mai</strong> để tự điền giờ nhận – trả và kiểm tra tồn kho tức thì. Chip <strong>Từ giờ đến 18:00</strong> chỉ hiện trong giờ làm (08:00–17:30); chip tự cập nhật theo giờ hiện tại.</p>
                </div>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                  <p className="font-bold text-foreground flex items-center gap-1.5"><QrCode size={14} className="text-blue-500" /> 2. Quét mã QR dùng 1 lần để chụp ảnh bằng điện thoại:</p>
                  <p className="text-muted-foreground text-xs mt-0.5">Bấm <strong>📱 Mở trên điện thoại để chụp ảnh</strong> trên máy tính và dùng camera điện thoại quét mã. Mã QR chỉ dùng được 1 lần để bảo mật, đồng thời tự động lưu nháp trên điện thoại nếu bạn đang nhập dở.</p>
                </div>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                  <p className="font-bold text-foreground">3. Chọn Model thiết bị có ô tìm kiếm:</p>
                  <p className="text-muted-foreground text-xs mt-0.5">Gõ tên dòng máy (VD: <em>FX3</em>, <em>24-70</em>, <em>DJI</em>) để chọn nhanh và điều chỉnh số lượng cần mượn.</p>
                </div>
              </div>
              <div className="pt-1">
                <UIButton color="blue">Gửi yêu cầu</UIButton> ➔ Phiếu chuyển sang trạng thái <strong>Chờ duyệt</strong>.
              </div>
            </div>
          </Section>

          <Section id="buoc-2-duyet-phieu" title="5. Bước 2: Phê duyệt phiếu mượn">
            <p>Dành cho Leader Media / Admin tại <Tag>/dashboard/equipment/approvals</Tag>:</p>
            <ActionBox step="Thao tác xét duyệt" title="Kiểm tra mục đích và chữ ký phê duyệt">
              <ul className="space-y-1.5 text-xs md:text-sm">
                <li>Phiếu <strong>Việc công ty</strong> cần 1 cấp duyệt (Leader Media hoặc Admin); phiếu <strong>Việc riêng</strong> cần đủ 2 cấp duyệt (Leader Media rồi Admin).</li>
                <li>Bấm <UIButton color="green"><Check size={12} /> Duyệt</UIButton> để chuyển thẳng sang bước Bàn giao thiết bị.</li>
                <li>Hoặc bấm <UIButton color="red"><X size={12} /> Từ chối</UIButton> kèm lý do để nhả giữ chỗ ngay cho đoàn quay khác.</li>
              </ul>
            </ActionBox>
          </Section>

          <Section id="buoc-3-gan-serial" title="6. Bước 3: Chuẩn bị & Gán số Serial máy">
            <p>Tại <Tag>/dashboard/equipment/prepare</Tag> (hoặc thực hiện gộp ngay tại màn Bàn giao):</p>
            <div className="border border-border rounded-xl p-4 bg-card space-y-2 text-xs md:text-sm">
              <p className="text-muted-foreground">
                Thủ kho chọn chính xác mã máy / số serial rảnh trong kho cho từng dòng thiết bị đã duyệt. Hệ thống tự động loại bỏ máy đang bận hoặc trùng serial giữa các dòng.
              </p>
            </div>
          </Section>

          <Section id="buoc-4-ban-giao" title="7. Bước 4: Bàn giao & Chụp ảnh hiện trạng">
            <p>Tại trang <Tag>/dashboard/equipment/handover</Tag>:</p>
            <div className="border border-border rounded-xl p-4 bg-card space-y-3 text-xs md:text-sm">
              <p className="font-bold text-foreground">3 bước kiểm tra trước khi xuất kho:</p>
              <div className="space-y-2 text-muted-foreground">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="text-green-500 shrink-0 mt-0.5" />
                  <span><strong>Kiểm tra hoạt động:</strong> Bật máy kiểm tra cảm biến, thẻ nhớ, pin sạc và micro.</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="text-green-500 shrink-0 mt-0.5" />
                  <span><strong>Đối chiếu phụ kiện:</strong> Đánh dấu các phụ kiện thực tế bàn giao theo máy.</span>
                </div>
                <div className="flex items-start gap-2">
                  <ImageIcon size={16} className="text-blue-500 shrink-0 mt-0.5" />
                  <span><strong>Lưu ảnh hiện trạng:</strong> Chụp 1 ảnh chung toàn dàn máy (hoặc kế thừa ảnh người mượn đã chụp) và in biên bản ký nhận.</span>
                </div>
              </div>
              <div className="pt-1">
                <UIButton color="green"><UserCheck size={14} /> Xác nhận bàn giao ngay</UIButton> ➔ Thiết bị chuyển sang <StatusPill label="Đang mượn" color="blue" />.
              </div>
            </div>
          </Section>

          <Section id="buoc-5-hoan-tra" title="8. Bước 5: Nhận trả & Kiểm tra sau trả">
            <p>Khi người mượn mang máy về kho tại <Tag>/dashboard/equipment/returns</Tag> và <Tag>/dashboard/equipment/inspection</Tag>:</p>
            <ActionBox step="Nghiệm thu & Kiểm tra" title="Quy trình khép kín đưa máy trở lại kệ">
              <ol className="list-decimal pl-5 space-y-2 text-xs md:text-sm">
                <li><strong>Đối chiếu trực tiếp tại bàn:</strong> Bấm vào ảnh thu nhỏ ở cột <em>Lúc giao</em> để so sánh vết trầy, chọn tình trạng nhận lại (<em>Tốt</em> / <em>Đã qua sử dụng</em> / <em>Cần kiểm tra</em> / <em>Hỏng</em>), nhập ghi chú nhận trả và chụp ảnh lúc trả. Trả về <em>Đã qua sử dụng</em> là hao mòn bình thường, máy về thẳng kệ, không mở sự cố.</li>
                <li><strong>Máy không về (mất):</strong> tick <em>Chốt mất máy</em> ở máy đó — dòng được đóng không cần ảnh, máy ghi là Mất và hệ thống mở sự cố mất máy gắn với người mượn. Máy đã bị báo mất mà người mượn mang về được thì nhận trả bình thường, máy sẽ đi Kiểm tra sau trả.</li>
                <li><strong>Máy Hỏng/Bảo trì sửa xong:</strong> ở màn Sửa thiết bị chuyển sang <em>Chờ kiểm tra</em>, rồi kết luận ở màn Kiểm tra thiết bị — không đặt thẳng Sẵn sàng.</li>
                <li><strong>Tự động phân luồng:</strong> Máy nguyên vẹn và đủ phụ kiện bắt buộc sẽ về thẳng <StatusPill label="Sẵn sàng" color="green" />. Máy xấu đi hoặc thiếu phụ kiện bắt buộc sẽ chuyển sang <StatusPill label="Kiểm tra sau trả" color="amber" /> kèm bản ghi sự cố.</li>
                <li><strong>Kết luận tại bàn Kiểm tra (<Tag>/inspection</Tag>):</strong> Quản lý kho kiểm tra kỹ thuật và chốt kết luận <em>Đạt — cho về kệ</em>, <em>Đưa đi bảo trì</em> (sinh lệnh bảo trì) hoặc <em>Hỏng</em>.</li>
              </ol>
            </ActionBox>
          </Section>

          <Section id="trang-nhat-ky" title="9. Trang Nhật ký mượn, Xử lý sự cố & Mượn lại nhanh">
            <p>Truy cập tại <Tag>/dashboard/equipment/borrow-history</Tag>:</p>
            <div className="border border-border rounded-xl p-4 bg-card space-y-2.5 text-xs md:text-sm">
              <div className="flex items-start gap-2">
                <RotateCcw size={16} className="text-blue-500 shrink-0 mt-0.5" />
                <span><strong>Nút 🔁 Mượn lại:</strong> Bấm ngay trên dòng phiếu cũ để sao chép toàn bộ dự án, địa điểm và danh sách thiết bị sang phiếu mới trong 1 chạm.</span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                <span><strong>Báo sự cố, Xin gia hạn & Đóng sự cố:</strong> Người đang mượn có thể gửi yêu cầu gia hạn hoặc báo sự cố kèm ảnh; Quản lý kho duyệt gia hạn, bấm <em>Nhận trả ngay →</em> hoặc ghi cách xử lý để đóng sự cố ngay trong chi tiết phiếu.</span>
              </div>
            </div>
          </Section>

          <Section id="kich-ban-thuc-te" title="10. 💡 Kịch bản thực chiến (Cầm tay chỉ việc)">
            <div className="border-2 border-blue-500/40 rounded-2xl p-5 bg-gradient-to-br from-blue-500/5 via-transparent to-purple-500/5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white font-bold text-xs">Tình huống thực tế</span>
                <h4 className="font-bold text-foreground">Mượn nhanh bộ Sony A7 IV + Mic DJI cho buổi quay ngày mai</h4>
              </div>

              <div className="space-y-3 text-xs md:text-sm">
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">1</div>
                  <div>Vào <Tag>/dashboard/equipment/borrow-history</Tag> bấm <strong>🔁 Mượn lại</strong> trên phiếu quay tuần trước (hoặc mở tạo phiếu mới), rồi bấm chip <strong>Cả ngày mai (08:30–18:00)</strong>.</div>
                </div>

                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">2</div>
                  <div>Hệ thống báo xanh đủ máy khả dụng ➔ Bấm <strong>Gửi yêu cầu</strong>.</div>
                </div>

                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">3</div>
                  <div>Leader Media duyệt phiếu, gán serial và chụp ảnh bàn giao tại kho.</div>
                </div>

                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">4</div>
                  <div>Quay xong mang trả kho, thủ kho đối chiếu ảnh lúc giao và bấm xác nhận nhận lại hoàn tất!</div>
                </div>
              </div>
            </div>
          </Section>

          <Section id="quy-tac-bao-quan" title="11. 4 Quy tắc vàng bảo quản thiết bị Media">
            <div className="border border-amber-500/30 rounded-xl p-4 bg-amber-500/5 space-y-2 text-xs md:text-sm">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold">
                <AlertTriangle size={18} />
                <span>4 Nguyên tắc an toàn thiết bị Media:</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-foreground/90 text-xs">
                <li><strong>Luôn đậy nắp ống kính</strong> ngay khi ngừng quay để tránh bụi bẩn hoặc va quệt làm xước thấu kính.</li>
                <li><strong>Không thay ống kính ngoài trời nhiều gió bụi</strong> để bảo vệ cảm biến máy ảnh.</li>
                <li><strong>Luôn đeo dây máy vào cổ hoặc cổ tay</strong> trong suốt quá trình tác nghiệp.</li>
                <li><strong>Cất thiết bị vào đúng ngăn tủ chống ẩm</strong> ngay sau khi nghiệm thu hoàn trả.</li>
              </ul>
            </div>
          </Section>

          <Section id="faq" title="12. Câu hỏi thường gặp & Khắc phục sự cố">
            <div className="space-y-3 text-xs md:text-sm">
              <div className="border border-border rounded-xl p-3.5 bg-card">
                <p className="font-bold text-foreground">Hỏi: Đoàn quay phát sinh thêm cảnh, tôi gia hạn bằng cách nào?</p>
                <p className="text-muted-foreground mt-1">Đáp: Mở chi tiết phiếu đang mượn trong mục <strong>Phiếu mượn của tôi</strong>, bấm <strong>🔄 Xin gia hạn mượn</strong>, chọn giờ trả mới và nhập lý do để Quản lý kho phê duyệt ngay trên hệ thống.</p>
              </div>
              <div className="border border-border rounded-xl p-3.5 bg-card">
                <p className="font-bold text-foreground">Hỏi: Đang điền phiếu bằng QR trên điện thoại mà hết hạn phiên thì có mất dữ liệu không?</p>
                <p className="text-muted-foreground mt-1">Đáp: Không mất, nếu bạn mở lại trên cùng điện thoại và cùng trình duyệt. Dự án, địa điểm, khung giờ, ghi chú và thiết bị đã chọn được lưu nháp trên trình duyệt của điện thoại; quét mã QR mới trên máy tính là phiếu được điền lại. Ảnh đã chụp thì phải chọn lại. Gửi thành công thì nháp tự xoá.</p>
              </div>
            </div>
          </Section>
        </main>
      </div>
    </div>
  );
}
