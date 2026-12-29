import QRCode from "qrcode";

export interface QrisGenerationInput {
  orderRef: string;
  bookingCode: string;
  amount: number;
  customerName: string;
}

export interface QrisPayloadResult {
  qrisString: string;
  qrDataUrl: string;
  provider: "MIDTRANS_SANDBOX" | "LOCAL_QRIS_SANDBOX";
}

export function buildQrisString(input: QrisGenerationInput): string {
  // EMVCo QRIS structured payload for Sandbox Simulator & demo clarity
  const amountStr = String(Math.round(input.amount));
  return [
    "000201",
    "010212",
    "26580016ID.CO.GORCAHAYA.QRIS",
    `0118${input.orderRef.slice(0, 18).padEnd(18, "0")}`,
    "52047941",
    "5303360",
    `54${String(amountStr.length).padStart(2, "0")}${amountStr}`,
    "5802ID",
    "5917GOR CAHAYA KENDAL",
    "6006KENDAL",
    `62${String(input.bookingCode.length + 4).padStart(2, "0")}01${String(input.bookingCode.length).padStart(2, "0")}${input.bookingCode}`,
    "6304GCK1",
  ].join("");
}

export async function generateQrisImage(qrisString: string): Promise<string> {
  return QRCode.toDataURL(qrisString, {
    width: 260,
    margin: 2,
    color: {
      dark: "#18181B",
      light: "#FFFFFF",
    },
  });
}

export async function createQrisOrder(input: QrisGenerationInput): Promise<QrisPayloadResult> {
  const qrisString = buildQrisString(input);
  const qrDataUrl = await generateQrisImage(qrisString);
  const provider = process.env.MIDTRANS_SERVER_KEY
    ? "MIDTRANS_SANDBOX"
    : "LOCAL_QRIS_SANDBOX";

  return {
    qrisString,
    qrDataUrl,
    provider,
  };
}
