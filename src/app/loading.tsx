import { Ball } from "@/components/Ball";

export default function Loading() {
  return (
    <div className="flex flex-col items-center gap-3 py-20" role="status">
      <span className="rolling inline-block" style={{ animation: "roll 1.8s ease-in-out infinite" }}>
        <Ball size={30} />
      </span>
      <span className="chalk w-44" />
      <span className="text-sm text-mute">লোড হচ্ছে</span>
    </div>
  );
}
