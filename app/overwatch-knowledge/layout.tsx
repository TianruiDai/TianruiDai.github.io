import type { ReactNode } from "react";
import "./guide.css";

export default function GuideLayout({ children }: { children: ReactNode }) {
  return <main className="ow wrap" id="top">{children}</main>;
}
