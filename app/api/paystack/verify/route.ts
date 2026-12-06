import { NextResponse } from "next/server";
import {
  verifyPaystackTransaction,
  isPaymentReferenceUsed,
  type PaystackPaymentType,
} from "@/lib/paystack";

async function handleVerify(
  reference: string | null | undefined,
  paymentType: PaystackPaymentType
) {
  if (!reference) {
    return NextResponse.json(
      { success: false, error: "Payment reference is required." },
      { status: 400 }
    );
  }

  if (paymentType === "application") {
    const isUsed = await isPaymentReferenceUsed(reference);
    if (isUsed) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This payment reference has already been submitted with another application.",
        },
        { status: 400 }
      );
    }
  }

  const verification = await verifyPaystackTransaction(reference, paymentType);

  if (!verification.success || verification.status !== "verified") {
    return NextResponse.json(
      {
        success: false,
        error:
          verification.error ||
          `Payment could not be verified (status: ${verification.status})`,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    payment: verification,
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    const typeParam = searchParams.get("type");
    const paymentType: PaystackPaymentType =
      typeParam === "donation" ? "donation" : "application";

    return await handleVerify(reference, paymentType);
  } catch (error) {
    console.error("API /api/paystack/verify error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const reference = body.reference || body.trxref;
    const paymentType: PaystackPaymentType =
      body.type === "donation" ? "donation" : "application";

    return await handleVerify(reference, paymentType);
  } catch (error) {
    console.error("API /api/paystack/verify POST error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
