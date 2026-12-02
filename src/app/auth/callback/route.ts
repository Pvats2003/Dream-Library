import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";

/** Google sends people back here after they pick their account. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const fail = NextResponse.redirect(new URL("/login?error=google", origin));
  if (!code) return fail;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return fail;

  // Remember the language they picked on the welcome screen.
  const chosen = request.cookies.get(LOCALE_COOKIE)?.value;
  await supabase.from("profiles").update({ locale: isLocale(chosen) ? chosen : DEFAULT_LOCALE }).eq("id", data.user.id);
  return NextResponse.redirect(new URL("/today", origin));
}
