import 'dotenv/config';
import express from 'express';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-secret');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'mlds_secret_2026';
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN || '';
const PUBLIC_WEB_URL = (process.env.PUBLIC_WEB_URL || 'https://www.khoiminhcst.vn').replace(/\/$/, '');
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET || 'mlds_internal_secret_2026';

// Zalo Bot Manager (VNG)
const ZALO_BOT_TOKEN = process.env.ZALO_BOT_TOKEN || '';
const ZALO_STAFF_GROUP_ID = process.env.ZALO_STAFF_GROUP_ID || '';

// KiotViet Public API (Chặng 2)
const KIOTVIET_RETAILER = process.env.KIOTVIET_RETAILER || '';
const KIOTVIET_CLIENT_ID = process.env.KIOTVIET_CLIENT_ID || '';
const KIOTVIET_CLIENT_SECRET = process.env.KIOTVIET_CLIENT_SECRET || '';

// Cấu hình VietQR Techcombank (khớp src/data/catalog.ts)
const BANK_CONFIG = {
  bankId: 'TCB',
  accountNumber: '8866992001',
  accountName: 'NGUYỄN QUANG HUY',
  accountNameAscii: 'NGUYEN QUANG HUY',
};

// Danh sách 12 lát cắt Một Lát Đông Sơn (khớp src/data/catalog.ts)
const PRODUCTS = [
  { id: 'mat-troi', sku: 'MLDS-01', name: '01. Mặt Trời', image: 'mat-troi-vang-24k.jpg', meaning: 'Tượng trưng cho ánh sáng, nguồn sống và khởi đầu hanh thông.' },
  { id: 'com-moi', sku: 'MLDS-02', name: '02. Cơm Mới', image: 'com-moi-vang-24k.jpg', meaning: 'Gợi nhắc sự đủ đầy, ấm no và lòng tri ân cội nguồn.' },
  { id: 'hop-nhat', sku: 'MLDS-03', name: '03. Hợp Nhất', image: 'hop-nhat-vang-24k.jpg', meaning: 'Biểu tượng của sự gắn kết, đồng lòng và hợp tác bền vững.' },
  { id: 'dat-troi', sku: 'MLDS-04', name: '04. Đất Trời', image: 'dat-troi-dong.jpg', meaning: 'Thể hiện sự cân bằng âm dương, vững chãi và trường tồn.' },
  { id: 'nay-no', sku: 'MLDS-05', name: '05. Nảy Nở', image: 'nay-no-dong.jpg', meaning: 'Mang ý nghĩa sinh sôi, phát triển và cơ hội mới.' },
  { id: 'giao-hoa', sku: 'MLDS-06', name: '06. Giao Hòa', image: 'giao-hoa-vang-24k.jpg', meaning: 'Tôn vinh sự hài hòa giữa con người, thiên nhiên và văn hóa.' },
  { id: 'sinh-soi', sku: 'MLDS-07', name: '07. Sinh Sôi', image: 'sinh-soi-vang-24k.jpg', meaning: 'Biểu trưng cho tài lộc nảy nở và năng lượng tích cực.' },
  { id: 'su-song', sku: 'MLDS-08', name: '08. Sự Sống', image: 'su-song-vang-24k.jpg', meaning: 'Nhịp sống bền bỉ và sức vươn lên mạnh mẽ qua hàng nghìn năm.' },
  { id: 'sung-tuc', sku: 'MLDS-09', name: '09. Sung Túc', image: 'sung-tuc-vang-24k.jpg', meaning: 'Lời chúc gia đạo sung túc, an khang và thịnh vượng.' },
  { id: 'thuan-phat', sku: 'MLDS-10', name: '10. Thuận Phát', image: 'thuan-phat-vang-24k.jpg', meaning: 'Lời chúc công việc thuận buồm xuôi gió, sự nghiệp phát đạt.' },
  { id: 'tot-tuoi', sku: 'MLDS-11', name: '11. Tốt Tươi', image: 'tot-tuoi-vang-24k.jpg', meaning: 'Tượng trưng cho sức khỏe dồi dào, tươi mới và bình an.' },
  { id: 'tu-do', sku: 'MLDS-12', name: '12. Tự Do', image: 'tu-do-vang-24k.jpg', meaning: 'Cánh chim Lạc sải cánh vươn xa, khát vọng tự do và bứt phá.' },
];

// Lưu tạm đơn hàng trong bộ nhớ (nên thay bằng Database / Google Sheet khi chạy thật)
const ordersStore = new Map();

