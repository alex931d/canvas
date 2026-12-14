import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/auth-form";
import { captchaSite } from "@/lib/auth/captcha";
import { googleEnabled } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/next-path";

export const metadata: Metadata = { title: "Sign up" };

/** Read per request, so CAPTCHA and Google keys can change without a rebuild. */
async function SignupWithCaptcha({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  await connection();
  const { next } = await searchParams;
  return <SignupForm captcha={captchaSite()} google={googleEnabled()} next={safeNext(typeof next === "string" ? next : null)} />;
}

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <section className="w-full max-w-[560px] rounded-xl bg-card px-5 py-6 sm:p-8">
      <h1 className="headline mb-8 text-[40px] leading-[1.05]">Sign Up</h1>
      <Suspense fallback={<SignupForm captcha="loading" />}>
        <SignupWithCaptcha searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
