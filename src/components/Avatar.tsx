import { photoForPlayer } from "@/lib/photos";

/** Small square player photo with a tier-coloured edge. */
export function Avatar({ username, avatarPath, color, size = 36 }: { username: string; avatarPath: string | null; color?: string; size?: number }) {
  const photo = photoForPlayer(username, avatarPath);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- user uploads come from storage, stock photos from /public
    <img
      src={photo.src}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      className="shrink-0 rounded-sm object-cover"
      style={{ width: size, height: size, objectPosition: photo.position, boxShadow: color ? `0 0 0 2px ${color}` : undefined }}
      title={photo.stock ? `ছবি: ${photo.stock.name} (${photo.stock.credit}, ${photo.stock.license})` : undefined}
    />
  );
}
