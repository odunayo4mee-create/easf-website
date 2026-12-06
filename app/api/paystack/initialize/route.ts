import { NextResponse } from "next/server";
import {
  initializePaystackTransaction,
  getPaystackPublicKey,
  type PaystackPaymentType,
} from "@/lib/paystack";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      email,
      fullName,
      phone,
      callbackUrl,
      mode,
      paymentType,
      amount,
      frequency,
    } = body;

    const resolvedType: PaystackPaymentType =
      paymentType === "donation" ? "donation" : "application";

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "A valid email address is required." },
        { status: 400 }
      );
    }

    if (resolvedType === "application" && (!fullName || !String(fullName).trim())) {
      return NextResponse.json(
        { success: false, error: "Full name and email are required." },
        { status: 400 }
      );
    }

    const result = await initializePaystackTransaction({
      email: email.trim(),
      fullName: fullName ? String(fullName).trim() : "EASF Donor",
      phone: phone ? String(phone).trim() : "",
      amountInNaira: resolvedType === "donation" ? Number(amount) : undefined,
      callbackUrl,
      paymentType: resolvedType,
      frequency: frequency === "monthly" ? "monthly" : "one-time",
      mode: mode === "inline" ? "inline" : "redirect",
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Initialization failed" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      authorizationUrl: result.authorizationUrl,
      accessCode: result.accessCode,
      reference: result.reference,
      amount: result.amount,
      publicKey: getPaystackPublicKey(),
      isMock: result.isMock,
    });
  } catch (error) {
    console.error("API /api/paystack/initialize error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
