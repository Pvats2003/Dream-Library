import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy>
      <div className="pt-6 pb-5 lg:pt-10">
        <Skeleton className="h-8 w-28" />
      </div>
      <Skeleton className="h-24 rounded-[18px]" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="mt-4 h-44 rounded-[18px]" />
      ))}
    </div>
  );
}
