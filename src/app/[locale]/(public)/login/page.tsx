import { Suspense } from "react";
import { LandingPage } from "@/components/public/landing-page";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#05070a]" />}>
      <LandingPage initialAuthMode="login" />
    </Suspense>
  );
}
