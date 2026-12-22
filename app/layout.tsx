import { GeistSans } from "geist/font/sans";
import "./globals.css";
import "./desk.css";
import "./studio.css";
export const metadata = {
  title: "VoiceBrief AI · From voice notes to clear instructions.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}
