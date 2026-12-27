"use client";

/** Posnetek se ni naložil: pove, da je varen, in ponudi nov poskus. */
export function UploadAlert({
  error,
  uploading,
  onRetry,
}: {
  error: string | null;
  uploading: boolean;
  onRetry: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      data-testid="upload-error"
      style={{
        padding: "10px 20px",
        background: "#7a1f1a",
        color: "#fff",
        fontSize: 14,
        display: "flex",
        gap: 12,
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <span>{error} Posnetek je varno shranjen v tem brskalniku.</span>
      <button type="button" className="sbtn" onClick={onRetry} disabled={uploading}>
        {uploading ? "Nalagam …" : "Poskusi znova"}
      </button>
    </div>
  );
}
