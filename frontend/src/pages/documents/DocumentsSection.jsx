import { Navigate, useSearchParams } from "react-router-dom";
import { ArchivePage } from "../archive/ArchivePage";
import { DocumentsPage } from "./DocumentsPage";

/** The "Documents" menu item: ?view=archive opens the folders by employee and year. */
export function DocumentsSection() {
  const [params] = useSearchParams();
  return params.get("view") === "archive" ? <ArchivePage /> : <DocumentsPage />;
}

/** Links to the former /archive page keep working and open the same folder. */
export function ArchiveRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set("view", "archive");
  return <Navigate to={`/documents?${next}`} replace />;
}
