import { NextResponse } from "next/server";
import { firestore } from "@/lib/firebase";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import { APPLICATION_FEE_CONFIG } from "@/types/application-types";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature");

    if (!verifyPaystackWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { success: false, error: "Invalid Paystack webhook signature." },
        { status: 401 }
      );
    }

    const event = JSON.parse(rawBody);

    if (event?.event === "charge.success" && event?.data) {
      const data = event.data;
      const reference = String(data.reference || "").trim();

      if (reference && firestore) {
        const metadata = data.metadata || {};
        const paymentType =
          metadata.payment_type === "donation" ||
          reference.startsWith("EASF-DON-")
            ? "donation"
            : "application";

        const amountInNaira = (data.amount || 0) / 100;

        await firestore
          .collection("payments")
          .doc(reference)
          .set(
            {
              reference,
              amount: amountInNaira,
              currency: (data.currency || "NGN").toUpperCase(),
              email: data.customer?.email || "",
              fullName: metadata.fullName || "",
              phone: metadata.phone || data.customer?.phone || "",
              channel: data.channel || "card",
              paidAt: data.paid_at || new Date().toISOString(),
              paymentType,
              paymentDescription:
                metadata.payment_description ||
                metadata.purpose ||
                (paymentType === "donation"
                  ? "EASF Scholarship Donation"
                  : APPLICATION_FEE_CONFIG.description),
              status: "verified",
              webhookReceivedAt: new Date().toISOString(),
            },
            { merge: true }
          );
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (error) {
    console.error("API /api/paystack/webhook error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Webhook error",
      },
      { status: 500 }
    );
  }
}
