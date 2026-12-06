import { firestore } from "./firebase";
import type { ApplicationData } from "@/types/application-types";

export async function submitApplication(data: ApplicationData) {
  try {
    const sanitizeMeta = (
      meta: ApplicationData["passportPhoto"],
    ): Record<string, unknown> | null =>
      meta
        ? {
            name: meta.name,
            type: meta.type,
            size: meta.size,
            hash: meta.url,
          }
        : null;

    const payload = {
      ...data,
      passportPhoto: sanitizeMeta(data.passportPhoto),
      academicResults: sanitizeMeta(data.academicResults),
      paymentReference: data.paymentReference || null,
      paymentAmount: data.paymentAmount || 0,
      paymentDate: data.paymentDate || new Date().toISOString(),
      paymentStatus: data.paymentStatus || "verified",
      paymentDescription:
        data.paymentDescription ||
        "Admission Form (₦5,000) + Acceptance Fee (₦20,500)",
      submittedAt: new Date().toISOString(),
      status: "pending",
    };

    const docRef = await firestore.collection("applications").add(payload);

    if (data.paymentReference) {
      try {
        await firestore
          .collection("payments")
          .doc(data.paymentReference)
          .set(
            {
              used: true,
              applicationId: docRef.id,
              usedAt: new Date().toISOString(),
            },
            { merge: true },
          );
      } catch (err) {
        console.warn("Could not mark payment as used in payments collection:", err);
      }
    }

    return {
      success: true,
      applicationId: docRef.id,
    };
  } catch (error) {
    console.error("Error submitting application:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error occurred",
    };
  }
}
