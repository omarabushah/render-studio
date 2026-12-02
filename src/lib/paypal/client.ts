import {
  getPayPalApiBase,
  getPayPalClientId,
  getPayPalClientSecret,
} from '@/lib/paypal/config';

interface PayPalAccessTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface PayPalCreateOrderResult {
  id: string;
  status: string;
}

export interface PayPalCaptureResult {
  id: string;
  status: string;
  purchase_units?: Array<{
    payments?: {
      captures?: Array<{
        id: string;
        status: string;
        amount?: { currency_code: string; value: string };
      }>;
    };
    custom_id?: string;
  }>;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
    return cachedToken.value;
  }

  const clientId = getPayPalClientId();
  if (!clientId) {
    throw new Error('NEXT_PUBLIC_PAYPAL_CLIENT_ID is not configured');
  }

  const credentials = Buffer.from(`${clientId}:${getPayPalClientSecret()}`).toString(
    'base64',
  );

  const response = await fetch(`${getPayPalApiBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`PayPal auth failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as PayPalAccessTokenResponse;
  cachedToken = {
    value: data.access_token,
    expiresAt: now + data.expires_in * 1000,
  };
  return data.access_token;
}

export async function createPayPalCheckoutOrder(input: {
  amountUsd: number;
  customId: string;
  description: string;
}): Promise<PayPalCreateOrderResult> {
  const token = await getAccessToken();
  const amount = input.amountUsd.toFixed(2);

  const response = await fetch(`${getPayPalApiBase()}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: input.customId,
          custom_id: input.customId,
          description: input.description,
          amount: {
            currency_code: 'USD',
            value: amount,
          },
        },
      ],
      application_context: {
        shipping_preference: 'NO_SHIPPING',
        user_action: 'PAY_NOW',
      },
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`PayPal create order failed (${response.status}): ${body.slice(0, 200)}`);
  }

  return (await response.json()) as PayPalCreateOrderResult;
}

export async function capturePayPalCheckoutOrder(
  paypalOrderId: string,
): Promise<PayPalCaptureResult> {
  const token = await getAccessToken();

  const response = await fetch(
    `${getPayPalApiBase()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`PayPal capture failed (${response.status}): ${body.slice(0, 200)}`);
  }

  return (await response.json()) as PayPalCaptureResult;
}

export function extractCaptureDetails(capture: PayPalCaptureResult): {
  captureId: string;
  amountUsd: number;
  currency: string;
  customId: string | null;
} {
  const unit = capture.purchase_units?.[0];
  const paymentCapture = unit?.payments?.captures?.[0];

  if (!paymentCapture?.id || paymentCapture.status !== 'COMPLETED') {
    throw new Error('PayPal capture is not completed');
  }

  const value = paymentCapture.amount?.value;
  const currency = paymentCapture.amount?.currency_code ?? 'USD';
  const amountUsd = value ? Number.parseFloat(value) : Number.NaN;

  if (!Number.isFinite(amountUsd)) {
    throw new Error('PayPal capture amount is invalid');
  }

  return {
    captureId: paymentCapture.id,
    amountUsd,
    currency,
    customId: unit?.custom_id ?? null,
  };
}
