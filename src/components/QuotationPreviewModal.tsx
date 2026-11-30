import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Eye, FileDown, Printer, Send, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  BANK_TRANSFER_CONFIG,
  formatVND,
  getFontById,
  getProductById,
  getProductImage,
  MATERIALS,
  type EngravingFontId,
  type MaterialId,
} from '../data/catalog';

export type QuoteWoodOption = 'none' | 'tron' | 'khac';

export interface PreviewQuoteLine {
  id: string;
  productId: string;
  material: MaterialId;
  woodBase: QuoteWoodOption;
  engravingTemplateId: string;
  quantity: number;
}

export interface PreviewEngravingTemplate {
  id: string;
  label: string;
  mode: 'text' | 'logo';
  showTopLine: boolean;
  showBotLine: boolean;
  lineTop: string;
  lineMid: string;
  lineBot: string;
  fontTop: EngravingFontId;
  fontMid: EngravingFontId;
  fontBot: EngravingFontId;
  logoSrc: string | null;
  logoName: string;
}

interface QuotationPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  quoteRef: string;
  client: {
    companyName: string;
    contactName: string;
    phone: string;
    email: string;
    leadTime: string;
  };
  lines: PreviewQuoteLine[];
  templates: PreviewEngravingTemplate[];
  pricing: {
    productSubtotal: number;
    discountAmount: number;
    engravingFee: number;
    vatAmount: number;
    grandTotal: number;
    depositAmount: number;
  };
  discountPercent: number;
  vatPercent: number;
  depositPercent: number;
  shippingFee: number;
  usedEngravingCount: number;
  depositQrUrl: string;
  onSendToKiotVietZalo: () => void;
}

