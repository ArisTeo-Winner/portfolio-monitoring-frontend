import { createNavigation } from "next-intl/navigation";

import { routing } from "./routing";

/**
 * Locale-aware navigation primitives (ADR-0048). Use these instead of
 * `next/link` and `next/navigation` inside localized routes so the active
 * locale prefix is preserved automatically.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
