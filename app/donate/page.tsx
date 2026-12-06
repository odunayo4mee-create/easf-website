"use client";
import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { CheckCircle2, Lock, RotateCcw } from "lucide-react";

const tiers = [
  { amount: 5000, label: "Sponsor a Student" },
  { amount: 10000, label: "Full Semester Sponsor" },
  { amount: 25000, label: "Annual Scholarship" },
  { amount: 50000, label: "Visionary Donor" },
];

export default function DonatePage() {
  const [selectedAmount, setSelectedAmount] = useState(10000);
  const [isMonthly, setIsMonthly] = useState(false);
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [completedRef, setCompletedRef] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || window.PaystackPop) return;

    const existingScript = document.querySelector(
      'script[src="https://js.paystack.co/v1/inline.js"]'
    );
    if (existingScript) return;

    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  const verifyDonation = useCallback(async (ref: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/paystack/verify?reference=${encodeURIComponent(ref)}&type=donation`
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not verify donation");
      }

      setCompletedRef(data.payment.reference);
      if (typeof window !== "undefined" && window.location.search) {
        window.history.replaceState({}, "", window.location.pathname);
      }
      toast.success("Thank you for your generous donation!");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Donation verification failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get("reference") || urlParams.get("trxref");
    if (!ref) return;

    const timer = setTimeout(() => {
      toast.info("Verifying your donation...");
      void verifyDonation(ref);
    }, 0);

    return () => clearTimeout(timer);
  }, [verifyDonation]);

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedAmount || selectedAmount < 500) {
      toast.error("Minimum donation amount is ₦500.");
      return;
    }
    if (!donorEmail.trim() || !donorEmail.includes("@")) {
      toast.error("Please enter a valid email address for your receipt.");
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

      const res = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: donorName.trim() || "EASF Supporter",
          email: donorEmail.trim(),
          amount: selectedAmount,
          paymentType: "donation",
          frequency: isMonthly ? "monthly" : "one-time",
          callbackUrl: cleanCallbackUrl,
          mode: canUseInline ? "inline" : "redirect",
        }),
      });

      const initData = await res.json();
      if (!res.ok || !initData.success) {
        throw new Error(initData.error || "Failed to start donation");
      }

      if (initData.isMock) {
        toast.info("Running in demo mode: Simulating donation...");
        setTimeout(() => {
          verifyDonation(initData.reference);
        }, 1000);
        return;
      }

      const { reference, publicKey, authorizationUrl, amount } = initData;

      if (window.PaystackPop && publicKey) {
        const handler = window.PaystackPop.setup({
          key: publicKey,
          email: donorEmail.trim(),
          amount: Math.round((Number(amount) || selectedAmount) * 100),
          currency: "NGN",
          ref: reference,
          metadata: {
            fullName: donorName.trim() || "EASF Supporter",
            payment_type: "donation",
            frequency: isMonthly ? "monthly" : "one-time",
            purpose: `EASF Scholarship Donation (${isMonthly ? "Monthly" : "One-time"})`,
            custom_fields: [
              {
                display_name: "Donor Name",
                variable_name: "donor_name",
                value: donorName.trim() || "EASF Supporter",
              },
              {
                display_name: "Payment Type",
                variable_name: "payment_type",
                value: "Donation",
              },
            ],
          },
          callback: (response) => {
            verifyDonation(response.reference);
          },
          onClose: () => {
            setLoading(false);
            toast.info("Donation checkout closed.");
          },
        });
        handler.openIframe();
      } else if (authorizationUrl) {
        window.location.href = authorizationUrl;
      } else {
        throw new Error("Unable to launch Paystack donation checkout.");
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to process donation"
      );
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-20">
      <div className="text-center mb-12">
        <h1 className="font-heading text-5xl font-bold mb-4">
          Support the Next Generation
        </h1>
        <p className="text-xl text-muted-foreground">
          Your donation changes lives across Africa
        </p>
      </div>

      {completedRef && (
        <div className="mb-10 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
            <div>
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                Thank you! Your donation of ₦{selectedAmount.toLocaleString()} was received.
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-mono mt-1">
                Reference: {completedRef}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCompletedRef(null)}
          >
            Donate Again
          </Button>
        </div>
      )}

      <div className="flex justify-center mb-8">
        <div className="inline-flex items-center gap-3 bg-muted p-1 rounded-full">
          <button
            type="button"
            onClick={() => setIsMonthly(false)}
            className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${!isMonthly ? "bg-white dark:bg-card shadow" : ""}`}
          >
            One-time
          </button>
          <button
            type="button"
            onClick={() => setIsMonthly(true)}
            className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${isMonthly ? "bg-white dark:bg-card shadow" : ""}`}
          >
            Monthly
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-10">
        <div>
          <h3 className="font-semibold text-2xl mb-6">Donation Tiers</h3>
          <div className="grid gap-4">
            {tiers.map((tier) => (
              <Card
                key={tier.amount}
                className={`cursor-pointer transition-all hover:shadow-md ${selectedAmount === tier.amount ? "ring-2 ring-gold" : ""}`}
                onClick={() => setSelectedAmount(tier.amount)}
              >
                <CardContent className="p-6 flex justify-between items-center">
                  <div>
                    <p className="text-3xl font-bold">
                      ₦{tier.amount.toLocaleString()}
                    </p>
                    <p className="text-muted-foreground">{tier.label}</p>
                  </div>
                  <div className="text-2xl">❤️</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <Card>
            <CardContent className="p-8">
              <form onSubmit={handleDonate} className="space-y-5">
                <div>
                  <h3 className="font-semibold text-xl mb-4">Custom Amount</h3>
                  <div className="relative">
                    <span className="absolute left-4 top-3.5 text-2xl text-muted-foreground">
                      ₦
                    </span>
                    <Input
                      type="number"
                      min={500}
                      value={selectedAmount}
                      onChange={(e) => setSelectedAmount(Number(e.target.value))}
                      disabled={loading}
                      className="pl-10 text-4xl h-16 font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Full Name <span className="text-muted-foreground">(Optional)</span>
                  </label>
                  <Input
                    type="text"
                    placeholder="e.g. Chinedu Okafor"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    disabled={loading}
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Email Address <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    value={donorEmail}
                    onChange={(e) => setDonorEmail(e.target.value)}
                    required
                    disabled={loading}
                    className="h-11"
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  disabled={loading}
                  className="w-full bg-gold hover:bg-amber-500 text-primary text-lg py-7"
                >
                  {loading ? (
                    <>
                      <RotateCcw className="w-5 h-5 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      Donate ₦{selectedAmount.toLocaleString()}{" "}
                      {isMonthly && "/month"}
                    </>
                  )}
                </Button>

                <p className="text-center text-sm text-muted-foreground pt-2 flex items-center justify-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-green-600" />
                  Secure donation powered by Paystack
                </p>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
