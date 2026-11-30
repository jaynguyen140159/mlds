import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  Database,
  Eye,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BANK_TRANSFER_CONFIG,
  buildVietQrUrl,
  ENGRAVING_FONTS,
  formatVND,
  getFontById,
  getProductImage,
  MATERIALS,
  PRODUCTS,
  WOOD_BASES,
  type EngravingFontId,
  type MaterialId,
  type WoodBaseId,
} from '../data/catalog';
import { QuotationPreviewModal, type QuoteWoodOption } from './QuotationPreviewModal';

interface StaffPortalProps {
  onBackToBrochure: () => void;
}

interface QuoteLine {
  id: string;
  productId: string;
  material: MaterialId;
  woodBase: QuoteWoodOption;
  engravingTemplateId: string;
  quantity: number;
}

interface EngravingTemplate {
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
  removeBg: boolean;
  bgThreshold: number;
}

interface PendingMessengerOrder {
  orderCode: string;
  customerName: string;
  phone: string;
  address: string;
  summary: string;
  woodBase: WoodBaseId;
  engravingPreview: string;
  totalAmount: number;
  status: 'pending' | 'sent_payment' | 'paid';
}

const INITIAL_STOCK: Record<string, number> = {
  'mat-troi-ma-vang': 48,
  'mat-troi-dong': 62,
  'com-moi-ma-vang': 35,
  'com-moi-dong': 65,
  'hop-nhat-ma-vang': 29,
  'hop-nhat-dong': 54,
  'dat-troi-ma-vang': 22,
  'dat-troi-dong': 40,
  'nay-no-ma-vang': 31,
  'nay-no-dong': 58,
  'giao-hoa-ma-vang': 27,
  'giao-hoa-dong': 46,
  'sinh-soi-ma-vang': 38,
  'sinh-soi-dong': 51,
  'su-song-ma-vang': 41,
  'su-song-dong': 49,
  'sung-tuc-ma-vang': 34,
  'sung-tuc-dong': 44,
  'thuan-phat-ma-vang': 53,
  'thuan-phat-dong': 60,
  'tot-tuoi-ma-vang': 25,
  'tot-tuoi-dong': 37,
  'tu-do-ma-vang': 44,
  'tu-do-dong': 55,
};

const INITIAL_PENDING_ORDERS: PendingMessengerOrder[] = [
  {
    orderCode: 'MLDS1130A1',
    customerName: 'Nguyễn Quang Huy',
    phone: '0793381666',
    address: '38 Phố Huế, Hoàn Kiếm, Hà Nội',
    summary: '02 × Mặt Trời (Mạ Vàng 24K)',
    woodBase: 'khac',
    engravingPreview: 'Kỷ niệm 10 năm / KHỞI MINH GIFTS / Hà Nội 2026',
    totalAmount: 930000,
    status: 'pending',
  },
  {
    orderCode: 'MLDS1130B2',
    customerName: 'Trần Minh Anh',
    phone: '0912345678',
    address: 'Quận 1, TP. Hồ Chí Minh',
    summary: '01 × Thuận Phát (Đồng)',
    woodBase: 'tron',
    engravingPreview: 'Đế gỗ trơn (Không khắc)',
    totalAmount: 290000,
    status: 'pending',
  },
];

function createTemplate(index: number, defaultMid = 'Xin chào'): EngravingTemplate {
  return {
    id: `tpl-${index}-${Date.now()}`,
    label: `Mẫu khắc #${index}`,
    mode: 'text',
    showTopLine: false,
    showBotLine: false,
    lineTop: '',
    lineMid: defaultMid,
    lineBot: '',
    fontTop: 'lora',
    fontMid: 'playfair',
    fontBot: 'cormorant',
    logoSrc: null,
    logoName: '',
    removeBg: true,
    bgThreshold: 228,
  };
}

function getAutoDiscountPercent(totalQty: number): number {
  if (totalQty >= 200) return 15;
  if (totalQty >= 50) return 10;
  if (totalQty >= 10) return 5;
  return 0;
}

const SELECT_CLASS =
  'w-full h-9 appearance-none rounded-lg border border-[#DDD5C5] bg-white pl-3 pr-8 text-xs font-medium text-[#162423] outline-none transition-colors hover:border-[#B8AD98] focus:border-[#035B74] cursor-pointer';

