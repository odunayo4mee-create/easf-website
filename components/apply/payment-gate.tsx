"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  ShieldCheck,
  CreditCard,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import type { PaymentVerificationDetails } from "@/types/application-types";
import { APPLICATION_FEE_CONFIG } from "@/types/application-types";

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: {
        key: string;
        email: string;
        amount: number;
        currency?: string;
        ref: string;
        metadata?: Record<string, unknown>;
        callback: (response: { reference: string }) => void;
        onClose: () => void;
      }) => {
        openIframe: () => void;
      };
    };
  }
}

type Props = {
  applicationFee?: number;
  onPaymentVerified: (details: PaymentVerificationDetails) => void;
};

export default function PaymentGate({
  applicationFee = APPLICATION_FEE_CONFIG.totalFee,
  onPaymentVerified,
}: Props) {
  const [mode, setMode] = useState<"pay" | "verify">("pay");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [existingRef, setExistingRef] = useState("");
  const [loading, setLoading] = useState(false);

  // Load Paystack Inline JS dynamically
  useEffect(() => {
    if (typeof window === "undefined" || window.PaystackPop) return;

    const existingScript = document.querySelector(
      'script[src="https://js.paystack.co/v1/inline.js"]'
    );
    if (existingScript) return;

    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    script.onerror = () => {
      console.warn(
        "Failed to load Paystack inline script; redirect flow will be used as fallback."
      );
    };
    document.body.appendChild(script);
  }, []);

  const verifyReference = useCallback(
    async (ref: string) => {
      if (!ref.trim()) {
        toast.error("Please enter a valid payment reference.");
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(
          `/api/paystack/verify?reference=${encodeURIComponent(ref.trim())}`
        );
        const data = await res.json();

        if (!res.ok || !data.success) {
          throw new Error(data.error || "Payment verification failed");
        }

        const verifiedPayment: PaymentVerificationDetails = {
          reference: data.payment.reference,
          amount: data.payment.amount,
          email: data.payment.email,
          fullName: data.payment.fullName || fullName,
          phone: data.payment.phone || phone,
          paidAt: data.payment.paidAt,
          channel: data.payment.channel,
          currency: data.payment.currency || "NGN",
          status: "verified",
          paymentDescription:
            data.payment.paymentDescription ||
            APPLICATION_FEE_CONFIG.description,
        };

        // Persist to localStorage for accidental browser reload
        try {
          localStorage.setItem(
            "easf_payment_verification",
            JSON.stringify(verifiedPayment)
          );
        } catch (e) {
          console.warn("Could not save payment to localStorage", e);
        }

        // Clean reference params from the URL so reloads don't re-trigger verification
        if (typeof window !== "undefined" && window.location.search) {
          window.history.replaceState({}, "", window.location.pathname);
        }

        toast.success("Payment verified! Application form unlocked.");
        onPaymentVerified(verifiedPayment);
      } catch (err: unknown) {
        console.error(err);
        toast.error(
          err instanceof Error
            ? err.message
            : "Could not verify payment reference. Please check and try again."
        );
      } finally {
        setLoading(false);
      }
    },
    [fullName, phone, onPaymentVerified]
  );

  // Check URL query parameters for reference (if returning from Paystack redirect)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get("reference") || urlParams.get("trxref");
    if (!ref) return;

    const timer = setTimeout(() => {
      toast.info("Verifying your payment from Paystack...");
      void verifyReference(ref);
    }, 0);

    return () => clearTimeout(timer);
  }, [verifyReference]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const canUseInline = Boolean(
        typeof window !== "undefined" && window.PaystackPop
      );
      const cleanCallbackUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}`
          : undefined;

      // 1. Initialize transaction parameters on backend
      const res = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          callbackUrl: cleanCallbackUrl,
          paymentType: "application",
          mode: canUseInline ? "inline" : "redirect",
        }),
      });

      const initData = await res.json();

      if (!res.ok || !initData.success) {
        throw new Error(initData.error || "Failed to initialize payment");
      }

      // Handle mock/dev mode when no Paystack keys are set (non-production only)
      if (initData.isMock) {
        toast.info("Running in demo mode: Simulating successful payment...");
        setTimeout(() => {
          verifyReference(initData.reference);
        }, 1200);
        return;
      }

      const { reference, publicKey, authorizationUrl, amount } = initData;
      const serverAmount = Number(amount) || applicationFee;

      // 2. Open Paystack Inline Popup if script & publicKey are ready
      if (window.PaystackPop && publicKey) {
        const handler = window.PaystackPop.setup({
          key: publicKey,
          email: email.trim(),
          amount: Math.round(serverAmount * 100),
          currency: "NGN",
          ref: reference,
          metadata: {
            fullName: fullName.trim(),
            phone: phone.trim(),
            payment_type: "application",
            purpose: APPLICATION_FEE_CONFIG.description,
            payment_description:
              "Admission Form Fee (₦5,000) and Acceptance Fee (₦20,500) paid together",
            custom_fields: [
              {
                display_name: "Applicant Name",
                variable_name: "applicant_name",
                value: fullName.trim(),
              },
              {
                display_name: "Phone Number",
                variable_name: "phone_number",
                value: phone.trim(),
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
                value: `₦${serverAmount.toLocaleString()}`,
              },
            ],
          },
          callback: (response) => {
            toast.success("Payment processed! Verifying transaction...");
            verifyReference(response.reference);
          },
          onClose: () => {
            setLoading(false);
            toast.info("Payment popup was closed. Click 'Pay' to try again.");
          },
        });

        handler.openIframe();
      } else if (authorizationUrl) {
        // Fallback: Redirect to Paystack standard checkout page
        window.location.href = authorizationUrl;
      } else {
        throw new Error(
          "Paystack public key is missing and no checkout URL was returned."
        );
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : "Payment initialization failed. Please try again."
      );
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-card rounded-3xl shadow-xl p-8 md:p-12 border border-border/40">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <div className="w-16 h-16 bg-primary/10 text-primary dark:text-gold rounded-3xl mx-auto flex items-center justify-center mb-6">
          <ShieldCheck className="w-9 h-9" />
        </div>
        <h2 className="font-heading text-3xl md:text-4xl font-bold mb-3">
          Admission & Acceptance Fee
        </h2>
        <p className="text-muted-foreground text-base md:text-lg">
          To proceed with your scholarship application, applicants are required to pay the{" "}
          <span className="font-semibold text-foreground">Admission Form Fee</span> (₦5,000) and{" "}
          <span className="font-semibold text-foreground">Acceptance Fee</span> (₦20,500) together in a single transaction.
        </p>
      </div>

      {/* Itemized Fee Breakdown Card */}
      <div className="max-w-xl mx-auto mb-8 bg-gradient-to-br from-primary/5 via-primary/[0.02] to-amber-500/5 rounded-2xl p-6 border border-primary/10 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Fee Breakdown
          </span>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400 text-xs font-medium rounded-full">
            <Lock className="w-3.5 h-3.5" />
            Paystack Secured
          </div>
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-foreground">1. Admission Form Fee</span>
            <span className="font-semibold text-foreground">₦5,000</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-foreground">2. Acceptance Fee</span>
            <span className="font-semibold text-foreground">₦20,500</span>
          </div>
          <div className="pt-2.5 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-bold text-base text-foreground">Total Combined Payment</span>
              <p className="text-xs text-muted-foreground">
                Payment Description: Admission Form (₦5,000) + Acceptance Fee (₦20,500)
              </p>
            </div>
            <div className="sm:text-right">
              <span className="text-2xl sm:text-3xl font-bold text-primary dark:text-gold">
                ₦{applicationFee.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground ml-1">NGN</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="flex justify-center mb-8">
        <div className="inline-flex p-1.5 bg-muted rounded-full text-sm font-medium">
          <button
            type="button"
            onClick={() => setMode("pay")}
            className={`px-6 py-2 rounded-full transition-all ${mode === "pay"
              ? "bg-white dark:bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Pay Application Fee
          </button>
          <button
            type="button"
            onClick={() => setMode("verify")}
            className={`px-6 py-2 rounded-full transition-all ${mode === "verify"
              ? "bg-white dark:bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            Already Paid? Verify
          </button>
        </div>
      </div>

      {mode === "pay" ? (
        <form onSubmit={handlePay} className="max-w-xl mx-auto space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Full Name <span className="text-destructive">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Adebayo Ogunlesi"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              disabled={loading}
              className="h-12"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Email Address <span className="text-destructive">*</span>
            </label>
            <Input
              type="email"
              placeholder="e.g. adebayo@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              className="h-12"
            />
            <p className="text-xs text-muted-foreground">
              Your payment receipt and application link will be sent to this email.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Phone Number <span className="text-muted-foreground">(Optional)</span>
            </label>
            <Input
              type="tel"
              placeholder="e.g. 08012345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
              className="h-12"
            />
          </div>

          <div className="pt-4">
            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-gold hover:bg-amber-500 text-primary font-semibold text-lg py-6 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <RotateCcw className="w-5 h-5 animate-spin" />
                  Processing with Paystack...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  Pay ₦{applicationFee.toLocaleString()} via Paystack
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </Button>
            <p className="text-center text-xs text-muted-foreground mt-2">
              Combined payment: Admission Form (₦5,000) + Acceptance Fee (₦20,500)
            </p>
          </div>

          <p className="text-center text-xs text-muted-foreground pt-2">
            By proceeding, you will be directed to Paystack’s safe checkout to complete your transaction.
          </p>
        </form>
      ) : (
        <div className="max-w-xl mx-auto space-y-5">
          <div className="bg-muted/50 rounded-2xl p-4 text-sm text-muted-foreground flex gap-3">
            <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <p>
              If you have already completed payment on another device, had your browser
              refresh, or received a transaction reference, enter it below to immediately
              unlock your application form.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Paystack Transaction Reference
            </label>
            <Input
              type="text"
              placeholder="e.g. EASF-1732440123-ABCDEF or trxref"
              value={existingRef}
              onChange={(e) => setExistingRef(e.target.value)}
              disabled={loading}
              className="h-12 font-mono"
            />
          </div>

          <div className="pt-2">
            <Button
              type="button"
              onClick={() => verifyReference(existingRef)}
              disabled={loading || !existingRef.trim()}
              className="w-full bg-gold hover:bg-amber-500 text-primary font-semibold text-lg py-6 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <RotateCcw className="w-5 h-5 animate-spin" />
                  Verifying Reference...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  Verify & Unlock Application Form
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