// ============================================================================
// 1. META MESSENGER WEBHOOK
// ============================================================================

// Xác thực Webhook với Meta (Bước 3)
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✅ Meta Webhook verified successfully');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// Nhận tin nhắn & sự kiện bấm nút từ Messenger
app.post('/webhook', async (req, res) => {
  const body = req.body;
  if (body.object !== 'page') return res.sendStatus(404);

  // Phản hồi 200 OK ngay để Meta không retry
  res.status(200).send('EVENT_RECEIVED');

  for (const entry of body.entry || []) {
    for (const event of entry.messaging || []) {
      const senderPsid = event.sender?.id;
      if (!senderPsid || event.message?.is_echo) continue;

      try {
        if (event.message?.text) {
          await handleIncomingText(senderPsid, event.message.text);
        } else if (event.postback?.payload) {
          await handlePostback(senderPsid, event.postback.payload);
        }
      } catch (err) {
        console.error('❌ Webhook error:', err);
      }
    }
  }
});

async function handleIncomingText(psid, text) {
  const lower = text.toLowerCase();

  // Nếu khách hỏi xem mẫu / giá / chào hỏi -> gửi 2 dải Carousel (6 + 6) đủ 12 sản phẩm
  if (
    lower.includes('mẫu') ||
    lower.includes('giá') ||
    lower.includes('sản phẩm') ||
    lower.includes('xem') ||
    lower.includes('đông sơn') ||
    lower.includes('tư vấn') ||
    lower.includes('chào') ||
    lower.includes('hi') ||
    lower.includes('hello')
  ) {
    await sendText(
      psid,
      'Dạ em chào anh/chị! Bộ sưu tập Một Lát Đông Sơn gồm 12 lát cắt hoa văn (Đồng 290.000đ • Đồng Mạ Vàng 24K 450.000đ). Anh/chị lướt xem và bấm "Tự khắc & Đặt mẫu này" để thiết kế đế gỗ 10×3cm ngay trong chat nhé 👇'
    );
    await send12ProductsCarousel(psid);
    return;
  }

  // Nếu khách nhắn thông tin nhận hàng (có số điện thoại)
  if (/0\d{8,10}/.test(text.replace(/\s+/g, ''))) {
    await sendText(
      psid,
      '✅ Em đã ghi nhận thông tin nhận hàng của anh/chị! Nhân viên bên em sẽ kiểm tra mẫu khắc và gửi ngay Phiếu xác nhận đơn (Ship COD / Chuyển khoản VietQR) trong ít phút ạ.'
    );
    return;
  }

  // Mặc định trả lời thân thiện kèm nút xem 12 mẫu
  await sendButtons(
    psid,
    'Dạ anh/chị cần xem bảng mẫu Một Lát Đông Sơn hay cần nhân viên tư vấn quà tặng theo dịp ạ?',
    [{ type: 'postback', title: 'Xem đủ 12 mẫu & Giá', payload: 'SHOW_CATALOG' }]
  );
}

