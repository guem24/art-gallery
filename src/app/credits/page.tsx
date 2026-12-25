import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Credits - The Infinite Museum" };

const BY = "https://creativecommons.org/licenses/by/4.0/";
const BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/";
const MODELS = [
  { title: "Antique wooden bookcase - Game model", url: "https://skfb.ly/orwXu", by: "Lorenzo Drago", licence: "CC BY 4.0", href: BY },
  { title: "Bookshelf, Dark Wood w/ books", url: "https://skfb.ly/oFWrw", by: "Tigrotto", licence: "CC BY 4.0", href: BY },
  { title: "Antique wooden desk with props", url: "https://skfb.ly/oHrDH", by: "shuvalov.di", licence: "CC BY-SA 4.0", href: BY_SA },
  { title: "Wooden Easel Stand - Game asset", url: "https://skfb.ly/ozFUn", by: "filipp.aronovits", licence: "CC BY 4.0", href: BY },
];

export default function Credits() {
  return (
    <main className="credits">
      <div>
        <Link className="btn" href="/">← Entrance</Link>
        <h1 className="font-display">Credits</h1>
        <h2>Paintings and texts</h2>
        <p>
          Images come from Wikimedia Commons, texts from Wikipedia and Wikidata. Every painting
          links to its own source page, where its licence is stated.
        </p>
        <h2>Furniture</h2>
        <ul>
          {MODELS.map((m) => (
            <li key={m.url}>
              <a href={m.url}>{m.title}</a> by {m.by}, <a href={m.href}>{m.licence}</a>. Compressed for the web.
            </li>
          ))}
        </ul>
        <h2>Materials, skies and other objects</h2>
        <p>
          Scanned by the artists of <a href="https://polyhaven.com">Poly Haven</a> and released
          into the public domain (CC0).
        </p>
      </div>
    </main>
  );
}
