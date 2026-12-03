import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const coversDir = path.join(process.cwd(), "public", "covers");
    if (!fs.existsSync(coversDir)) {
      return NextResponse.json({ covers: {} });
    }
    const files = fs.readdirSync(coversDir).filter((f) => !f.startsWith("."));
    const covers: Record<string, string> = {};
    for (const prefix of ["01", "02", "03", "04", "05"]) {
      const matched = files.find((f) => f.startsWith(prefix + "_"));
      if (matched) {
        covers[prefix] = "/covers/" + encodeURIComponent(matched);
      }
    }
    return NextResponse.json({ covers });
  } catch (err) {
    console.error("Failed to list public/covers:", err);
    return NextResponse.json({ covers: {} }, { status: 500 });
  }
}
