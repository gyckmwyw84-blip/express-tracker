import crypto from "node:crypto";

const KDNIAO_URL = "https://api.kdniao.com/Ebusiness/EbusinessOrderHandle.aspx";

const CARRIER_NAMES: Record<string, string> = {
  SF: "顺丰速运",
  YTO: "圆通速递",
  ZTO: "中通快递",
  YD: "韵达快递",
  STO: "申通快递",
  JD: "京东物流",
  JTSD: "极兔速递",
  EMS: "邮政 EMS",
  DBL: "德邦快递",
  HTKY: "百世快递",
  YZPY: "邮政快递包裹",
};

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

function signRequest(requestData: string, apiKey: string): string {
  const md5Hex = crypto.createHash("md5").update(requestData + apiKey, "utf8").digest("hex");
  return Buffer.from(md5Hex, "utf8").toString("base64");
}

async function callKdniao(
  ebusinessId: string,
  apiKey: string,
  requestType: string,
  payload: Record<string, unknown>
) {
  const RequestData = JSON.stringify(payload);
  const DataSign = signRequest(RequestData, apiKey);
  const body = [
    `RequestData=${encodeURIComponent(RequestData)}`,
    `EBusinessID=${encodeURIComponent(ebusinessId)}`,
    `RequestType=${encodeURIComponent(requestType)}`,
    `DataSign=${encodeURIComponent(DataSign)}`,
    `DataType=2`,
  ].join("&");

  const res = await fetch(KDNIAO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body,
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { Success: false, Reason: `快递鸟返回非 JSON 响应 (HTTP ${res.status})` };
  }
}

function guessShipperCode(code: string): string {
  const upper = code.toUpperCase();
  if (upper.startsWith("SF")) return "SF";
  if (upper.startsWith("JD")) return "JD";
  if (upper.startsWith("YT")) return "YTO";
  if (upper.startsWith("ZT") || upper.startsWith("75") || upper.startsWith("78") || upper.startsWith("73")) return "ZTO";
  if (upper.startsWith("YD") || upper.startsWith("43") || upper.startsWith("46")) return "YD";
  if (upper.startsWith("ST") || upper.startsWith("77")) return "STO";
  if (upper.startsWith("JT")) return "JTSD";
  if (upper.startsWith("EMS") || upper.startsWith("11") || upper.startsWith("98")) return "EMS";
  if (upper.startsWith("DP")) return "DBL";
  return "";
}

function extractPickupCode(text: string): string {
  const shelf = text.match(/(?:取件码|取货码|提货码|凭|编号|货架号)?\s*[:：]?\s*([A-Za-z]?\d{1,3}-\d{1,3}-\d{2,5})/i);
  if (shelf) return shelf[1].toUpperCase();
  const code = text.match(/(?:取件码|取货码|提货码|验证码|取件密码|凭码|凭)\s*[:：为是]?\s*([A-Za-z0-9-]{4,12})/i);
  if (code) return code[1].toUpperCase();
  return "";
}

function extractEtaFromTraces(timeline: Array<{ time: string; desc: string }>): string {
  for (const node of timeline) {
    const desc = node.desc || "";
    // 例如："预计在【23日晚上】到达【无锡市】"
    const bracketed = desc.match(/预计(?:在|于)?\s*【([^】]+)】\s*(前)?(到达|送达|派送)(?:\s*【([^】]+)】)?/);
    if (bracketed) {
      const timeStr = bracketed[1].trim();
      const before = bracketed[2] || "";
      const action = bracketed[3];
      const place = bracketed[4] ? ` ${bracketed[4].trim()}` : "";
      return `${timeStr}${before}${action}${place}`;
    }
    // 例如："预计明天18:00前送达" / "预计12月24日到达"
    const plain = desc.match(/预计(?:在|于)?\s*([^，。；,!！]{2,20}?)(前)?(送达|到达|派送)/);
    if (plain) {
      return `${plain[1].trim()}${plain[2] || ""}${plain[3]}`;
    }
  }
  return "";
}

function mapStateText(state: string, stateEx: string): { status: string; statusText: string } {
  if (stateEx === "202" || stateEx === "302" || stateEx === "311") {
    return { status: "arrived_station", statusText: "已到驿站" };
  }
  switch (state) {
    case "0":
      return { status: "in_transit", statusText: "暂无轨迹" };
    case "1":
      return { status: "in_transit", statusText: "已揽收" };
    case "2":
      return { status: stateEx === "201" ? "delivering" : "in_transit", statusText: stateEx === "201" ? "派送中" : "运输中" };
    case "3":
      return { status: "signed", statusText: "已签收" };
    case "4":
      return { status: "in_transit", statusText: "问题件" };
    default:
      return { status: "in_transit", statusText: "运输中" };
  }
}

