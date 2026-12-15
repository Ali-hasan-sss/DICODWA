import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createMessage } from "@/lib/store";
import { sendContactEmail } from "@/lib/mail";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(value: unknown, max: number) {
  return String(value ?? "")
    .replace(/\0/g, "")
    .trim()
    .slice(0, max);
}

export async function POST(request: Request) {
  let body: { name?: unknown; email?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const name = field(body.name, 120);
  const email = field(body.email, 200);
  const message = field(body.message, 5000);

  if (!name || !email || !message || !EMAIL.test(email)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  try {
    const saved = await createMessage({
      id: `msg-${randomUUID().slice(0, 8)}`,
      name,
      email,
      message,
      createdAt: new Date().toISOString(),
    });

    try {
      await sendContactEmail({ name, email, message });
    } catch (error) {
      console.error("contact mail failed", error instanceof Error ? error.message : "error");
      return NextResponse.json({ error: "mail", id: saved.id }, { status: 502 });
    }

    return NextResponse.json({ ok: true, id: saved.id });
  } catch {
    return NextResponse.json({ error: "Failed to save message" }, { status: 500 });
  }
}
