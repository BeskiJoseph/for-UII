import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumbs" className="flex items-center flex-wrap gap-2 text-xs sm:text-sm text-[#737a88]">
      <Link href="/" className="transition-colors hover:text-[#1e232e]">
        Home
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <div key={idx} className="flex items-center gap-2">
            <span className="text-[#c7bfb5]" aria-hidden="true">/</span>
            {isLast || !item.href ? (
              <span className="font-medium text-[#1e232e]" aria-current="page">
                {item.label}
              </span>
            ) : (
              <Link href={item.href} className="transition-colors hover:text-[#1e232e]">
                {item.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
