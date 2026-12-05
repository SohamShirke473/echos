import { cn } from "cn";
import Image from "next/image";

type IntegrationIconProps = {
  name: string;
  logo: string | null;
  className?: string;
};

export function IntegrationIcon({
  name,
  logo,
  className,
}: IntegrationIconProps) {
  const classes = cn(
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-background",
    className,
  );

  if (logo) {
    return (
      <span className={classes}>
        <Image
          src={logo}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="size-8 object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(classes, "bg-muted text-sm font-semibold uppercase")}
    >
      {name.slice(0, 1)}
    </span>
  );
}
