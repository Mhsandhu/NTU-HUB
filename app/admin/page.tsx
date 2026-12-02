import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminResourceManager } from "@/components/admin-resource-manager";

type AdminPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export const metadata: Metadata = {
  title: "Admin workspace",
  description:
    "Manage NTU Hub submissions, departments, batches, and study plans.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPage({ searchParams }: AdminPageProps) {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-28 pt-8 sm:px-6 sm:pt-12 md:pb-16 lg:px-8">
      <Suspense
        fallback={
          <div className="flex min-h-64 items-center justify-center text-sm text-slate-500">
            Loading review desk…
          </div>
        }
      >
        <AdminPageContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AdminPageContent({ searchParams }: AdminPageProps) {
  const params = await searchParams;
  const initialResourceId =
    typeof params.resource === "string" ? params.resource : "";

  return <AdminResourceManager key={initialResourceId} initialResourceId={initialResourceId} />;
}
