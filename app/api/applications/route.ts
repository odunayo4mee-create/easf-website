import { NextResponse } from "next/server";
import { sendApplicationEmail } from "@/lib/email";
import { submitApplication } from "@/lib/firebase-service";
import {
  verifyPaystackTransaction,
  isPaymentReferenceUsed,
} from "@/lib/paystack";
import type { ApplicationData } from "@/types/application-types";

export async function POST(request: Request) {
  try {
    const data = (await request.json()) as ApplicationData;

    if (!data.fullName || !data.email) {
      return NextResponse.json(
        { success: false, error: "Missing required application fields." },
        { status: 400 },
      );
    }

    if (!data.paymentReference) {
      return NextResponse.json(
        {
          success: false,
          error: "Application fee payment is required before submitting.",
        },
        { status: 400 },
      );
    }

    // Verify payment reference validity and prevent reuse
    const isUsed = await isPaymentReferenceUsed(data.paymentReference);
    if (isUsed) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This payment reference has already been used for another application.",
        },
        { status: 400 },
      );
    }

    const verification = await verifyPaystackTransaction(data.paymentReference);
    if (!verification.success || verification.status !== "verified") {
      return NextResponse.json(
        {
          success: false,
          error: `Payment verification failed: ${verification.error || "Unverified reference"}`,
        },
        { status: 400 },
      );
    }

    // Attach verified payment metadata
    data.paymentAmount = verification.amount;
    data.paymentDate = verification.paidAt;
    data.paymentStatus = "verified";
    data.paymentDescription =
      verification.paymentDescription ||
      "Admission Form (₦5,000) + Acceptance Fee (₦20,500)";

    const firestoreResult = await submitApplication(data);
    if (!firestoreResult.success) {
      return NextResponse.json(
        { success: false, error: firestoreResult.error },
        { status: 500 },
      );
    }

    const emailResult = await sendApplicationEmail(data);
    if (!emailResult.success) {
      return NextResponse.json(
        { success: false, error: emailResult.error },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      applicationId: firestoreResult.applicationId,
      email: {
        sentFrom: emailResult.sentFrom,
        applicantFrom: emailResult.applicantFrom,
        info: emailResult.info,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown server error",
      },
      { status: 500 },
    );
  }
}
