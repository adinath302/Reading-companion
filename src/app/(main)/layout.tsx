import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";
import { MobileLayout } from "@/components/mobile-layout";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  return (
    <MobileLayout userName={session.user.name}>
      {children}
    </MobileLayout>
  );
}