export default async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: CORS_HEADERS,
    });
  }

  const ebusinessId = Netlify.env.get("KDNIAO_EBUSINESS_ID") || "";
  const apiKey = Netlify.env.get("KDNIAO_API_KEY") || "";
  if (!ebusinessId || !apiKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "服务端尚未配置快递鸟环境变量 (KDNIAO_EBUSINESS_ID / KDNIAO_API_KEY)" }),
      { status: 500, headers: CORS_HEADERS }
    );
  }

  let trackingNo = "";
  let customerName = "";
  let shipperCode = "";
  let receiveProvince = "";
  let receiveCity = "";
  try {
    const body = await req.json();
    trackingNo = String(body.trackingNo || "").trim().toUpperCase();
    customerName = String(body.customerName || "").trim();
    shipperCode = String(body.shipperCode || "").trim().toUpperCase();
    receiveProvince = String(body.receiveProvince || "").trim();
    receiveCity = String(body.receiveCity || "").trim();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "请求格式错误" }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  if (!trackingNo) {
    return new Response(JSON.stringify({ ok: false, error: "请输入快递单号" }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  // 1. 识别快递公司编码（优先调 2002 单号识别，失败则回退前缀识别）
  if (!shipperCode) {
    const recog = await callKdniao(ebusinessId, apiKey, "2002", { LogisticCode: trackingNo });
    if (recog?.Success && Array.isArray(recog.Shippers) && recog.Shippers.length > 0) {
      shipperCode = String(recog.Shippers[0].ShipperCode || "").toUpperCase();
    } else {
      shipperCode = guessShipperCode(trackingNo);
    }
  }

  // 2. 优先使用 8001（在途监控，500单按单计费更省额度） -> 8002（快递查询） -> 1002（基础免费）
  const basePayload: Record<string, string> = { LogisticCode: trackingNo };
  if (shipperCode) basePayload.ShipperCode = shipperCode;
  if (customerName) basePayload.CustomerName = customerName;

  let data: any = null;
  let usedType = "";
  let lastReason = "";

  for (const rt of ["8001", "8002", "1002"]) {
    const res = await callKdniao(ebusinessId, apiKey, rt, basePayload);
    if (res?.Success) {
      data = res;
      usedType = rt;
      break;
    }
    lastReason = res?.Reason || "接口调用失败";
  }

  if (!data) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: lastReason || "快递鸟查询失败（请确认实名认证与接口套餐已生效）",
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const finalShipper = String(data.ShipperCode || shipperCode || "").toUpperCase();
  const carrier = CARRIER_NAMES[finalShipper] || finalShipper || "快递包裹";
  const rawTraces = Array.isArray(data.Traces) ? data.Traces : [];
  const timeline = rawTraces
    .map((t: any) => ({
      time: String(t.AcceptTime || ""),
      desc: String(t.AcceptStation || ""),
    }))
    .reverse();

  const latestDesc = timeline[0]?.desc || "";
  const state = String(data.State ?? "");
  const stateEx = String(data.StateEx ?? "");
  let { status, statusText } = mapStateText(state, stateEx);

  // 自动识别是否已到达驿站/快递柜并提取取件码
  const pickupCode = extractPickupCode(latestDesc);
  const isStationKeyword = /驿站|快递柜|丰巢|菜鸟|兔喜|代收点|取件码|待取件/.test(latestDesc);
  if (status === "arrived_station" || (isStationKeyword && pickupCode)) {
    status = "arrived_station";
    statusText = "已到驿站";
  }

  // 3. 若未到驿站且未签收，调用 6006「预计到达时间」专属接口获取精准送达时间
  let etaText = String(data.DeliveryTime || data.EstimatedDeliveryTime || data.ExpectTime || "").trim();
  if (status !== "arrived_station" && status !== "signed" && receiveProvince && receiveCity && finalShipper) {
    const etaPayload: Record<string, string> = {
      ShipperCode: finalShipper,
      LogisticCode: trackingNo,
      ReceiveProvince: receiveProvince,
      ReceiveCity: receiveCity,
    };
    if (customerName) etaPayload.ReceivePhone = customerName;

    const etaRes = await callKdniao(ebusinessId, apiKey, "6006", etaPayload);
    if (etaRes?.Success && etaRes?.Data?.DeliveryTime) {
      const dt = String(etaRes.Data.DeliveryTime).trim();
      const hour = String(etaRes.Data.Hour || "").trim();
      etaText = hour ? `${dt}（约 ${hour}）` : dt;
    }
  }
  if (!etaText) {
    etaText = extractEtaFromTraces(timeline);
  }

  return new Response(
    JSON.stringify({
      ok: true,
      requestType: usedType,
      trackingNo,
      shipperCode: finalShipper,
      carrier,
      status,
      statusText,
      pickupCode,
      etaText,
      timeline,
    }),
    { status: 200, headers: CORS_HEADERS }
  );
};
