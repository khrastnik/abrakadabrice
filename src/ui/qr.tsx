import { qrModules } from "./qr-modules";

/** QR koda kot SVG, izrisana na strežniku. Beli rob (4 moduli) je del kode, brez njega je kamere ne preberejo. */
export function Qr({ value, label }: { value: string; label: string }) {
  const rows = qrModules(value);
  const size = rows.length + 8;
  const d = rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : "")))
    .join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#1E1A4D" />
    </svg>
  );
}