async function handlePostback(psid, payload) {
  if (payload === 'SHOW_CATALOG' || payload === 'ADD_MORE') {
    await send12ProductsCarousel(psid);
    return;
  }

  if (payload.startsWith('MEANING:')) {
    const prodId = payload.split(':')[1];
    const prod = PRODUCTS.find((p) => p.id === prodId);
    if (prod) {
      await sendImage(psid, `${PUBLIC_WEB_URL}/images/products/${prod.image}`);
      await sendButtons(
        psid,
        `*${prod.name} (${prod.sku})*\n• Kích thước: Bookmark 12 × 3 cm · Đế gỗ 10 × 3 cm\n• Phiên bản: Đồng 290.000đ | Mạ Vàng 24K 450.000đ\n• Ý nghĩa: ${prod.meaning}`,
        [
          {
            type: 'web_url',
            title: 'Tự khắc & Đặt mẫu này',
            url: `${PUBLIC_WEB_URL}/?mode=messenger&product=${prod.id}&psid=${psid}`,
            webview_height_ratio: 'tall', // Giữ dạng Popup 3/4 trên Android
            messenger_extensions: true,
            fallback_url: `${PUBLIC_WEB_URL}/?mode=messenger&product=${prod.id}&psid=${psid}`, // Fallback mượt trên iPhone / Safari
          },
        ]
      );
    }
    return;
  }

  if (payload.startsWith('ENTER_SHIPPING:')) {
    await sendText(
      psid,
      'Dạ anh/chị nhắn giúp em: Họ tên + Số điện thoại + Địa chỉ nhận hàng nhé ạ!'
    );
    return;
  }

  if (payload.startsWith('PAY_COD:')) {
    const orderCode = payload.split(':')[1];
    const order = ordersStore.get(orderCode) || {
      orderCode,
      psid,
      totalAmount: 930000,
      summary: '02 × Mặt Trời (Mạ Vàng 24K) + Đế khắc 10×3cm',
      customerText: 'Khách hàng Messenger',
    };
    order.paymentMethod = 'COD';
    order.status = 'CONFIRMED_COD';
    ordersStore.set(orderCode, order);

    const kvOrderCode = await createKiotVietOrder(order);
    await notifyZaloGroup(order, kvOrderCode);

    await sendText(
      psid,
      `✅ Đã chốt đơn #${orderCode} (Thanh toán Ship COD ${formatVnd(order.totalAmount)} khi nhận hàng). Bên em đã chuyển xưởng khắc đế gỗ và sẽ báo tiến độ giao hàng ngay tại đây ạ!`
    );
    return;
  }

  if (payload.startsWith('PAY_VIETQR:')) {
    const orderCode = payload.split(':')[1];
    const order = ordersStore.get(orderCode) || {
      orderCode,
      psid,
      totalAmount: 930000,
      summary: '02 × Mặt Trời (Mạ Vàng 24K) + Đế khắc 10×3cm',
    };
    order.paymentMethod = 'VIETQR';
    order.status = 'WAITING_PAYMENT';
    ordersStore.set(orderCode, order);

    const qrUrl = buildVietQrUrl(order.totalAmount, orderCode);
    await sendImage(psid, qrUrl);
    await sendText(
      psid,
      `Anh/chị quét mã VietQR ở trên để chuyển khoản:\n• Ngân hàng: Techcombank\n• STK: ${BANK_CONFIG.accountNumber} (${BANK_CONFIG.accountName})\n• Số tiền: ${formatVnd(order.totalAmount)}\n• Nội dung CK: ${orderCode}\n\nHệ thống tự động xác nhận trong 1–3 phút sau khi tiền vào ạ!`
    );
  }
}

// ============================================================================
// 2. API NỘI BỘ (POPUP WEBVIEW / TRANG NHÂN VIÊN / ĐỌC EMAIL GAS / KIOTVIET)
// ============================================================================

// Popup Webview (?mode=messenger) gọi API này khi khách bấm "Xác nhận"
app.post('/api/popup-confirm', async (req, res) => {
  const { psid, woodBase = 'khac', summary, totalAmount, pdfUrl = '' } = req.body;
  if (!psid) return res.status(400).json({ error: 'Missing psid' });

  const isEngraved = woodBase === 'khac';
  const finalAmount = totalAmount ?? (isEngraved ? 480000 : 450000);
  const finalSummary =
    summary ||
    (isEngraved
      ? '01 × Mặt Trời (Mạ Vàng 24K) + Đế khắc 10×3cm'
      : '01 × Mặt Trời (Mạ Vàng 24K) + Đế gỗ trơn');

  const orderCode = `MLDS${Date.now().toString().slice(-6)}`;
  ordersStore.set(orderCode, {
    orderCode,
    psid,
    woodBase,
    summary: finalSummary,
    totalAmount: finalAmount,
    pdfUrl: isEngraved ? pdfUrl : '',
    status: 'PENDING_STAFF_REVIEW',
  });

  await sendButtons(
    psid,
    `✅ Em đã lưu mẫu #${orderCode} (${finalSummary})!\nAnh/chị muốn chọn thêm mẫu nữa hay nhập thông tin nhận hàng luôn ạ?`,
    [
      { type: 'postback', title: '+ Chọn thêm mẫu nữa', payload: 'ADD_MORE' },
      { type: 'postback', title: '📝 Nhập thông tin nhận hàng', payload: `ENTER_SHIPPING:${orderCode}` },
    ]
  );

  res.json({ ok: true, orderCode });
});

