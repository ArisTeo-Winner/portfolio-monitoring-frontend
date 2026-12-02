import { Suspense } from "react";
import { LandingPage } from "@/components/public/landing-page";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <LandingPage />
    </Suspense>
  );
}
