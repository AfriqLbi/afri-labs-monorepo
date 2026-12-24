import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/**
 * Post-auth landing. backend-v2 issues tokens directly from the sign-in form,
 * so this route simply restores any ?redirect target.
 */
export default function AuthCallback() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  useEffect(() => {
    navigate(params.get("redirect") ?? "/account", { replace: true });
  }, [navigate, params]);

  return null;
}
