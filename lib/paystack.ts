import crypto from "crypto";
import { firestore } from "./firebase";
import { APPLICATION_FEE_CONFIG } from "@/types/application-types";

export const DEFAULT_APPLICATION_FEE = APPLICATION_FEE_CONFIG.totalFee; // 25,500 NGN
export const MIN_DONATION_AMOUNT = 500; // 500 NGN

export const FEE_BREAKDOWN = {
  admissionForm: APPLICATION_FEE_CONFIG.admissionFormFee, // 5,000
  acceptanceFee: APPLICATION_FEE_CONFIG.acceptanceFee, // 20,500
  total: APPLICATION_FEE_CONFIG.totalFee, // 25,500
  description: APPLICATION_FEE_CONFIG.description,
};

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getApplicationFee(): number {
  const envFee =
    process.env.NEXT_PUBLIC_APPLICATION_FEE ||
    process.env.PAYSTACK_APPLICATION_FEE;
  const parsed = Number(envFee);
  return !isNaN(parsed) && parsed > 0 ? parsed : DEFAULT_APPLICATION_FEE;
}

export function getPaystackSecretKey(): string {
  return process.env.PAYSTACK_SECRET_KEY || "";
}

export function getPaystackPublicKey(): string {
  return process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || "";
}

export type PaystackPaymentType = "application" | "donation";

export interface PaystackInitParams {
  email: string;
  fullName: string;
  phone?: string;
  amountInNaira?: number;
  reference?: string;
  callbackUrl?: string;
  paymentType?: PaystackPaymentType;
  frequency?: "one-time" | "monthly";
  mode?: "inline" | "redirect";
}

export interface PaystackInitResponse {
  success: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  reference: string;
  amount: number;
  isMock?: boolean;
  error?: string;
}

export interface PaystackVerifyResult {
  success: boolean;
  status: "verified" | "failed" | "abandoned" | "pending";
  reference: string;
  amount: number; // in Naira
  currency?: string;
  email: string;
  fullName?: string;
  phone?: string;
  paidAt: string;
  channel?: string;
  paymentDescription?: string;
  paymentType?: PaystackPaymentType;
  isMock?: boolean;
  error?: string;
}

/**
 * Generates a unique, traceable EASF Paystack transaction reference
 */
