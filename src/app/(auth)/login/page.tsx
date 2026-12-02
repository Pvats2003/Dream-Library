import type { Metadata } from "next";
import { headers } from "next/headers";
import { LoginFlow } from "./login-flow";

export const metadata: Metadata = { title: "Login" };

/** Apps that open links in their own mini-browser, where Google blocks login. */
const IN_APP = /WhatsApp|FBAN|FBAV|Instagram|Snapchat|Line\/|; wv\)/i;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, h] = await Promise.all([searchParams, headers()]);
  const ua = h.get("user-agent") ?? "";
  return <LoginFlow googleFailed={error === "google"} inApp={IN_APP.test(ua)} android={/Android/i.test(ua)} />;
}