// Trang Nhân Viên bấm "Xác nhận đơn" -> Gửi Phiếu xác nhận (COD / VietQR) cho khách
app.post('/api/staff/confirm-order', async (req, res) => {
  if (req.headers['x-api-secret'] !== INTERNAL_API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { psid, orderCode, summary, customerText, totalAmount, pdfUrl } = req.body;
  if (!psid || !orderCode) return res.status(400).json({ error: 'Missing psid or orderCode' });

  ordersStore.set(orderCode, {
    orderCode,
    psid,
    summary,
    customerText,
    totalAmount,
    pdfUrl,
    status: 'AWAITING_PAYMENT_CHOICE',
  });

  await sendButtons(
    psid,
    `PHIẾU XÁC NHẬN ĐƠN #${orderCode}\n• ${summary}\n• Nhận hàng: ${customerText}\n• Tổng thanh toán: ${formatVnd(totalAmount)}\n\nAnh/chị chọn hình thức thanh toán bên dưới nhé:`,
    [
      { type: 'postback', title: '1. Xác nhận & Ship COD', payload: `PAY_COD:${orderCode}` },
      { type: 'postback', title: '2. Chuyển khoản VietQR', payload: `PAY_VIETQR:${orderCode}` },
    ]
  );

  res.json({ ok: true });
});

// Google Apps Script (đọc Email biến động số dư) gọi về khi tiền đã vào
app.post('/api/payment-webhook', async (req, res) => {
  if (req.headers['x-api-secret'] !== INTERNAL_API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { orderCode, amountReceived } = req.body;
  const order = ordersStore.get(orderCode);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (Number(amountReceived) < Number(order.totalAmount)) {
    return res.status(400).json({ error: 'Amount less than order total' });
  }

  order.status = 'PAID';
  order.amountReceived = amountReceived;

  // 1. Đẩy đơn & Sổ quỹ lên KiotViet
  const kvOrderCode = await createKiotVietOrder(order);
  // 2. Báo nhóm Zalo nhân viên nhận đơn kèm file PDF 10x3cm
  await notifyZaloGroup(order, kvOrderCode);
  // 3. Nhắn xác nhận cho khách trên Messenger
  await sendText(
    order.psid,
    `🎉 Hệ thống đã nhận được ${formatVnd(amountReceived)} cho đơn #${orderCode}! Đơn hàng đã được lên hệ thống và chuyển xuống xưởng khắc đế gỗ rồi ạ.`
  );

  res.json({ ok: true, kvOrderCode });
});

// KiotViet bắn Webhook khi kho đổi trạng thái đơn -> Báo tiến độ qua Messenger (kể cả quá 24h)
app.post('/api/kiotviet-webhook', async (req, res) => {
  res.status(200).json({ ok: true });
  const { psid, orderCode, statusLabel } = req.body || {};
  if (!psid || !statusLabel) return;

  await callSendApi({
    recipient: { id: psid },
    messaging_type: 'MESSAGE_TAG',
    tag: 'POST_PURCHASE_UPDATE',
    message: {
      text: `📦 Cập nhật đơn hàng #${orderCode}: Trạng thái hiện tại là "${statusLabel}". Cảm ơn anh/chị đã tin chọn Một Lát Đông Sơn!`,
    },
  });
});

// ============================================================================
// 3. HELPERS: MESSENGER SEND API, ZALO BOT (VNG), KIOTVIET & VIETQR
// ============================================================================

async function send12ProductsCarousel(psid) {
  const toElements = (slice) =>
    slice.map((p) => ({
      title: `${p.name} (${p.sku})`,
      subtitle: 'Đồng 290.000đ • Mạ Vàng 24K 450.000đ',
      image_url: `${PUBLIC_WEB_URL}/images/products/${p.image}`,
      buttons: [
        {
          type: 'web_url',
          title: 'Tự khắc & Đặt mẫu này',
          url: `${PUBLIC_WEB_URL}/?mode=messenger&product=${p.id}&psid=${psid}`,
          webview_height_ratio: 'tall', // Giữ dạng Popup 3/4 trên Android
          messenger_extensions: true,
          fallback_url: `${PUBLIC_WEB_URL}/?mode=messenger&product=${p.id}&psid=${psid}`, // Fallback mượt trên iPhone / Safari
        },
        {
          type: 'postback',
          title: 'Xem ý nghĩa hoa văn',
          payload: `MEANING:${p.id}`,
        },
      ],
    }));

  // Gửi 2 dải (6 + 6) để hiển thị đủ 12 sản phẩm vượt giới hạn 10 thẻ của Messenger
  await sendGenericTemplate(psid, toElements(PRODUCTS.slice(0, 6)));
  await sendGenericTemplate(psid, toElements(PRODUCTS.slice(6, 12)));
}

async function sendGenericTemplate(psid, elements) {
  return callSendApi({
    recipient: { id: psid },
    messaging_type: 'RESPONSE',
    message: {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'generic',
          image_aspect_ratio: 'square',
          elements,
        },
      },
    },
  });
}

async function sendButtons(psid, text, buttons) {
  return callSendApi({
    recipient: { id: psid },
    messaging_type: 'RESPONSE',
    message: {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'button',
          text,
          buttons,
        },
      },
    },
  });
}

