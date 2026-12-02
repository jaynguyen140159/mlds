import { ArrowLeft, CheckCircle2, Copy, MessageCircle, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CONTACT_CONFIG,
  copyTextReliably,
  ENGRAVING_FONTS,
  formatVND,
  getFontById,
  getProductById,
  getProductImage,
  MATERIALS,
  PRODUCTS,
  WOOD_BASES,
  type EngravingFontId,
  type MaterialId,
  type WoodBaseId,
} from '../data/catalog';

interface MessengerExtensionsApi {
  requestCloseBrowser?: (success?: () => void, error?: (err: unknown) => void) => void;
}

declare global {
  interface Window {
    MessengerExtensions?: MessengerExtensionsApi;
  }
}

export function MessengerCustomizer() {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { productId: PRODUCTS[0].id, psid: '', apiBase: '' };
    }
    const params = new URLSearchParams(window.location.search);
    const rawProduct = params.get('product') || PRODUCTS[0].id;
    const matched = PRODUCTS.find((p) => p.id === rawProduct) ? rawProduct : PRODUCTS[0].id;
    const psid = params.get('psid') || '';
    const apiBase = params.get('api') || import.meta.env.VITE_BOT_API_URL || '';
    return { productId: matched, psid, apiBase };
  }, []);

  const platform = useMemo(() => {
    if (typeof navigator === 'undefined') {
      return { isIOS: false, isAndroid: false, badgeLabel: 'Webview Messenger' };
    }
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);
    const badgeLabel = isAndroid
      ? 'Android • Popup 3/4'
      : isIOS
        ? 'iPhone • Webview'
        : 'Webview Messenger';
    return { isIOS, isAndroid, badgeLabel };
  }, []);

  const [productId, setProductId] = useState<string>(initialParams.productId);
  const [material, setMaterial] = useState<MaterialId>('ma-vang');
  const [woodBase, setWoodBase] = useState<WoodBaseId>('khac');
  const [engraveMode, setEngraveMode] = useState<'text' | 'logo'>('text');

  const [showTopLine, setShowTopLine] = useState<boolean>(false);
  const [showBotLine, setShowBotLine] = useState<boolean>(false);
  const [lineTop, setLineTop] = useState<string>('');
  const [lineMid, setLineMid] = useState<string>('Lưu giữ hồn Việt');
  const [lineBot, setLineBot] = useState<string>('');
  const [fontTop, setFontTop] = useState<EngravingFontId>('lora');
  const [fontMid, setFontMid] = useState<EngravingFontId>('playfair');
  const [fontBot, setFontBot] = useState<EngravingFontId>('cormorant');

  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmedSummary, setConfirmedSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Inject Messenger Extensions SDK for Android 3/4 requestCloseBrowser support
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sdkId = 'Messenger';
    if (document.getElementById(sdkId)) return;
    const script = document.createElement('script');
    script.id = sdkId;
    script.src = 'https://connect.facebook.net/en_US/messenger.Extensions.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const selectedProduct = useMemo(() => getProductById(productId), [productId]);
  const productImage = useMemo(
    () => getProductImage(selectedProduct, material, 'vi'),
    [selectedProduct, material]
  );

  const totalAmount = useMemo(
    () => MATERIALS[material].unitPrice + WOOD_BASES[woodBase].extraPrice,
    [material, woodBase]
  );

  const activeLines = useMemo(() => {
    const lines: { text: string; font: ReturnType<typeof getFontById>; isMid: boolean }[] = [];
    if (showTopLine && lineTop.trim()) {
      lines.push({ text: lineTop.trim(), font: getFontById(fontTop), isMid: false });
    }
    if (lineMid.trim()) {
      lines.push({ text: lineMid.trim(), font: getFontById(fontMid), isMid: true });
    }
    if (showBotLine && lineBot.trim()) {
      lines.push({ text: lineBot.trim(), font: getFontById(fontBot), isMid: false });
    }
    return lines;
  }, [showTopLine, showBotLine, lineTop, lineMid, lineBot, fontTop, fontMid, fontBot]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setLogoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const buildSummary = () => {
    const matLabel = MATERIALS[material].shortLabel;
    const basePart =
      woodBase === 'tron'
        ? 'Đế gỗ trơn (+0đ)'
        : engraveMode === 'logo'
          ? `Đế khắc Logo (${logoName || 'Logo riêng'})`
          : `Đế khắc 10×3cm (${activeLines.map((l) => l.text).join(' / ') || 'Chưa nhập chữ'})`;
    return `01 × ${selectedProduct.skuCode} ${selectedProduct.name} (${matLabel}) • ${basePart} — Tổng: ${formatVND(totalAmount)}`;
  };

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    const summary = buildSummary();

    if (initialParams.psid && initialParams.apiBase) {
      try {
        await fetch(`${initialParams.apiBase.replace(/\/$/, '')}/api/popup-confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            psid: initialParams.psid,
            productId,
            material,
            woodBase,
            summary,
            totalAmount,
          }),
        });
      } catch {
        // Fallback screen still gives copy/deep-link return to Messenger
      }
    }

    try {
      window.MessengerExtensions?.requestCloseBrowser?.(
        () => {},
        () => {}
      );
    } catch {
      // iOS WKWebView/Safari ignores requestCloseBrowser; UI transitions cleanly below
    }

    setConfirmedSummary(summary);
    setSubmitting(false);
  };

  const handleCopySummary = async () => {
    if (!confirmedSummary) return;
    const ok = await copyTextReliably(confirmedSummary);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const messengerThreadUrl = `https://m.me/${CONTACT_CONFIG.messengerUsername}`;
  const messengerReturnUrl = confirmedSummary
    ? `${messengerThreadUrl}?text=${encodeURIComponent(confirmedSummary)}`
    : messengerThreadUrl;

  if (confirmedSummary) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#FAF8F4] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[#26231F]">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#DED6C6] bg-white/95 px-4 py-3 backdrop-blur">
          <a
            href={messengerThreadUrl}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0084FF]"
          >
            <ArrowLeft className="h-4 w-4" />
            Messenger
          </a>
          <span className="rounded-full bg-[#162423] px-2.5 py-1 text-[11px] font-semibold text-[#DFB25B]">
            {platform.badgeLabel}
          </span>
        </header>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-6">
          <div className="rounded-2xl border border-[#C6E5D4] bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2.5 text-[#15803D]">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <h1 className="text-lg font-bold">✅ Đã lưu mẫu thành công!</h1>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-[#5D574F]">
              Thông tin mẫu đã được ghi nhận. Nếu cửa sổ không tự đóng trên iPhone, anh/chị bấm nút bên dưới để quay lại khung chat Messenger ngay nhé.
            </p>
            <div className="rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] p-3.5 text-sm font-medium leading-relaxed text-[#162423]">
              {confirmedSummary}
            </div>
          </div>

          <a
            href={messengerReturnUrl}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0084FF] px-4 py-3.5 text-sm font-bold text-white shadow-sm active:scale-[0.99]"
          >
            <MessageCircle className="h-4 w-4" />
            Quay lại khung chat Messenger
          </a>

          <button
            type="button"
            onClick={handleCopySummary}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4CCB8] bg-white px-4 py-3 text-sm font-semibold text-[#162423]"
          >
            <Copy className="h-4 w-4" />
            {copied ? 'Đã sao chép nội dung mẫu!' : 'Sao chép nội dung mẫu'}
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmedSummary(null);
              setCopied(false);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold text-[#916618]"
          >
            <Plus className="h-4 w-4" />
            Chọn thêm mẫu khác
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF8F4] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[#26231F]">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#DED6C6] bg-white/95 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          {(platform.isIOS || !platform.isAndroid) && (
            <a
              href={messengerThreadUrl}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F0F2F5] px-2.5 py-1.5 text-xs font-bold text-[#0084FF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Messenger
            </a>
          )}
          <span className="text-sm font-bold text-[#162423]">Một Lát Đông Sơn</span>
        </div>
        <span className="rounded-full bg-[#162423] px-2.5 py-1 text-[11px] font-semibold text-[#DFB25B]">
          {platform.badgeLabel}
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3.5 px-4 py-3.5 pb-24">
        {/* Product & Material Card */}
        <section className="rounded-2xl border border-[#DFD8C8] bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-3">
            <img
              src={productImage.src}
              alt={selectedProduct.name}
              className="h-16 w-16 shrink-0 rounded-xl border border-[#E6DFCF] object-cover"
            />
            <div className="min-w-0 flex-1">
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#916618]">
                1. Chọn mẫu hoa văn
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-xl border border-[#D4CCB8] bg-[#FAF8F4] px-3 py-2 text-[16px] font-semibold text-[#162423] focus:border-[#916618] focus:outline-none"
              >
                {PRODUCTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.skuCode} • {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {(['dong', 'ma-vang'] as MaterialId[]).map((matKey) => {
              const opt = MATERIALS[matKey];
              const active = material === matKey;
              return (
                <button
                  key={matKey}
                  type="button"
                  onClick={() => setMaterial(matKey)}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#162423] bg-[#162423] text-[#FAF8F4]'
                      : 'border-[#DFD8C8] bg-[#FAF8F4] text-[#26231F]'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.shortLabel}</div>
                  <div className={`text-xs ${active ? 'text-[#DFB25B]' : 'text-[#6A6358]'}`}>
                    {formatVND(opt.unitPrice)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Wood Base Toggle */}
        <section className="rounded-2xl border border-[#DFD8C8] bg-white p-3.5 shadow-xs">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#916618]">
            2. Tùy chọn đế gỗ (10 × 3 cm)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['khac', 'tron'] as WoodBaseId[]).map((baseKey) => {
              const opt = WOOD_BASES[baseKey];
              const active = woodBase === baseKey;
              return (
                <button
                  key={baseKey}
                  type="button"
                  onClick={() => setWoodBase(baseKey)}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#916618] bg-[#F6EFE0] text-[#162423]'
                      : 'border-[#DFD8C8] bg-[#FAF8F4] text-[#5D574F]'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.shortLabel}</div>
                  <div className="text-xs font-semibold text-[#916618]">
                    {opt.extraPrice > 0 ? `+${formatVND(opt.extraPrice)}` : '+0đ'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Engraving Section */}
        {woodBase === 'khac' ? (
          <section className="rounded-2xl border border-[#DFD8C8] bg-white p-3.5 shadow-xs">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#916618]">
                3. Thiết kế đế khắc 10 × 3 cm
              </span>
              <span className="text-[11px] text-[#6A6358]">Xem trước tỷ lệ thật</span>
            </div>

            {/* 10x3cm Preview Box */}
            <div className="mb-3 rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] p-2.5">
              <div className="flex aspect-[10/3] w-full flex-col items-center justify-center overflow-hidden border-2 border-[#1C201F] bg-white px-3 py-2 text-center">
                {engraveMode === 'logo' ? (
                  logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt={logoName || 'Logo'}
                      className="max-h-full max-w-[75%] object-contain"
                    />
                  ) : (
                    <span className="text-xs text-[#8A8276]">Chưa chọn file Logo...</span>
                  )
                ) : activeLines.length > 0 ? (
                  activeLines.map((item, idx) => (
                    <div
                      key={idx}
                      className="w-full truncate leading-tight text-[#111111]"
                      style={{
                        fontFamily: item.font.fontFamily,
                        fontStyle: item.font.styleNoteVi === 'In nghiêng' ? 'italic' : 'normal',
                        textTransform: item.font.caseRule === 'UPPERCASE' ? 'uppercase' : 'none',
                        fontSize:
                          activeLines.length === 1
                            ? '20px'
                            : activeLines.length === 2
                              ? '16px'
                              : item.isMid
                                ? '16px'
                                : '13px',
                        fontWeight: 600,
                      }}
                    >
                      {item.text}
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-[#8A8276]">Nhập chữ để xem trước...</span>
                )}
              </div>
            </div>

            {/* Tabs: Text vs Logo */}
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-[#EDE6D6] p-1">
              <button
                type="button"
                onClick={() => setEngraveMode('text')}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  engraveMode === 'text' ? 'bg-[#162423] text-[#FAF8F4]' : 'text-[#5D574F]'
                }`}
              >
                Khắc chữ (1–3 dòng)
              </button>
              <button
                type="button"
                onClick={() => setEngraveMode('logo')}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  engraveMode === 'logo' ? 'bg-[#162423] text-[#FAF8F4]' : 'text-[#5D574F]'
                }`}
              >
                Tải Logo riêng
              </button>
            </div>

            {engraveMode === 'text' ? (
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={showTopLine}
                    onClick={() => setShowTopLine(true)}
                    className="rounded-lg border border-dashed border-[#916618] py-1.5 text-xs font-bold text-[#916618] disabled:opacity-40"
                  >
                    + Thêm dòng trên
                  </button>
                  <button
                    type="button"
                    disabled={showBotLine}
                    onClick={() => setShowBotLine(true)}
                    className="rounded-lg border border-dashed border-[#916618] py-1.5 text-xs font-bold text-[#916618] disabled:opacity-40"
                  >
                    + Thêm dòng dưới
                  </button>
                </div>

                {showTopLine && (
                  <div className="flex flex-col gap-1.5 rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#5D574F]">Dòng trên</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowTopLine(false);
                          setLineTop('');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600"
                      >
                        <Trash2 className="h-3 w-3" /> Xóa
                      </button>
                    </div>
                    <input
                      type="text"
                      value={lineTop}
                      maxLength={35}
                      onChange={(e) => setLineTop(e.target.value)}
                      placeholder="VD: Kỷ niệm 10 năm"
                      className="w-full rounded-lg border border-[#D4CCB8] bg-white px-3 py-2 text-[16px] text-[#162423] focus:border-[#916618] focus:outline-none"
                    />
                    <select
                      value={fontTop}
                      onChange={(e) => setFontTop(e.target.value as EngravingFontId)}
                      className="w-full rounded-lg border border-[#D4CCB8] bg-white px-2.5 py-2 text-[16px] text-[#162423]"
                    >
                      {ENGRAVING_FONTS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.code} • {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-col gap-1.5 rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] p-2.5">
                  <span className="text-[11px] font-bold text-[#5D574F]">Dòng chính (giữa)</span>
                  <input
                    type="text"
                    value={lineMid}
                    maxLength={40}
                    onChange={(e) => setLineMid(e.target.value)}
                    placeholder="Nhập tên hoặc lời chúc..."
                    className="w-full rounded-lg border border-[#D4CCB8] bg-white px-3 py-2 text-[16px] text-[#162423] focus:border-[#916618] focus:outline-none"
                  />
                  <select
                    value={fontMid}
                    onChange={(e) => setFontMid(e.target.value as EngravingFontId)}
                    className="w-full rounded-lg border border-[#D4CCB8] bg-white px-2.5 py-2 text-[16px] text-[#162423]"
                  >
                    {ENGRAVING_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} • {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                {showBotLine && (
                  <div className="flex flex-col gap-1.5 rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#5D574F]">Dòng dưới</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBotLine(false);
                          setLineBot('');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600"
                      >
                        <Trash2 className="h-3 w-3" /> Xóa
                      </button>
                    </div>
                    <input
                      type="text"
                      value={lineBot}
                      maxLength={35}
                      onChange={(e) => setLineBot(e.target.value)}
                      placeholder="VD: Hà Nội • 2026"
                      className="w-full rounded-lg border border-[#D4CCB8] bg-white px-3 py-2 text-[16px] text-[#162423] focus:border-[#916618] focus:outline-none"
                    />
                    <select
                      value={fontBot}
                      onChange={(e) => setFontBot(e.target.value as EngravingFontId)}
                      className="w-full rounded-lg border border-[#D4CCB8] bg-white px-2.5 py-2 text-[16px] text-[#162423]"
                    >
                      {ENGRAVING_FONTS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.code} • {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed border-[#16687A] bg-[#F5FAFB] p-4 text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#16687A] px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Upload className="h-4 w-4" />
                  {logoDataUrl ? 'Đổi ảnh Logo khác' : 'Chọn ảnh Logo từ máy'}
                </button>
                <p className="text-xs text-[#5D574F]">
                  {logoName ? `Đã chọn: ${logoName}` : 'Hỗ trợ PNG, JPG, SVG nền trắng hoặc trong suốt.'}
                </p>
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-2xl border border-[#DFD8C8] bg-white p-4 text-xs leading-relaxed text-[#5D574F]">
            <div className="mb-1 font-bold text-[#162423]">Đế gỗ trơn tự nhiên (+0đ)</div>
            Không cần nhập chữ hay tải logo. Sản phẩm giữ nguyên vân gỗ tự nhiên và chuyển thẳng sang đóng gói.
          </section>
        )}
      </main>

      {/* Sticky Bottom CTA Bar */}
      <footer className="sticky bottom-0 z-20 border-t border-[#DED6C6] bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex w-full max-w-md items-center gap-3">
          <div className="shrink-0">
            <div className="text-[11px] font-medium text-[#6A6358]">Tổng tạm tính</div>
            <div className="text-base font-extrabold text-[#162423]">{formatVND(totalAmount)}</div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="flex-1 rounded-xl bg-[#0084FF] px-4 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? 'Đang gửi...' : 'Xác nhận gửi về Messenger'}
          </button>
        </div>
      </footer>
    </div>
  );
}