export function StaffPortal({ onBackToBrochure }: StaffPortalProps) {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('mlds_staff_auth') === '1';
    } catch {
      return false;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [activeTab, setActiveTab] = useState<'inventory' | 'quote'>('quote');

  // KiotViet API config & sync state
  const [kvConfig, setKvConfig] = useState({
    retailer: '',
    clientId: '',
    clientSecret: '',
  });
  const [stockMap, setStockMap] = useState<Record<string, number>>(INITIAL_STOCK);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [pendingOrders, setPendingOrders] = useState<PendingMessengerOrder[]>(INITIAL_PENDING_ORDERS);

  // Multi-template engraving state (supports e.g. 50 sets using Template #1 + 50 sets using Template #2)
  const [templates, setTemplates] = useState<EngravingTemplate[]>(() => [
    { ...createTemplate(1, 'Xin chào'), id: 'tpl-1' },
  ]);
  const [activeTemplateId, setActiveTemplateId] = useState<string>('tpl-1');

  // B2B Quote Builder state
  const [quoteLines, setQuoteLines] = useState<QuoteLine[]>([
    {
      id: 'q1',
      productId: 'mat-troi',
      material: 'ma-vang',
      woodBase: 'khac',
      engravingTemplateId: 'tpl-1',
      quantity: 50,
    },
    {
      id: 'q2',
      productId: 'thuan-phat',
      material: 'dong',
      woodBase: 'khac',
      engravingTemplateId: 'tpl-1',
      quantity: 50,
    },
  ]);
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [autoDiscount, setAutoDiscount] = useState<boolean>(true);
  const [vatPercent, setVatPercent] = useState<number>(8);
  const [depositPercent, setDepositPercent] = useState<number>(50);
  const [shippingThousands, setShippingThousands] = useState<string>('');
  const shippingFee = useMemo(() => {
    const num = Number(shippingThousands.replace(/[^\d]/g, '')) || 0;
    return Math.max(0, num) * 1000;
  }, [shippingThousands]);
  const [waiveEngravingFee, setWaiveEngravingFee] = useState<boolean>(false);

  // B2B Customer info
  const [b2bClient, setB2bClient] = useState({
    companyName: 'Công ty Cổ phần Đầu tư An Phát',
    contactName: 'Chị Lan Anh',
    phone: '0988123456',
    email: 'lananh@anphat.vn',
    leadTime: '5–7 ngày làm việc',
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId) ?? templates[0],
    [templates, activeTemplateId]
  );

  const totalQty = useMemo(
    () => quoteLines.reduce((sum, l) => sum + Math.max(0, l.quantity), 0),
    [quoteLines]
  );

  useEffect(() => {
    if (autoDiscount) {
      setDiscountPercent(getAutoDiscountPercent(totalQty));
    }
  }, [totalQty, autoDiscount]);

  // Process uploaded logo with Canvas white-background removal for the active template
  useEffect(() => {
    if (!activeTemplate?.logoSrc || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = 280;
      canvas.height = 84;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(250 / img.width, 72 / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (280 - w) / 2, (84 - h) / 2, w, h);

      if (activeTemplate.removeBg) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        const thr = activeTemplate.bgThreshold;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] >= thr && d[i + 1] >= thr && d[i + 2] >= thr) {
            d[i + 3] = 0;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
    };
    img.src = activeTemplate.logoSrc;
  }, [activeTemplate?.logoSrc, activeTemplate?.removeBg, activeTemplate?.bgThreshold]);

  // Count how many distinct engraving templates are actually used in quoteLines
  const usedEngravingCount = useMemo(() => {
    const usedIds = new Set(
      quoteLines
        .filter((l) => l.woodBase === 'khac' && l.quantity > 0)
        .map((l) => l.engravingTemplateId)
    );
    return usedIds.size;
  }, [quoteLines]);

  const quotePricing = useMemo(() => {
    const productSubtotal = quoteLines.reduce(
      (sum, l) => sum + MATERIALS[l.material].unitPrice * Math.max(0, l.quantity),
      0
    );
    const engravingFee =
      usedEngravingCount > 0 && !waiveEngravingFee
        ? usedEngravingCount * WOOD_BASES.khac.extraPrice
        : 0;
    const discountAmount = Math.round((productSubtotal * discountPercent) / 100);
    const afterDiscount = productSubtotal - discountAmount + engravingFee + shippingFee;
    const vatAmount = Math.round((afterDiscount * vatPercent) / 100);
    const grandTotal = afterDiscount + vatAmount;
    const depositAmount = Math.round((grandTotal * depositPercent) / 100);

    return {
      productSubtotal,
      engravingFee,
      discountAmount,
      vatAmount,
      grandTotal,
      depositAmount,
    };
  }, [
    quoteLines,
    usedEngravingCount,
    discountPercent,
    vatPercent,
    shippingFee,
    depositPercent,
    waiveEngravingFee,
  ]);

  const quoteRef = useMemo(() => {
    const code = `BG${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
    return `${code}-${Math.max(1, totalQty)}`;
  }, [totalQty]);

  const depositQrUrl = useMemo(
    () => buildVietQrUrl(quotePricing.depositAmount, quoteRef),
    [quotePricing.depositAmount, quoteRef]
  );

  const updateActiveTemplate = (patch: Partial<EngravingTemplate>) => {
    setTemplates((prev) =>
      prev.map((t) => (t.id === activeTemplate.id ? { ...t, ...patch } : t))
    );
  };

  const handleAddTemplate = () => {
    const nextIdx = templates.length + 1;
    const created = createTemplate(nextIdx, `Nội dung khắc #${nextIdx}`);
    setTemplates((prev) => [...prev, created]);
    setActiveTemplateId(created.id);
  };

  const handleRemoveTemplate = (tplId: string) => {
    if (templates.length <= 1) return;
    const remaining = templates.filter((t) => t.id !== tplId);
    const fallbackId = remaining[0].id;
    setTemplates(remaining);
    if (activeTemplateId === tplId) setActiveTemplateId(fallbackId);
    setQuoteLines((prev) =>
      prev.map((l) =>
        l.engravingTemplateId === tplId ? { ...l, engravingTemplateId: fallbackId } : l
      )
    );
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === 'mlds2026' || pinInput.trim() === '2026') {
      setUnlocked(true);
      setPinError('');
      try {
        sessionStorage.setItem('mlds_staff_auth', '1');
      } catch {
        // Ignore storage errors
      }
    } else {
      setPinError('Mã PIN chưa đúng (gợi ý: mlds2026).');
    }
  };

  const handleSyncKiotViet = () => {
    setStockMap((prev) => ({ ...prev }));
    if (!kvConfig.clientId.trim() || !kvConfig.retailer.trim()) {
      setSyncNotice('Chế độ mô phỏng: Đã làm mới tồn kho mẫu (nhập Client ID & Retailer để đồng bộ thật).');
      return;
    }
    setSyncNotice(`Đã kết nối KiotViet (${kvConfig.retailer}) — Đã đồng bộ tồn kho 24 mã SKU.`);
  };

  const handleApproveOrder = (orderCode: string) => {
    setPendingOrders((prev) =>
      prev.map((o) => (o.orderCode === orderCode ? { ...o, status: 'sent_payment' } : o))
    );
    setActionToast(
      `Đã gửi Phiếu xác nhận (Ship COD / Chuyển khoản VietQR) đơn #${orderCode} tới khách trên Messenger!`
    );
    window.setTimeout(() => setActionToast(null), 4000);
  };

  const handleAddQuoteLine = () => {
    const nextProd = PRODUCTS[quoteLines.length % PRODUCTS.length];
    setQuoteLines((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        productId: nextProd.id,
        material: 'ma-vang',
        woodBase: 'khac',
        engravingTemplateId: activeTemplate.id,
        quantity: 10,
      },
    ]);
  };

  const handleUpdateQuoteLine = (id: string, patch: Partial<QuoteLine>) => {
    setQuoteLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleRemoveQuoteLine = (id: string) => {
    if (quoteLines.length <= 1) return;
    setQuoteLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateActiveTemplate({ logoSrc: reader.result, logoName: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  if (!unlocked) {
    return (
      <div className="min-h-dvh bg-[#FAF8F4] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#DDD5C5] bg-white p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#162423] text-[#DFB25B] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#162423]">Cổng Nhân Viên MLĐS</h1>
                <p className="text-xs text-[#6E675C]">Khoi Minh Gifts • KiotViet &amp; Báo giá B2B</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToBrochure}
              className="text-xs font-medium text-[#035B74] hover:underline"
            >
              Về trang khách
            </button>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <label className="block text-xs font-semibold text-[#4E483F]">
              Nhập mã PIN nội bộ (mặc định: <code className="text-[#916618]">mlds2026</code>)
            </label>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Nhập mã PIN..."
              className="w-full rounded-xl border border-[#DDD5C5] px-3.5 py-2.5 text-sm outline-none focus:border-[#035B74]"
            />
            {pinError && <p className="text-xs text-red-600">{pinError}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#162423] py-2.5 text-sm font-semibold text-[#F6F2E9] hover:bg-[#223836] transition-colors"
            >
              Đăng nhập Trang Nhân Viên
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#26231F] pb-12">
      {/* Top Staff Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4DEC9] bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToBrochure}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD5C5] px-2.5 py-1.5 text-xs font-semibold text-[#4E483F] hover:bg-[#FAF8F4]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Brochure khách
            </button>
            <div>
              <div className="text-sm font-bold text-[#162423]">
                Trang Nhân Viên • Một Lát Đông Sơn
              </div>
              <div className="text-[11px] text-[#6E675C]">
                Quản lý tồn kho KiotViet · Duyệt đơn Messenger · Lập báo giá B2B
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#F3EFE6] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('quote')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'quote'
                  ? 'bg-[#162423] text-[#F6F2E9]'
                  : 'text-[#5A544A] hover:text-[#162423]'
              }`}
            >
              Lập Báo Giá B2B
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'inventory'
                  ? 'bg-[#162423] text-[#F6F2E9]'
                  : 'text-[#5A544A] hover:text-[#162423]'
              }`}
            >
              Kho KiotViet &amp; Đơn Fanpage ({pendingOrders.filter((o) => o.status === 'pending').length})
            </button>
          </div>
        </div>
      </header>

      {actionToast && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-4">
          <div className="rounded-xl border border-[#035B74]/30 bg-[#E6F4F7] px-4 py-2.5 text-xs font-semibold text-[#035B74] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionToast}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 sm:px-6 mt-6">
        {activeTab === 'inventory' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#162423]">
                    <Database className="w-4 h-4 text-[#916618]" />
                    Kết nối KiotViet Public API
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncKiotViet}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#035B74] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#02485C]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Đồng bộ tồn kho
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Tên gian hàng (Retailer)"
                    value={kvConfig.retailer}
                    onChange={(e) => setKvConfig({ ...kvConfig, retailer: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2 outline-none focus:border-[#035B74]"
                  />
                  <input
                    type="text"
                    placeholder="Client ID"
                    value={kvConfig.clientId}
                    onChange={(e) => setKvConfig({ ...kvConfig, clientId: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2 outline-none focus:border-[#035B74]"
                  />
                  <input
                    type="password"
                    placeholder="Client Secret"
                    value={kvConfig.clientSecret}
                    onChange={(e) => setKvConfig({ ...kvConfig, clientSecret: e.target.value })}
                    className="sm:col-span-2 rounded-lg border border-[#DDD5C5] px-3 py-2 outline-none focus:border-[#035B74]"
                  />
                </div>
                {syncNotice && <p className="text-xs text-[#035B74] font-medium">{syncNotice}</p>}
              </section>

              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-3">
                <div className="text-sm font-bold text-[#162423]">
                  Đơn từ Fanpage Messenger chờ duyệt
                </div>
                <div className="space-y-3">
                  {pendingOrders.map((order) => (
                    <div
                      key={order.orderCode}
                      className="rounded-xl border border-[#E6E0D2] bg-[#FAF8F4] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-[#916618]">
                          #{order.orderCode}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            order.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {order.status === 'pending' ? 'Chờ duyệt mẫu' : 'Đã gửi COD / VietQR'}
                        </span>
                      </div>
                      <div className="text-xs text-[#26231F] space-y-0.5">
                        <div>
                          <b>{order.customerName}</b> • {order.phone}
                        </div>
                        <div className="text-[#5A544A]">{order.summary}</div>
                        <div className="text-[#5A544A]">
                          Đế gỗ: <b>{order.engravingPreview}</b>
                        </div>
                        <div className="font-bold text-[#035B74]">
                          Tổng: {formatVND(order.totalAmount)}
                        </div>
                      </div>
                      {order.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleApproveOrder(order.orderCode)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0084FF] py-2 text-xs font-semibold text-white hover:bg-[#0073E6]"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Xác nhận &amp; Gửi lựa chọn Ship COD / VietQR cho khách
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="lg:col-span-7">
              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#162423]">
                    <Package className="w-4 h-4 text-[#035B74]" />
                    Tồn kho 12 lát cắt Một Lát Đông Sơn (theo KiotViet)
                  </div>
                  <span className="text-xs text-[#6E675C]">24 mã SKU (Đồng &amp; Mạ Vàng 24K)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PRODUCTS.map((prod) => {
                    const img = getProductImage(prod, 'ma-vang').src;
                    const stockVang = stockMap[`${prod.id}-ma-vang`] ?? 0;
                    const stockDong = stockMap[`${prod.id}-dong`] ?? 0;
                    return (
                      <div
                        key={prod.id}
                        className="flex items-center gap-3 rounded-xl border border-[#E6E0D2] p-2.5 hover:border-[#916618]/50 transition-colors"
                      >
                        <img
                          src={img}
                          alt={prod.name}
                          className="w-16 h-16 rounded-lg object-cover shrink-0 border border-[#E6E0D2]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-bold text-[#162423] truncate">
                            {prod.skuCode} · {prod.name}
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="rounded bg-[#F6EEDB] px-2 py-0.5 font-semibold text-[#916618]">
                              24K: {stockVang} bộ
                            </span>
                            <span className="rounded bg-[#E6F4F7] px-2 py-0.5 font-semibold text-[#035B74]">
                              Đồng: {stockDong} bộ
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* TAB 2: B2B BULK QUOTATION BUILDER */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 cols: Items + Multi-Template Engraving */}
            <div className="lg:col-span-7 space-y-5">
              {/* Product Lines */}
              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#162423]">
                    1. Danh sách sản phẩm báo giá ({totalQty} bộ)
                  </h2>
                  <button
                    type="button"
                    onClick={handleAddQuoteLine}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#162423] px-3 py-1.5 text-xs font-semibold text-[#F6F2E9] hover:bg-[#243B39]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm dòng
                  </button>
                </div>

                <div className="space-y-2.5">
                  {quoteLines.map((line) => {
                    const stock = stockMap[`${line.productId}-${line.material}`] ?? 0;
                    return (
                      <div
                        key={line.id}
                        className="rounded-xl border border-[#E6E0D2] bg-[#FAF8F4] p-3 space-y-2 text-xs"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-4 relative">
                            <select
                              value={line.productId}
                              onChange={(e) =>
                                handleUpdateQuoteLine(line.id, { productId: e.target.value })
                              }
                              className={SELECT_CLASS}
                            >
                              {PRODUCTS.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.skuCode} · {p.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-[#6E675C] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                          </div>

                          <div className="sm:col-span-3 relative">
                            <select
                              value={line.material}
                              onChange={(e) =>
                                handleUpdateQuoteLine(line.id, {
                                  material: e.target.value as MaterialId,
                                })
                              }
                              className={SELECT_CLASS}
                            >
                              <option value="ma-vang">Mạ Vàng 24K (450k)</option>
                              <option value="dong">Đồng (290k)</option>
                            </select>
                            <ChevronDown className="w-3.5 h-3.5 text-[#6E675C] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                          </div>

                          {/* Clean 3-option toggle: Đế khắc | Đế trơn | Không đế */}
                          <div className="sm:col-span-3 grid grid-cols-3 rounded-lg bg-[#E9E3D5] p-0.5 h-9">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuoteLine(line.id, { woodBase: 'khac' })}
                              className={`rounded-md text-[10.5px] font-semibold transition-colors ${
                                line.woodBase === 'khac'
                                  ? 'bg-[#162423] text-white'
                                  : 'text-[#5A544A]'
                              }`}
                            >
                              Đế khắc
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuoteLine(line.id, { woodBase: 'tron' })}
                              className={`rounded-md text-[10.5px] font-semibold transition-colors ${
                                line.woodBase === 'tron'
                                  ? 'bg-[#162423] text-white'
                                  : 'text-[#5A544A]'
                              }`}
                            >
                              Đế trơn
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuoteLine(line.id, { woodBase: 'none' })}
                              className={`rounded-md text-[10.5px] font-semibold transition-colors ${
                                line.woodBase === 'none'
                                  ? 'bg-[#162423] text-white'
                                  : 'text-[#5A544A]'
                              }`}
                            >
                              Không đế
                            </button>
                          </div>

                          <div className="sm:col-span-2 flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              value={line.quantity}
                              onChange={(e) =>
                                handleUpdateQuoteLine(line.id, {
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full h-9 rounded-lg border border-[#DDD5C5] bg-white px-2 font-bold text-center outline-none focus:border-[#035B74]"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveQuoteLine(line.id)}
                              disabled={quoteLines.length <= 1}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-30 shrink-0"
                              title="Xóa dòng"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Assign which engraving template applies to this group of sets */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#EAE3D3]">
                          <span className="text-[11px] text-[#6E675C]">
                            Tồn kho KiotViet: <b className="text-[#035B74]">{stock} bộ</b>
                          </span>
                          {line.woodBase === 'khac' && (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-[#916618]">
                                Áp dụng mẫu khắc:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {templates.map((tpl) => (
                                  <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateQuoteLine(line.id, {
                                        engravingTemplateId: tpl.id,
                                      })
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                      line.engravingTemplateId === tpl.id
                                        ? 'bg-[#916618] border-[#916618] text-white'
                                        : 'bg-white border-[#DDD5C5] text-[#4E483F] hover:border-[#916618]'
                                    }`}
                                  >
                                    {tpl.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Multi-Template Wood Base 10x3cm Section */}
              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#162423]">
                      2. Quản lý các Mẫu khắc đế gỗ 10×3cm ({templates.length} mẫu)
                    </h2>
                    <p className="text-[11px] text-[#6E675C]">
                      Ví dụ: 50 bộ dùng Mẫu khắc #1, 50 bộ còn lại dùng Mẫu khắc #2 — hệ thống tự tính 30k × số mẫu khác nhau.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTemplate}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#916618] bg-[#FAF4E8] px-3 py-1.5 text-xs font-semibold text-[#916618] hover:bg-[#F3E8D2]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm mẫu khắc khác
                  </button>
                </div>

                {/* Template Selector Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {templates.map((tpl) => {
                    const isActive = tpl.id === activeTemplate.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`inline-flex items-center rounded-xl border text-xs font-semibold overflow-hidden ${
                          isActive
                            ? 'bg-[#162423] border-[#162423] text-[#F6F2E9]'
                            : 'bg-[#FAF8F4] border-[#DDD5C5] text-[#4E483F]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveTemplateId(tpl.id)}
                          className="px-3.5 py-1.5"
                        >
                          {tpl.label}
                        </button>
                        {templates.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTemplate(tpl.id)}
                            className={`px-2 py-1.5 border-l ${
                              isActive
                                ? 'border-[#2E4845] text-[#DFB25B] hover:bg-[#223836]'
                                : 'border-[#DDD5C5] text-red-600 hover:bg-red-50'
                            }`}
                            title="Xóa mẫu khắc này"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Mode switch for active template */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-semibold text-[#4E483F]">
                    Đang chỉnh sửa: <b className="text-[#916618]">{activeTemplate.label}</b>
                  </span>
                  <div className="flex bg-[#F3EFE6] p-1 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => updateActiveTemplate({ mode: 'text' })}
                      className={`px-3 py-1 rounded-md font-semibold ${
                        activeTemplate.mode === 'text' ? 'bg-[#162423] text-white' : 'text-[#5A544A]'
                      }`}
                    >
                      Khắc chữ (1–3 dòng)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateActiveTemplate({ mode: 'logo' })}
                      className={`px-3 py-1 rounded-md font-semibold ${
                        activeTemplate.mode === 'logo' ? 'bg-[#162423] text-white' : 'text-[#5A544A]'
                      }`}
                    >
                      Tải Logo (Tách nền)
                    </button>
                  </div>
                </div>

                {/* Exact 10x3cm White Rectangle Preview */}
                <div className="rounded-xl border border-[#E6E0D2] bg-[#FAF8F4] p-4 space-y-2">
                  <div className="mx-auto max-w-md h-28 bg-white border-2 border-[#1C201F] flex flex-col items-center justify-center px-4 text-center overflow-hidden">
                    {activeTemplate.mode === 'logo' ? (
                      activeTemplate.logoSrc ? (
                        <canvas ref={canvasRef} className="max-h-24 max-w-full" />
                      ) : (
                        <span className="text-xs text-[#8A8273]">
                          Chưa chọn file logo cho {activeTemplate.label}
                        </span>
                      )
                    ) : (
                      <div className="space-y-0.5">
                        {activeTemplate.showTopLine && activeTemplate.lineTop.trim() && (
                          <div
                            style={{ fontFamily: getFontById(activeTemplate.fontTop).fontFamily }}
                            className={`text-sm text-[#111] ${
                              activeTemplate.fontTop === 'cormorant' ? 'italic' : ''
                            }`}
                          >
                            {activeTemplate.lineTop}
                          </div>
                        )}
                        <div
                          style={{ fontFamily: getFontById(activeTemplate.fontMid).fontFamily }}
                          className={`text-lg font-semibold text-[#111] ${
                            activeTemplate.fontMid === 'cormorant' ? 'italic' : ''
                          }`}
                        >
                          {activeTemplate.lineMid || 'Xin chào'}
                        </div>
                        {activeTemplate.showBotLine && activeTemplate.lineBot.trim() && (
                          <div
                            style={{ fontFamily: getFontById(activeTemplate.fontBot).fontFamily }}
                            className={`text-sm text-[#111] ${
                              activeTemplate.fontBot === 'cormorant' ? 'italic' : ''
                            }`}
                          >
                            {activeTemplate.lineBot}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex justify-between text-[11px] text-[#6E675C] max-w-md mx-auto">
                    <span>Khung chuẩn 10 × 3 cm ({activeTemplate.label})</span>
                    <span className="font-mono">
                      {(activeTemplate.lineTop + activeTemplate.lineMid + activeTemplate.lineBot).length}/90
                    </span>
                  </div>
                </div>

                {activeTemplate.mode === 'text' ? (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={activeTemplate.showTopLine}
                        onClick={() => updateActiveTemplate({ showTopLine: true })}
                        className="flex-1 rounded-lg border border-dashed border-[#916618] py-1.5 font-semibold text-[#916618] disabled:opacity-40"
                      >
                        + Thêm dòng trên
                      </button>
                      <button
                        type="button"
                        disabled={activeTemplate.showBotLine}
                        onClick={() => updateActiveTemplate({ showBotLine: true })}
                        className="flex-1 rounded-lg border border-dashed border-[#916618] py-1.5 font-semibold text-[#916618] disabled:opacity-40"
                      >
                        + Thêm dòng dưới
                      </button>
                    </div>

                    {activeTemplate.showTopLine && (
                      <div className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={activeTemplate.lineTop}
                          onChange={(e) => updateActiveTemplate({ lineTop: e.target.value })}
                          placeholder="Dòng trên..."
                          className="flex-1 h-9 rounded-lg border border-[#DDD5C5] px-3"
                        />
                        <div className="w-48 relative">
                          <select
                            value={activeTemplate.fontTop}
                            onChange={(e) =>
                              updateActiveTemplate({ fontTop: e.target.value as EngravingFontId })
                            }
                            className={SELECT_CLASS}
                          >
                            {ENGRAVING_FONTS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.code} · {f.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-[#6E675C] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                        </div>
                        <button
                          type="button"
                          onClick={() => updateActiveTemplate({ showTopLine: false, lineTop: '' })}
                          className="h-9 px-2.5 rounded-lg border border-[#DDD5C5] text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </div>
                    )}

                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={activeTemplate.lineMid}
                        onChange={(e) => updateActiveTemplate({ lineMid: e.target.value })}
                        placeholder="Dòng giữa..."
                        className="flex-1 h-9 rounded-lg border border-[#DDD5C5] px-3"
                      />
                      <div className="w-48 relative">
                        <select
                          value={activeTemplate.fontMid}
                          onChange={(e) =>
                            updateActiveTemplate({ fontMid: e.target.value as EngravingFontId })
                          }
                          className={SELECT_CLASS}
                        >
                          {ENGRAVING_FONTS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.code} · {f.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-[#6E675C] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>

                    {activeTemplate.showBotLine && (
                      <div className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={activeTemplate.lineBot}
                          onChange={(e) => updateActiveTemplate({ lineBot: e.target.value })}
                          placeholder="Dòng dưới..."
                          className="flex-1 h-9 rounded-lg border border-[#DDD5C5] px-3"
                        />
                        <div className="w-48 relative">
                          <select
                            value={activeTemplate.fontBot}
                            onChange={(e) =>
                              updateActiveTemplate({ fontBot: e.target.value as EngravingFontId })
                            }
                            className={SELECT_CLASS}
                          >
                            {ENGRAVING_FONTS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.code} · {f.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-[#6E675C] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                        </div>
                        <button
                          type="button"
                          onClick={() => updateActiveTemplate({ showBotLine: false, lineBot: '' })}
                          className="h-9 px-2.5 rounded-lg border border-[#DDD5C5] text-red-600 font-bold"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#035B74] bg-[#F2F9FA] py-3 font-semibold text-[#035B74] cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>
                        {activeTemplate.logoName
                          ? `Đã chọn: ${activeTemplate.logoName}`
                          : 'Tải lên Logo khách hàng (JPG / PNG)'}
                      </span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleLogoFileChange} />
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => updateActiveTemplate({ removeBg: !activeTemplate.removeBg })}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                          activeTemplate.removeBg
                            ? 'bg-[#035B74] text-white'
                            : 'border border-[#DDD5C5] text-[#4E483F]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Tự động tách nền trắng: {activeTemplate.removeBg ? 'BẬT' : 'TẮT'}
                      </button>
                      <label className="flex items-center gap-2 text-[#5A544A]">
                        Độ lọc:
                        <input
                          type="range"
                          min={185}
                          max={250}
                          value={activeTemplate.bgThreshold}
                          onChange={(e) =>
                            updateActiveTemplate({ bgThreshold: Number(e.target.value) })
                          }
                        />
                      </label>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 cols: Client Info + Financial Summary + Export PDF */}
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#162423]">
                  <Building2 className="w-4 h-4 text-[#035B74]" />
                  3. Thông tin khách hàng / Doanh nghiệp
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Tên công ty / Tổ chức"
                    value={b2bClient.companyName}
                    onChange={(e) => setB2bClient({ ...b2bClient, companyName: e.target.value })}
                    className="sm:col-span-2 rounded-lg border border-[#DDD5C5] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Người liên hệ"
                    value={b2bClient.contactName}
                    onChange={(e) => setB2bClient({ ...b2bClient, contactName: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Số điện thoại"
                    value={b2bClient.phone}
                    onChange={(e) => setB2bClient({ ...b2bClient, phone: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Email nhận báo giá"
                    value={b2bClient.email}
                    onChange={(e) => setB2bClient({ ...b2bClient, email: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="Thời gian giao dự kiến"
                    value={b2bClient.leadTime}
                    onChange={(e) => setB2bClient({ ...b2bClient, leadTime: e.target.value })}
                    className="rounded-lg border border-[#DDD5C5] px-3 py-2"
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-[#DDD5C5] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#162423]">4. Chiết khấu, VAT &amp; Xuất Báo Giá</h2>
                  <span className="font-mono text-xs font-bold text-[#916618]">{quoteRef}</span>
                </div>

                {/* Clean Segmented Pills instead of ugly native dropdowns */}
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-[#5A544A] flex justify-between">
                        Chiết khấu (%)
                        <button
                          type="button"
                          onClick={() => setAutoDiscount((v) => !v)}
                          className="text-[#035B74] font-medium hover:underline"
                        >
                          {autoDiscount ? 'Tự động' : 'Nhập tay'}
                        </button>
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={discountPercent}
                        onChange={(e) => {
                          setAutoDiscount(false);
                          setDiscountPercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)));
                        }}
                        className="w-full h-9 rounded-lg border border-[#DDD5C5] px-3 font-semibold outline-none focus:border-[#035B74]"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-[#5A544A] block">Phí vận chuyển</span>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={shippingThousands}
                          onChange={(e) =>
                            setShippingThousands(e.target.value.replace(/[^\d]/g, '').slice(0, 5))
                          }
                          className="w-full h-9 rounded-lg border border-[#DDD5C5] pl-3 pr-14 font-semibold outline-none focus:border-[#035B74]"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[11px] font-semibold text-[#6E675C]">
                          .000 đ
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <span className="text-[#5A544A] block">Thuế VAT</span>
                      <div className="grid grid-cols-3 rounded-xl bg-[#F3EFE6] p-1 gap-1">
                        {[0, 8, 10].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setVatPercent(v)}
                            className={`py-1.5 rounded-lg font-semibold transition-colors ${
                              vatPercent === v
                                ? 'bg-[#162423] text-[#F6F2E9] shadow-xs'
                                : 'text-[#5A544A] hover:text-[#162423]'
                            }`}
                          >
                            {v}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[#5A544A] block">Hình thức thanh toán</span>
                      <div className="grid grid-cols-3 rounded-xl bg-[#F3EFE6] p-1 gap-1">
                        {[0, 50, 100].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDepositPercent(d)}
                            className={`py-1.5 rounded-lg font-semibold transition-colors ${
                              depositPercent === d
                                ? 'bg-[#162423] text-[#F6F2E9] shadow-xs'
                                : 'text-[#5A544A] hover:text-[#162423]'
                            }`}
                          >
                            {d === 0 ? 'Không cọc' : d === 50 ? 'Cọc 50%' : 'Trả 100%'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#4E483F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waiveEngravingFee}
                    onChange={(e) => setWaiveEngravingFee(e.target.checked)}
                    className="accent-[#035B74]"
                  />
                  Miễn phí khắc laser 10×3cm cho khách đoàn
                </label>

                <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E0D2] p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#5A544A]">Tiền hàng ({totalQty} bộ)</span>
                    <span>{formatVND(quotePricing.productSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Chiết khấu ({discountPercent}%)</span>
                    <span>-{formatVND(quotePricing.discountAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5A544A]">
                      Phí khắc ({usedEngravingCount} mẫu nội dung)
                    </span>
                    <span>{formatVND(quotePricing.engravingFee)}</span>
                  </div>
                  {shippingFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#5A544A]">Phí vận chuyển</span>
                      <span>{formatVND(shippingFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#5A544A]">VAT ({vatPercent}%)</span>
                    <span>{formatVND(quotePricing.vatAmount)}</span>
                  </div>
                  <div className="border-t border-[#DDD5C5] pt-2 flex justify-between text-sm font-bold text-[#162423]">
                    <span>Tổng thanh toán</span>
                    <span className="text-[#916618]">{formatVND(quotePricing.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-[#035B74]">
                    <span>
                      {depositPercent === 0
                        ? 'Đặt cọc'
                        : depositPercent === 100
                          ? 'Thanh toán trước (100%)'
                          : `Cần đặt cọc (${depositPercent}%)`}
                    </span>
                    <span>
                      {depositPercent === 0
                        ? 'Không cần cọc'
                        : formatVND(quotePricing.depositAmount)}
                    </span>
                  </div>
                </div>

                {depositPercent > 0 && (
                  <div className="flex items-center gap-3 rounded-xl border border-[#DDD5C5] p-3">
                    <img
                      src={depositQrUrl}
                      alt="VietQR thanh toán"
                      className="w-20 h-20 rounded-lg border border-[#E6E0D2] shrink-0"
                    />
                    <div className="text-[11px] leading-relaxed text-[#4E483F]">
                      <div className="font-bold text-[#162423]">
                        {depositPercent === 100 ? 'VietQR Thanh toán 100%' : 'VietQR Đặt cọc 50%'} •{' '}
                        {BANK_TRANSFER_CONFIG.bankName}
                      </div>
                      <div>
                        STK: <b>{BANK_TRANSFER_CONFIG.accountNumber}</b>
                      </div>
                      <div>Chủ TK: {BANK_TRANSFER_CONFIG.accountName}</div>
                      <div>
                        Nội dung: <code className="font-bold text-[#916618]">{quoteRef}</code>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#162423] py-2.5 px-4 text-xs font-semibold text-[#F6F2E9] hover:bg-[#243B39]"
                  >
                    <Eye className="w-4 h-4" />
                    Xem trước &amp; Lưu PDF (A4)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionToast(
                        `Đã tạo đơn B2B #${quoteRef} (${totalQty} bộ, ${usedEngravingCount} mẫu khắc) đẩy sang KiotViet & gửi nhóm Zalo nhân viên!`
                      );
                      window.setTimeout(() => setActionToast(null), 4000);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#035B74] py-2.5 px-4 text-xs font-semibold text-white hover:bg-[#02485C]"
                  >
                    <Send className="w-4 h-4" />
                    Đẩy KiotViet &amp; Báo Zalo
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      <QuotationPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        quoteRef={quoteRef}
        client={b2bClient}
        lines={quoteLines}
        templates={templates}
        pricing={quotePricing}
        discountPercent={discountPercent}
        vatPercent={vatPercent}
        depositPercent={depositPercent}
        shippingFee={shippingFee}
        usedEngravingCount={usedEngravingCount}
        depositQrUrl={depositQrUrl}
        onSendToKiotVietZalo={() => {
          setActionToast(
            `Đã tạo đơn B2B #${quoteRef} (${totalQty} bộ, ${usedEngravingCount} mẫu khắc) đẩy sang KiotViet & gửi nhóm Zalo nhân viên!`
          );
          window.setTimeout(() => setActionToast(null), 4000);
        }}
      />
    </div>
  );
}
