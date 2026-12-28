import { useState } from "react";
import { Building2, Users } from "lucide-react";
import { buildAssetUrl } from "../../services/api";
import { initials } from "../requests/requestUtils";

export function ChatAvatar({ kind, name, avatar }) {
  const [failedSrc, setFailedSrc] = useState("");
  const src = avatar ? buildAssetUrl(avatar) : "";
  const Icon = kind === "global" ? Users : kind === "department" ? Building2 : null;

  return (
    <span className="request-avatar chat-avatar" aria-hidden="true">
      {Icon ? (
        <Icon size={18} />
      ) : src && src !== failedSrc ? (
        <img src={src} alt="" onError={() => setFailedSrc(src)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
