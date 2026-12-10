import { Suspense } from "react";
import { Icon, OrbitMark } from "@/components/orbit-icons";
import { PageTitle } from "@/components/ui";
import { unlock } from "./actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="login-shell">
      <div className="surface login-card">
        <div className="orbit-brand">
          <OrbitMark />
          <span>
            <span className="orbit-wordmark">orbit<span>.</span></span>
            <span className="orbit-brand-caption">Trading desk</span>
          </span>
        </div>
        <div className="mt-6">
          <PageTitle title="Unlock the desk" lede="Enter your password to open your workspace." />
        </div>
        <form action={unlock}>
          <label className="text-sm font-medium" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="desk-field mt-1.5 w-full" />
          <Suspense>
            <Rejected searchParams={searchParams} />
          </Suspense>
          <button type="submit" className="desk-button desk-button-primary mt-4 flex w-full items-center justify-center gap-2">
            <Icon name="lock" size={16} /> Unlock
          </button>
        </form>
      </div>
    </main>
  );
}

async function Rejected({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  if (params.error !== "1") return null;
  return <p role="alert" className="mt-3 text-sm text-down">That password does not open the desk.</p>;
}
