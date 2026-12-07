"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Auto-retry while the database is waking after a deploy or cold start. */
export function BootWait() {
  const router = useRouter();
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    const refresh = window.setInterval(() => {
      router.refresh();
    }, 3000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(refresh);
    };
  }, [router]);

  return (
    <>
      <h2 className="font-heading text-2xl font-semibold text-foreground">
        Even geduld
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        De database start nog op na een update. Deze pagina vernieuwt
        automatisch
        {seconds > 0 ? ` (${seconds}s)` : ""}.
      </p>
    </>
  );
}
