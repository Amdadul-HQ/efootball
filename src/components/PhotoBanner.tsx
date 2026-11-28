import Image from "next/image";
import { StreetBanner } from "@/components/StreetArt";
import { PLAYER_PHOTOS } from "@/lib/photos";
import { SITE } from "@/lib/site";

/**
 * Home page banner with real player photos from SITE.heroPhotos, shown in black
 * and white under a floodlight, coming into colour on hover. Falls back to the
 * stencil graffiti until photos are added. Each photo's free licence requires a
 * credit (author, licence, source, and that it was changed): it sits behind the
 * small © mark in the photo's corner.
 */
export function PhotoBanner() {
  const photos = SITE.heroPhotos
    .map((file) => PLAYER_PHOTOS.find((p) => p.file === file))
    .filter((p) => p !== undefined)
    .slice(0, 3)
    .map((p) => ({ ...p, src: p.file, wide: false }));
  if (photos.length === 0) return <StreetBanner />;

  return (
    <figure>
      <div
        className="grid h-[24rem] gap-2 overflow-hidden rounded-md max-md:h-60"
        style={{ gridTemplateColumns: photos.map((p) => (p.wide ? "1.7fr" : "1fr")).join(" ") }}
      >
        {photos.map((p) => (
          <div key={p.src} className={`group relative overflow-hidden bg-black`}>
            <Image
              src={p.src}
              alt={p.name}
              fill
              sizes="(min-width: 768px) 40vw, 100vw"
              className="object-cover grayscale contrast-125 transition duration-700 group-hover:scale-[1.04] group-hover:grayscale-0"
              style={{ objectPosition: p.position }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-transparent" />
            <p className="display absolute bottom-3 left-4 text-2xl md:text-4xl">{p.name}</p>
            {/* The licence requires credit; it sits behind a small mark instead of a caption line. */}
            <span className="absolute right-2 top-2 z-10 flex flex-col items-end">
              <button
                type="button"
                aria-label={`${p.name}-এর ছবির ক্রেডিট`}
                className="peer grid size-6 place-items-center rounded-full bg-black/60 text-xs text-chalk/80 hover:text-chalk"
              >
                ©
              </button>
              <span className="pointer-events-none mt-1 max-w-56 bg-black/85 px-2 py-1 text-right text-[0.7rem] leading-snug opacity-0 transition-opacity peer-hover:pointer-events-auto peer-hover:opacity-100 peer-focus:pointer-events-auto peer-focus:opacity-100 hover:pointer-events-auto hover:opacity-100">
                ছবি:{" "}
                <a href={p.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  {p.credit}, {p.license}
                </a>
                , Wikimedia Commons, সাদাকালো ও কেটে নেওয়া
              </span>
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
}
