import { invokeEdgeFunction } from "../edgeFunctions";

export interface PaddleCheckoutResponse {
  success: boolean;
  checkoutUrl?: string;
  transactionId?: string;
  environment?: "sandbox";
  error?: string;
}

/**
 * Starts a server-created Paddle Sandbox checkout.
 * The server resolves the package price and coin amount; the client
 * cannot choose an arbitrary price or request a wallet credit.
 */
export async function createPaddleCoinCheckout(
  packageKey: string,
): Promise<PaddleCheckoutResponse> {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(packageKey)) {
    return { success: false, error: "Invalid coin package." };
  }

  try {
    const { data, error } = await invokeEdgeFunction<Record<string, unknown>>(
      "paddle-checkout",
      { body: { packageKey } },
    );

    if (error) {
      return { success: false, error: error.message };
    }

    if (!data || typeof data !== "object") {
      return { success: false, error: "Invalid Paddle checkout response." };
    }

    return {
      success: data.success === true,
      checkoutUrl:
        typeof data.checkoutUrl === "string" ? data.checkoutUrl : undefined,
      transactionId:
        typeof data.transactionId === "string" ? data.transactionId : undefined,
      environment: data.environment === "sandbox" ? "sandbox" : undefined,
      error: typeof data.error === "string" ? data.error : undefined,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unable to start Paddle checkout.",
    };
  }
}
