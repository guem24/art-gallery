import Link from "next/link";

export default function NotFound() {
  return (
    <main
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1.4rem",
        textAlign: "center",
      }}
    >
      <h1 className="font-display" style={{ fontSize: "2.4rem", fontWeight: 400 }}>
        This wing of the museum doesn&apos;t exist
      </h1>
      <Link href="/" className="btn">
        Return to the entrance
      </Link>
    </main>
  );
}
