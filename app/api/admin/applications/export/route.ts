import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import type { ApplicationData } from "@/types/application-types";
import { questions } from "@/lib/data";
import { isAdminAuthenticated } from "@/lib/admin-auth";

interface ApplicationWithId extends ApplicationData {
  id: string;
  createdAt?: string;
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const applications = (await request.json()) as ApplicationWithId[];

    if (!applications || applications.length === 0) {
      return NextResponse.json(
        { error: "No applications provided" },
        { status: 400 },
      );
    }

    // Prepare data for Excel
    const excelData = applications.map((app) => ({
      "Full Name": app.fullName,
      Email: app.email,
      Phone: app.phone,
      "Payment Reference": app.paymentReference || "N/A",
      "Payment Amount": app.paymentAmount ? `₦${app.paymentAmount.toLocaleString()}` : "N/A",
      "Payment Description": app.paymentDescription || "Admission Form (₦5,000) + Acceptance Fee (₦20,500)",
      "Payment Status": app.paymentStatus || "N/A",
      "Date of Birth": app.dateOfBirth,
      Gender: app.gender,
      Address: app.address,
      Nationality: app.nationality,
      Program: app.program,
      "Study Mode": app.studyMode,
      "Course of Study": app.courseOfStudy,
      Institution: app.previousSchool,
      "Previous School": app.previousSchool,
      "O-Level Grade": app.olevelGrade,
      "Intended Graduation": app.yearGraduation,
      "Passport Photo": app.passportPhoto ? "Yes" : "No",
      "Academic Results": app.academicResults ? "Yes" : "No",
      [`Q1: ${questions[0].substring(0, 50)}...`]: app.essays?.[0] || "",
      [`Q2: ${questions[1].substring(0, 50)}...`]: app.essays?.[1] || "",
      [`Q3: ${questions[2].substring(0, 50)}...`]: app.essays?.[2] || "",
      [`Q4: ${questions[3].substring(0, 50)}...`]: app.essays?.[3] || "",
      [`Q5: ${questions[4].substring(0, 50)}...`]: app.essays?.[4] || "",
      [`Q6: ${questions[5].substring(0, 50)}...`]: app.essays?.[5] || "",
      "Created At": app.createdAt || "",
    }));

    // Create workbook
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(excelData);

    // Set column widths
    const columnWidths = [
      { wch: 20 }, // Full Name
      { wch: 25 }, // Email
      { wch: 15 }, // Phone
      { wch: 15 }, // Date of Birth
      { wch: 10 }, // Gender
      { wch: 25 }, // Address
      { wch: 15 }, // Nationality
      { wch: 20 }, // Program
      { wch: 15 }, // Study Mode
      { wch: 20 }, // Course of Study
      { wch: 20 }, // Institution
      { wch: 20 }, // Previous School
      { wch: 15 }, // O-Level Grade
      { wch: 15 }, // Intended Graduation
      { wch: 12 }, // Passport Photo
      { wch: 12 }, // Academic Results
      ...questions.map(() => ({ wch: 50 })), // Expand all 6 Essays
      { wch: 20 }, // Created At
    ];

    worksheet["!cols"] = columnWidths;

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, "Applications");

    // Generate buffer
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });

    return new NextResponse(buffer, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="applications-${new Date().toISOString().split("T")[0]}.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Error exporting Excel:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Export failed",
      },
      { status: 500 },
    );
  }
}