async function sendText(psid, text) {
  return callSendApi({
    recipient: { id: psid },
    messaging_type: 'RESPONSE',
    message: { text },
  });
}

async function sendImage(psid, url) {
  return callSendApi({
    recipient: { id: psid },
    messaging_type: 'RESPONSE',
    message: {
      attachment: {
        type: 'image',
        payload: { url, is_reusable: true },
      },
    },
  });
}

async function callSendApi(payload) {
  if (!PAGE_ACCESS_TOKEN) {
    console.log('[Mock Messenger Send]', JSON.stringify(payload).slice(0, 200));
    return;
  }
  const res = await fetch(
    `https://graph.facebook.com/v21.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    console.error('❌ Messenger API error:', await res.text());
  }
}

// Gửi đơn & File PDF 10x3cm vào Nhóm Zalo Nhân Viên qua Zalo Bot Manager (VNG)
async function notifyZaloGroup(order, kvOrderCode) {
  if (!ZALO_BOT_TOKEN || !ZALO_STAFF_GROUP_ID) {
    console.log('[Mock Zalo Group Notify]', order.orderCode, kvOrderCode);
    return;
  }

  const text = [
    `🔔 ĐƠN MỚI ĐÃ XÁC NHẬN • #${order.orderCode}`,
    `• Mã KiotViet: ${kvOrderCode || 'Chờ đồng bộ'}`,
    `• Khách hàng: ${order.customerText || 'Khách Messenger'}`,
    `• Sản phẩm: ${order.summary}`,
    `• Đế gỗ: ${order.woodBase === 'tron' ? 'Đế gỗ trơn (Không khắc)' : 'Đế khắc laser 10×3cm'}`,
    `• Thanh toán: ${order.paymentMethod === 'COD' ? 'Ship COD' : 'Đã CK'} (${formatVnd(order.totalAmount)})`,
  ].join('\n');

  await fetch(`https://bot-api.zaloplatforms.com/bot${ZALO_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: ZALO_STAFF_GROUP_ID, text }),
  });

  if (order.woodBase !== 'tron' && order.pdfUrl) {
    await fetch(`https://bot-api.zaloplatforms.com/bot${ZALO_BOT_TOKEN}/sendFile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: ZALO_STAFF_GROUP_ID,
        file_url: order.pdfUrl,
        file_name: `${order.orderCode}_BanIn_10x3cm.pdf`,
        caption: `File khắc 10×3cm đơn #${order.orderCode}`,
      }),
    });
  }
}

// Đẩy đơn sang KiotViet Public API (Chặng 2)
async function createKiotVietOrder(order) {
  if (!KIOTVIET_CLIENT_ID || !KIOTVIET_CLIENT_SECRET || !KIOTVIET_RETAILER) {
    return `DEMO-KV-${order.orderCode.slice(-4)}`;
  }

  const tokenRes = await fetch('https://id.kiotviet.vn/connect/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: KIOTVIET_CLIENT_ID,
      client_secret: KIOTVIET_CLIENT_SECRET,
      scopes: 'PublicApi.Access',
    }),
  });
  const { access_token } = await tokenRes.json();

  // Gọi POST https://public.kiotapi.com/orders với header Retailer & Bearer token
  const kvRes = await fetch('https://public.kiotapi.com/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Retailer: KIOTVIET_RETAILER,
      Authorization: `Bearer ${access_token}`,
    },
    body: JSON.stringify({
      branchId: 0, // Thay bằng branchId thực tế trên KiotViet
      description: `Đơn Fanpage #${order.orderCode} - ${order.summary}`,
      totalPayment: order.paymentMethod === 'COD' ? 0 : order.totalAmount,
      orderDetails: [], // Map sang productId trên KiotViet
    }),
  });
  const kvData = await kvRes.json();
  return kvData?.code || `KV-${order.orderCode.slice(-4)}`;
}

function buildVietQrUrl(amount, orderCode) {
  const params = new URLSearchParams({
    amount: String(Math.max(0, Math.round(amount))),
    addInfo: orderCode,
    accountName: BANK_CONFIG.accountNameAscii,
  });
  return `https://img.vietqr.io/image/${BANK_CONFIG.bankId}-${BANK_CONFIG.accountNumber}-qr_only.png?${params.toString()}`;
}

function formatVnd(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`;
}

app.listen(PORT, () => {
  console.log(`🚀 MLĐS Webhook Server đang chạy tại http://localhost:${PORT}`);
});