export function generatePaystackReference(
  paymentType: PaystackPaymentType = "application"
): string {
  const prefix = paymentType === "donation" ? "EASF-DON" : "EASF";
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${Date.now()}-${randomPart}`;
}

/**
 * Initializes a transaction with Paystack.
 * - Fails closed in production if PAYSTACK_SECRET_KEY is not configured.
 * - In "inline" mode, returns server-authoritative amount & fresh unused reference so
 *   PaystackPop.setup (v1/inline.js) does not hit a Duplicate Transaction Reference error.
 * - In "redirect" mode, calls Paystack /transaction/initialize to generate an authorization_url.
 */
export async function initializePaystackTransaction(
  params: PaystackInitParams
): Promise<PaystackInitResponse> {
  const secretKey = getPaystackSecretKey();
  const publicKey = getPaystackPublicKey();
  const paymentType: PaystackPaymentType = params.paymentType || "application";
  const mode = params.mode || "redirect";

  // Application fee amount is always authoritative from server configuration
  const amountInNaira =
    paymentType === "donation"
      ? Math.round(Number(params.amountInNaira) || 0)
      : getApplicationFee();

  if (paymentType === "donation" && amountInNaira < MIN_DONATION_AMOUNT) {
    return {
      success: false,
      reference: "",
      amount: amountInNaira,
      error: `Minimum donation amount is ₦${MIN_DONATION_AMOUNT.toLocaleString()}.`,
    };
  }

  const reference =
    params.reference || generatePaystackReference(paymentType);

  // Never allow mock mode in production
  if (!secretKey) {
    if (isProductionEnv()) {
      console.error(
        "[Paystack] Critical: PAYSTACK_SECRET_KEY is missing in production."
      );
      return {
        success: false,
        reference,
        amount: amountInNaira,
        error:
          "Payment gateway is not configured on the server. Please contact support.",
      };
    }

    console.warn(
      "[Paystack] PAYSTACK_SECRET_KEY is not configured. Running in local development mock mode."
    );
    return {
      success: true,
      reference,
      amount: amountInNaira,
      isMock: true,
    };
  }

  // For Paystack v1 inline popup, do NOT pre-register the reference on /transaction/initialize
  // (doing both causes "Duplicate Transaction Reference" in v1/inline.js).
  if (mode === "inline") {
    if (!publicKey) {
      return {
        success: false,
        reference,
        amount: amountInNaira,
        error: "Paystack public key is not configured.",
      };
    }
    return {
      success: true,
      reference,
      amount: amountInNaira,
    };
  }

  try {
    const amountInKobo = Math.round(amountInNaira * 100);

    const isDonation = paymentType === "donation";
    const description = isDonation
      ? `EASF Scholarship Donation (${params.frequency === "monthly" ? "Monthly" : "One-time"})`
      : APPLICATION_FEE_CONFIG.description;

    const customFields = isDonation
      ? [
          {
            display_name: "Donor Name",
            variable_name: "donor_name",
            value: params.fullName,
          },
          {
            display_name: "Payment Type",
            variable_name: "payment_type",
            value: "Donation",
          },
          {
            display_name: "Frequency",
            variable_name: "frequency",
            value: params.frequency === "monthly" ? "Monthly" : "One-time",
          },
        ]
      : [
          {
            display_name: "Applicant Name",
            variable_name: "applicant_name",
            value: params.fullName,
          },
          {
            display_name: "Phone Number",
            variable_name: "phone_number",
            value: params.phone || "",
          },
          {
            display_name: "Payment Description",
            variable_name: "payment_description",
            value: APPLICATION_FEE_CONFIG.description,
          },
          {
            display_name: "Admission Form Fee",
            variable_name: "admission_form_fee",
            value: "₦5,000",
          },
          {
            display_name: "Acceptance Fee",
            variable_name: "acceptance_fee",
            value: "₦20,500",
          },
          {
            display_name: "Total Amount",
            variable_name: "total_amount",
            value: `₦${amountInNaira.toLocaleString()}`,
          },
        ];

    const payload = {
      email: params.email,
      amount: amountInKobo,
      reference,
      callback_url: params.callbackUrl,
      currency: "NGN",
      metadata: {
        fullName: params.fullName,
        phone: params.phone,
        payment_type: paymentType,
        purpose: description,
        payment_description: isDonation
          ? description
          : "Admission Form Fee (₦5,000) and Acceptance Fee (₦20,500) paid together",
        ...(isDonation
          ? { frequency: params.frequency || "one-time" }
          : {
              fee_breakdown: {
                admission_form: APPLICATION_FEE_CONFIG.admissionFormFee,
                acceptance_fee: APPLICATION_FEE_CONFIG.acceptanceFee,
                total: amountInNaira,
              },
            }),
        custom_fields: customFields,
      },
    };

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok || !data.status) {
      return {
        success: false,
        reference,
        amount: amountInNaira,
        error: data.message || "Failed to initialize Paystack transaction",
      };
    }

    return {
      success: true,
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      reference: data.data.reference || reference,
      amount: amountInNaira,
    };
  } catch (error) {
    console.error("[Paystack] Error initializing transaction:", error);
    return {
      success: false,
      reference,
      amount: amountInNaira,
      error:
        error instanceof Error
          ? error.message
          : "Network error contacting Paystack",
    };
  }
}

/**
 * Verifies a transaction with Paystack using the Secret Key.
 * Enforces currency (NGN), minimum expected fee, and payment type separation.
 */
export async function verifyPaystackTransaction(
  reference: string,
  expectedType: PaystackPaymentType = "application"
): Promise<PaystackVerifyResult> {
  if (!reference || typeof reference !== "string") {
    return {
      success: false,
      status: "failed",
      reference: "",
      amount: 0,
      email: "",
      paidAt: "",
      error: "Invalid transaction reference",
    };
  }

  const cleanReference = reference.trim();
  const secretKey = getPaystackSecretKey();

  // Never allow mock verification in production
  if (!secretKey) {
    if (isProductionEnv()) {
      console.error(
        "[Paystack] Critical: PAYSTACK_SECRET_KEY is missing in production during verification."
      );
      return {
        success: false,
        status: "failed",
        reference: cleanReference,
        amount: 0,
        email: "",
        paidAt: "",
        error:
          "Payment verification is unavailable: server key is not configured.",
      };
    }

    console.warn(
      "[Paystack] PAYSTACK_SECRET_KEY is not configured. Simulating verification in local development."
    );
    const mockAmount =
      expectedType === "donation" ? MIN_DONATION_AMOUNT : getApplicationFee();
    return {
      success: true,
      status: "verified",
      reference: cleanReference,
      amount: mockAmount,
      currency: "NGN",
      email: "applicant@easf.org",
      fullName: "Sample Applicant",
      paidAt: new Date().toISOString(),
      channel: "card",
      paymentType: expectedType,
      paymentDescription:
        expectedType === "donation"
          ? "EASF Scholarship Donation"
          : APPLICATION_FEE_CONFIG.description,
      isMock: true,
    };
  }

  try {
    const res = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanReference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    );

    const json = await res.json();

    if (!res.ok || !json.status) {
      return {
        success: false,
        status: "failed",
        reference: cleanReference,
        amount: 0,
        email: "",
        paidAt: "",
        error: json.message || "Verification failed with Paystack",
      };
    }

    const data = json.data;

    if (data.status !== "success") {
      return {
        success: false,
        status: data.status === "abandoned" ? "abandoned" : "failed",
        reference: cleanReference,
        amount: data.amount ? data.amount / 100 : 0,
        email: data.customer?.email || "",
        paidAt: data.paid_at || "",
        error: `Transaction was not successful (status: ${data.status})`,
      };
    }

    const currency = (data.currency || "").toUpperCase();
    const amountInNaira = (data.amount || 0) / 100;
    const metadata = data.metadata || {};
    const txPaymentType: PaystackPaymentType =
      metadata.payment_type === "donation" ||
      cleanReference.startsWith("EASF-DON-")
        ? "donation"
        : "application";

    // Enforce currency check
    if (currency !== "NGN") {
      return {
        success: false,
        status: "failed",
        reference: cleanReference,
        amount: amountInNaira,
        currency,
        email: data.customer?.email || "",
        paidAt: data.paid_at || "",
        error: `Invalid payment currency (${currency}). Expected NGN.`,
      };
    }

    // Prevent cross-using a donation reference as an application fee reference (and vice versa)
    if (txPaymentType !== expectedType) {
      return {
        success: false,
        status: "failed",
        reference: cleanReference,
        amount: amountInNaira,
        currency,
        email: data.customer?.email || "",
        paidAt: data.paid_at || "",
        error:
          expectedType === "application"
            ? "This reference belongs to a donation and cannot be used for a scholarship application."
            : "This reference is not a donation transaction.",
      };
    }

    // Enforce exact minimum required fee for applications
    if (expectedType === "application") {
      const requiredFee = getApplicationFee();
      if (amountInNaira < requiredFee) {
        return {
          success: false,
          status: "failed",
          reference: cleanReference,
          amount: amountInNaira,
          currency,
          email: data.customer?.email || "",
          paidAt: data.paid_at || "",
          error: `Insufficient payment amount: expected ₦${requiredFee.toLocaleString()} NGN, but transaction was ₦${amountInNaira.toLocaleString()} NGN.`,
        };
      }
    }

    const fullName =
      metadata.fullName ||
      metadata.custom_fields?.find(
        (f: { variable_name: string; value: string }) =>
          f.variable_name === "applicant_name" ||
          f.variable_name === "donor_name"
      )?.value ||
      "";
    const phone =
      metadata.phone ||
      metadata.custom_fields?.find(
        (f: { variable_name: string; value: string }) =>
          f.variable_name === "phone_number"
      )?.value ||
      data.customer?.phone ||
      "";

    const paymentDescription =
      metadata.payment_description ||
      metadata.purpose ||
      metadata.custom_fields?.find(
        (f: { variable_name: string; value: string }) =>
          f.variable_name === "payment_description"
      )?.value ||
      (expectedType === "donation"
        ? "EASF Scholarship Donation"
        : APPLICATION_FEE_CONFIG.description);

    const verifyResult: PaystackVerifyResult = {
      success: true,
      status: "verified",
      reference: cleanReference,
      amount: amountInNaira,
      currency,
      email: data.customer?.email || "",
      fullName,
      phone,
      paidAt: data.paid_at || new Date().toISOString(),
      channel: data.channel || "card",
      paymentType: txPaymentType,
      paymentDescription,
    };

    // Store verified payment in Firestore payments collection for audit and reuse-prevention
    try {
      if (firestore) {
        await firestore
          .collection("payments")
          .doc(cleanReference)
          .set(
            {
              reference: cleanReference,
              amount: amountInNaira,
              currency: verifyResult.currency,
              email: verifyResult.email,
              fullName: verifyResult.fullName,
              phone: verifyResult.phone,
              channel: verifyResult.channel,
              paidAt: verifyResult.paidAt,
              paymentType: txPaymentType,
              paymentDescription: verifyResult.paymentDescription,
              status: "verified",
              verifiedAt: new Date().toISOString(),
            },
            { merge: true }
          );
      }
    } catch (dbErr) {
      console.warn(
        "[Paystack] Non-critical warning saving payment record:",
        dbErr
      );
    }

    return verifyResult;
  } catch (error) {
    console.error("[Paystack] Error verifying transaction:", error);
    return {
      success: false,
      status: "failed",
      reference: cleanReference,
      amount: 0,
      email: "",
      paidAt: "",
      error:
        error instanceof Error
          ? error.message
          : "Error contacting Paystack verification API",
    };
  }
}

/**
 * Verifies the Paystack webhook HMAC SHA-512 signature.
 */
export function verifyPaystackWebhookSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const secretKey = getPaystackSecretKey();
  if (!secretKey || !signature) return false;

  const expectedHash = crypto
    .createHmac("sha512", secretKey)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHash, "utf8");
  const receivedBuf = Buffer.from(signature, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Checks if a payment reference was already used for an application in Firestore
 */
export async function isPaymentReferenceUsed(
  reference: string
): Promise<boolean> {
  if (!reference) return false;
  const cleanRef = reference.trim();

  try {
    if (!firestore) return false;

    const [paymentDoc, appSnapshot] = await Promise.all([
      firestore.collection("payments").doc(cleanRef).get(),
      firestore
        .collection("applications")
        .where("paymentReference", "==", cleanRef)
        .limit(1)
        .get(),
    ]);

    if (paymentDoc.exists && paymentDoc.data()?.used === true) {
      return true;
    }

    return !appSnapshot.empty;
  } catch (error) {
    console.error("[Paystack] Error checking payment reference usage:", error);
    // Fail closed in production if Firestore cannot be reached
    if (isProductionEnv()) {
      throw new Error("Unable to validate payment reference status.");
    }
    return false;
  }
}
