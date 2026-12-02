import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROBLOX_COMMUNITY_URL } from "@/lib/arena/roblox-community";

export function ArenaRobloxBanner() {
  return (
    <Card variant="surface" pad={false} className="self-start overflow-hidden">
      <Image
        src="/images/arena/bahasacerdas-roblox.webp"
        alt="BahasaCerdas di Roblox. Bermain, belajar, berkarya."
        width={1440}
        height={810}
        sizes="(max-width: 639px) 100vw, (max-width: 1023px) 95vw, 60vw"
        className="block h-auto w-full"
      />
      <div className="p-4 sm:p-5">
        <a
          href={ROBLOX_COMMUNITY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass({ variant: "primary", block: true })}
        >
          <span>Buka Komunitas Roblox</span>
          <ExternalLink size={16} aria-hidden="true" />
          <span className="sr-only"> (terbuka di tab baru)</span>
        </a>
      </div>
    </Card>
  );
}
