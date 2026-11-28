import Image from "next/image";
import { stockPhotoFor } from "@/lib/photos";

/**
 * A famous player's photo for a page header, picked at random per page (the same
 * one every visit). Black and white, fading into the page on the left and bottom.
 */
export function HeaderPhoto({ page, className = "" }: { page: string; className?: string }) {
  const photo = stockPhotoFor(page);
  return (
    <figure className={`relative overflow-hidden ${className}`}>
      <Image
        src={photo.file}
        alt={photo.name}
        fill
        sizes="(min-width: 768px) 18rem, 100vw"
        className="object-cover grayscale contrast-125"
        style={{ objectPosition: photo.position }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,#050a07,transparent_45%),linear-gradient(0deg,#050a07,transparent_40%)]" />
      <figcaption className="absolute bottom-1 right-2 text-[0.6rem] text-chalk/60" title={`${photo.credit}, ${photo.license}, Wikimedia Commons`}>
        {photo.name} · ছবি © {photo.credit}
      </figcaption>
    </figure>
  );
}
