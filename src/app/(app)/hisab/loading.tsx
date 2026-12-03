import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy className="pb-6">
      <div className="-mx-4 mb-5 h-[360px] bg-panel sm:mx-0 sm:mt-6 sm:rounded-[28px] lg:mt-10" />
      <Skeleton className="h-56 rounded-[24px]" />
      <Skeleton className="mt-5 h-72 rounded-[24px]" />
    </div>
  );
}