export function QuotationPreviewModal({
  isOpen,
  onClose,
  quoteRef,
  client,
  lines,
  templates,
  pricing,
  discountPercent,
  vatPercent,
  depositPercent,
  shippingFee,
  usedEngravingCount,
  depositQrUrl,
  onSendToKiotVietZalo,
}: QuotationPreviewModalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  if (!isOpen) return null;

  const todayStr = new Date().toLocaleDateString('vi-VN');
  const vatBannerText = 'BÁO GIÁ BOOKMARK';

  const engravedQty = lines
    .filter((l) => l.woodBase === 'khac' && l.quantity > 0)
    .reduce((sum, l) => sum + l.quantity, 0);

  const plainBaseQty = lines
    .filter((l) => l.woodBase === 'tron' && l.quantity > 0)
    .reduce((sum, l) => sum + l.quantity, 0);

  const extraRowCount = (plainBaseQty > 0 ? 1 : 0) + (engravedQty > 0 ? 1 : 0);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || exporting) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(sheetRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = (canvas.height * pdfW) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfW, Math.min(pdfH, 297));
      pdf.save(`BaoGia_${quoteRef}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[#F3EFE6] shadow-2xl">
        {/* Modal Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD5C5] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#162423]">
            <Eye className="h-4 w-4 text-[#035B74]" />
            <span>Xem trước Báo giá chính thức (Khổ A4)</span>
            <span className="font-mono text-xs font-semibold text-[#916618]">#{quoteRef}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD5C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#26231F] hover:bg-[#FAF8F4]"
            >
              <Printer className="h-3.5 w-3.5" />
              In
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#162423] px-3.5 py-1.5 text-xs font-semibold text-[#F6F2E9] hover:bg-[#243B39] disabled:opacity-60"
            >
              <FileDown className="h-3.5 w-3.5" />
              {exporting ? 'Đang xuất PDF...' : 'Lưu về PDF (A4)'}
            </button>
            <button
              type="button"
              onClick={() => {
                onSendToKiotVietZalo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#035B74] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#02485C]"
            >
              <Send className="h-3.5 w-3.5" />
              Đẩy KiotViet &amp; Gửi Zalo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#5A544A] hover:bg-[#F3EFE6]"
              title="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Sheet Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div
            ref={sheetRef}
            className="mx-auto w-full max-w-[820px] bg-white p-7 sm:p-9 text-[#111827] shadow-md border border-[#E5E7EB]"
            style={{ fontFamily: '"Be Vietnam Pro", Arial, sans-serif' }}
          >
            {/* Company & Client Header */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 pb-3">
              <div className="flex items-start gap-3">
                <img
                  src="images/brand/logo-stacked.png"
                  alt="Khoi Minh CST"
                  className="h-14 w-auto object-contain shrink-0"
                />
                <div className="text-[10.5px] leading-snug space-y-0.5">
                  <div className="font-bold text-[11px] uppercase text-[#111827]">
                    CÔNG TY CỔ PHẦN TƯ VẤN, DỊCH VỤ VÀ THƯƠNG MẠI KHỞI MINH (KHOI MINH CST)
                  </div>
                  <div>VPGD: 102/6 Lê Thánh Tông, Hoàn Kiếm, Hà Nội</div>
                  <div>Showroom: 6/38 Phố Huế, Cửa Nam, Hà Nội</div>
                  <div>Liên hệ: 079.338.1666</div>
                </div>
              </div>

              <div className="text-[10.5px] leading-snug space-y-0.5 sm:text-right shrink-0">
                <div>
                  <span className="text-[#4B5563]">Khách hàng: </span>
                  <span className="font-bold uppercase">{client.companyName || 'Quý Đối tác'}</span>
                </div>
                <div>
                  <span className="text-[#4B5563]">Đại diện: </span>
                  <span>
                    {client.contactName}
                    {client.phone ? ` - ${client.phone}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[#4B5563]">Ngày báo giá: </span>
                  <span className="font-medium">{todayStr}</span>
                </div>
              </div>
            </div>

            {/* Gold Banner */}
            <div className="border border-[#111827] bg-[#F5C52C] py-1.5 text-center text-[13px] font-bold tracking-wide text-[#111827]">
              {vatBannerText}
            </div>

            {/* Greeting */}
            <p className="mt-2.5 mb-2.5 text-[11px] leading-relaxed">
              <b>Kính gửi:</b> Đại diện {client.companyName || 'Quý Đối tác'}, Chúng tôi xin gửi đến
              Quý Đối tác báo giá sản phẩm quà tặng Bookmark &ldquo;Một Lát Đông Sơn&rdquo;, chi
              tiết như sau:
            </p>

            {/* Official Quotation Table */}
            <table className="w-full border-collapse border border-[#374151] text-[10.5px]">
              <thead>
                <tr className="bg-[#F9FAFB] font-bold text-[#111827]">
                  <th className="border border-[#374151] px-2 py-2 text-center w-9">No.</th>
                  <th className="border border-[#374151] px-2 py-2 text-left w-32">SẢN PHẨM</th>
                  <th className="border border-[#374151] px-2 py-2 text-left">MÔ TẢ</th>
                  <th className="border border-[#374151] px-2 py-2 text-center w-36">HÌNH ẢNH</th>
                  <th className="border border-[#374151] px-2 py-2 text-center w-14">ĐƠN VỊ</th>
                  <th className="border border-[#374151] px-2 py-2 text-center w-16">SỐ LƯỢNG</th>
                  <th className="border border-[#374151] px-2 py-2 text-right w-24">
                    ĐƠN GIÁ (VND)
                  </th>
                  <th className="border border-[#374151] px-2 py-2 text-left w-24">NOTE</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, idx) => {
                  const prod = getProductById(line.productId);
                  const mat = MATERIALS[line.material];
                  const img = getProductImage(prod, line.material).src;
                  const tpl = templates.find((t) => t.id === line.engravingTemplateId);

                  return (
                    <tr key={line.id}>
                      <td className="border border-[#374151] px-2 py-2 text-center font-medium">
                        {idx + 1}
                      </td>
                      <td className="border border-[#374151] px-2 py-2 font-semibold">
                        Bookmark {prod.name}
                      </td>
                      <td className="border border-[#374151] px-2 py-2 leading-relaxed">
                        {line.material === 'ma-vang' ? (
                          <>
                            <div>- Chất liệu: Đồng mạ vàng 24K</div>
                            <div>- Kích thước: R 60mm x D 101mm</div>
                            <div>- Phụ kiện kèm theo: Tua rua, Thiệp gài</div>
                            <div>- Hộp đựng kiểu Notebook và Túi giấy</div>
                          </>
                        ) : (
                          <>
                            <div>- Chất liệu: Đồng cao cấp</div>
                            <div>- Kích thước: 60 × 101 mm</div>
                            <div>- Hoàn thiện sản phẩm: Hoàn thiện cùng bao bì đi kèm.</div>
                          </>
                        )}
                      </td>
                      <td className="border border-[#374151] p-1.5 align-middle">
                        <div className="flex items-center justify-center">
                          <img
                            src={img}
                            alt={prod.name}
                            className="h-20 w-32 object-contain rounded-xs"
                          />
                        </div>
                      </td>
                      <td className="border border-[#374151] px-2 py-2 text-center">cái</td>
                      <td className="border border-[#374151] px-2 py-2 text-center font-semibold">
                        {line.quantity}
                      </td>
                      <td className="border border-[#374151] px-2 py-2 text-right font-semibold">
                        {mat.unitPrice.toLocaleString('en-US')}
                      </td>
                      <td className="border border-[#374151] px-2 py-2 text-[10px] text-[#4B5563]">
                        {line.woodBase === 'khac' && tpl
                          ? tpl.label
                          : line.woodBase === 'tron'
                            ? 'Đế gỗ trơn'
                            : 'Không lấy đế'}
                      </td>
                    </tr>
                  );
                })}

                {plainBaseQty > 0 && (
                  <tr>
                    <td className="border border-[#374151] px-2 py-2 text-center font-medium">
                      {lines.length + 1}
                    </td>
                    <td className="border border-[#374151] px-2 py-2 font-semibold">
                      Đế gỗ tự nhiên (Không khắc)
                    </td>
                    <td className="border border-[#374151] px-2 py-2 leading-relaxed">
                      <div>- Chất liệu: Gỗ tự nhiên, giữ màu sắc và đường vân gỗ đặc trưng.</div>
                      <div>- Đế gỗ trơn nguyên bản (không khắc nội dung).</div>
                    </td>
                    <td className="border border-[#374151] p-1.5 text-center">
                      <img
                        src="images/bases/base-sample-1.jpg"
                        alt="Đế gỗ tự nhiên"
                        className="mx-auto h-16 w-28 object-cover rounded-xs"
                      />
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-center">cái</td>
                    <td className="border border-[#374151] px-2 py-2 text-center font-semibold">
                      {plainBaseQty}
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-right font-semibold">
                      0 (Kèm theo)
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-[10px] text-[#4B5563]">
                      Cho {plainBaseQty} bộ
                    </td>
                  </tr>
                )}

                {engravedQty > 0 && (
                  <tr>
                    <td className="border border-[#374151] px-2 py-2 text-center font-medium">
                      {lines.length + extraRowCount}
                    </td>
                    <td className="border border-[#374151] px-2 py-2 font-semibold">
                      Đế gỗ khắc laser cá nhân hoá
                    </td>
                    <td className="border border-[#374151] px-2 py-2 leading-relaxed">
                      <div>- Chất liệu: Gỗ tự nhiên, giữ màu sắc và đường vân gỗ đặc trưng.</div>
                      <div>
                        - Khắc theo nhu cầu trên đế gỗ ({usedEngravingCount} mẫu nội dung 10×3cm)
                      </div>
                      {templates
                        .filter((t) =>
                          lines.some(
                            (l) =>
                              l.woodBase === 'khac' &&
                              l.quantity > 0 &&
                              l.engravingTemplateId === t.id
                          )
                        )
                        .map((t) => (
                          <div key={t.id} className="text-[#916618] font-medium">
                            • {t.label}:{' '}
                            {t.mode === 'logo'
                              ? t.logoName || 'Logo công ty'
                              : [t.lineTop, t.lineMid, t.lineBot].filter(Boolean).join(' / ')}
                          </div>
                        ))}
                    </td>
                    <td className="border border-[#374151] p-1.5 align-middle">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        {templates
                          .filter((t) =>
                            lines.some(
                              (l) =>
                                l.woodBase === 'khac' &&
                                l.quantity > 0 &&
                                l.engravingTemplateId === t.id
                            )
                          )
                          .map((t) => (
                            <div key={t.id} className="w-32 space-y-0.5 text-center">
                              <div className="h-10 w-32 border border-[#111827] bg-white px-1 flex flex-col items-center justify-center overflow-hidden">
                                {t.mode === 'logo' ? (
                                  t.logoSrc ? (
                                    <img
                                      src={t.logoSrc}
                                      alt={t.label}
                                      className="max-h-8 max-w-28 object-contain"
                                    />
                                  ) : (
                                    <span className="text-[8px] text-[#6B7280]">Logo {t.label}</span>
                                  )
                                ) : (
                                  <>
                                    {t.showTopLine && t.lineTop.trim() && (
                                      <div
                                        style={{ fontFamily: getFontById(t.fontTop).fontFamily }}
                                        className="text-[7px] leading-tight text-[#111] truncate max-w-full"
                                      >
                                        {t.lineTop}
                                      </div>
                                    )}
                                    <div
                                      style={{ fontFamily: getFontById(t.fontMid).fontFamily }}
                                      className="text-[8.5px] font-semibold leading-tight text-[#111] truncate max-w-full"
                                    >
                                      {t.lineMid || 'Xin chào'}
                                    </div>
                                    {t.showBotLine && t.lineBot.trim() && (
                                      <div
                                        style={{ fontFamily: getFontById(t.fontBot).fontFamily }}
                                        className="text-[7px] leading-tight text-[#111] truncate max-w-full"
                                      >
                                        {t.lineBot}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                              <div className="text-[8px] text-[#6B7280]">{t.label} (10×3cm)</div>
                            </div>
                          ))}
                      </div>
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-center">mẫu</td>
                    <td className="border border-[#374151] px-2 py-2 text-center font-semibold">
                      {usedEngravingCount}
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-right font-semibold">
                      {usedEngravingCount > 0 && pricing.engravingFee === 0
                        ? 'Miễn phí'
                        : '30,000'}
                    </td>
                    <td className="border border-[#374151] px-2 py-2 text-[10px] text-[#4B5563]">
                      Cho {engravedQty} đế
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Summary + VietQR */}
            <div className="mt-4 flex flex-col sm:flex-row justify-between gap-4 items-start">
              <div className="text-[10.5px] leading-relaxed text-[#1F2937] space-y-1 flex-1">
                <div className="font-bold underline">Note:</div>
                <div>
                  - Thanh toán:{' '}
                  {depositPercent === 0
                    ? 'Không cần đặt cọc, thanh toán 100% giá trị đơn hàng sau khi bàn giao sản phẩm.'
                    : depositPercent === 100
                      ? 'Thanh toán 100% giá trị đơn hàng ngay khi xác nhận đặt hàng.'
                      : `Tạm ứng ${depositPercent}% giá trị đơn hàng sau khi đặt hàng và thanh toán toàn bộ giá trị còn lại sau khi bàn giao sản phẩm.`}
                </div>
                <div>
                  - Vận chuyển: Giá trên đã bao gồm chi phí vận chuyển đến 1 địa điểm trong nội
                  thành Hà Nội ({client.leadTime}).
                </div>
                {depositPercent > 0 && (
                  <div className="pt-1 flex items-center gap-2.5">
                    <img
                      src={depositQrUrl}
                      alt="QR Cọc"
                      className="h-14 w-14 border border-[#D1D5DB] rounded-xs"
                    />
                    <div className="text-[10px] text-[#374151]">
                      <b>{BANK_TRANSFER_CONFIG.bankName}</b> • STK:{' '}
                      <b>{BANK_TRANSFER_CONFIG.accountNumber}</b> ({BANK_TRANSFER_CONFIG.accountName})
                      <br />
                      Nội dung CK cọc: <b>{quoteRef}</b>
                    </div>
                  </div>
                )}
              </div>

              <div className="w-full sm:w-64 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-[10.5px] space-y-1 shrink-0">
                <div className="flex justify-between">
                  <span>Tiền hàng:</span>
                  <span>{formatVND(pricing.productSubtotal)}</span>
                </div>
                {discountPercent > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Chiết khấu ({discountPercent}%):</span>
                    <span>-{formatVND(pricing.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Phí khắc ({usedEngravingCount} mẫu):</span>
                  <span>{formatVND(pricing.engravingFee)}</span>
                </div>
                {shippingFee > 0 && (
                  <div className="flex justify-between">
                    <span>Phí vận chuyển:</span>
                    <span>{formatVND(shippingFee)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>VAT ({vatPercent}%):</span>
                  <span>{formatVND(pricing.vatAmount)}</span>
                </div>
                <div className="border-t border-[#D1D5DB] pt-1 flex justify-between font-bold text-[12px] text-[#111827]">
                  <span>Tổng cộng:</span>
                  <span>{formatVND(pricing.grandTotal)}</span>
                </div>
                <div className="flex justify-between font-semibold text-[#035B74]">
                  <span>
                    {depositPercent === 0
                      ? 'Đặt cọc:'
                      : depositPercent === 100
                        ? 'Thanh toán (100%):'
                        : `Tạm ứng (${depositPercent}%):`}
                  </span>
                  <span>
                    {depositPercent === 0 ? 'Không cần cọc' : formatVND(pricing.depositAmount)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
