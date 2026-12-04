import { cn } from "cn";
import Image from "next/image";

type BrandLogoProps = {
  alt?: string;
  className?: string;
};

export function BrandLogo({ alt = "", className }: BrandLogoProps) {
  return (
    <Image
      alt={alt}
      aria-hidden={alt === "" ? true : undefined}
      className={cn("size-8 shrink-0", className)}
      height={32}
      priority
      src="/echos-logo.svg"
      width={32}
    />
  );
}
